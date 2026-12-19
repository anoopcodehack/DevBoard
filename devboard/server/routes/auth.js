const crypto = require("crypto");
const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { protect } = require("../middleware/auth");
const { validateBody, registerSchema, loginSchema } = require("../middleware/validate");
const { seedStarterTasks } = require("../utils/seedStarterTasks");

const oauthOneTimeCodes = new Map();

const getOAuthUrls = (req) => {
  const rawProto = String(req.headers["x-forwarded-proto"] || req.protocol || "http")
    .split(",")[0]
    .trim();
  const rawHost = String(
    req.headers["x-forwarded-host"] || req.get("host") || "localhost:5000",
  )
    .split(",")[0]
    .trim()
    .replace(/^127\.0\.0\.1(?=[:]|$)/, "localhost");
  const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
  const protocol = isLocalHost ? rawProto : "https";
  const backendBase =
    process.env.BACKEND_URL?.trim()?.replace(/\/+$/, "") || `${protocol}://${rawHost}`;
  const defaultFrontend =
    (process.env.FRONTEND_URL || "http://localhost:5173")
      .split(",")[0]
      .trim()
      .replace(/\/+$/, "") || "http://localhost:5173";
  return { backendBase, defaultFrontend };
};

const getGithubOAuthConfig = (req) => ({
  clientId: process.env.GITHUB_CLIENT_ID?.trim(),
  clientSecret: process.env.GITHUB_CLIENT_SECRET?.trim(),
  ...getOAuthUrls(req),
});

const getGoogleOAuthConfig = (req) => ({
  clientId: process.env.GOOGLE_CLIENT_ID?.trim(),
  clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim(),
  ...getOAuthUrls(req),
});

const issueOAuthRedirect = (res, defaultFrontend, user) => {
  // One-time exchange code prevents JWT exposure in browser URL / Referer logs
  const oneTimeCode = crypto.randomBytes(24).toString("hex");
  oauthOneTimeCodes.set(oneTimeCode, {
    payload: {
      _id: user._id,
      name: user.name,
      email: user.email,
      githubUsername: user.githubUsername,
      avatar: user.avatar,
      token: generateToken(user._id, user.tokenVersion),
    },
    expiresAt: Date.now() + 2 * 60 * 1000,
  });

  return res.redirect(`${defaultFrontend}/login?oauth_code=${oneTimeCode}`);
};

const signOAuthState = (payload) => {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
};

const verifyOAuthState = (stateStr) => {
  if (typeof stateStr !== "string" || !stateStr.includes(".")) return null;
  const [encoded, sig] = stateStr.split(".");
  const expected = crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(encoded)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed?.ts || Date.now() - parsed.ts > 10 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
};

const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const generateToken = (id, tokenVersion) =>
  jwt.sign({ id, tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });

// POST /api/auth/register
router.post("/register", validateBody(registerSchema), async (req, res) => {
  const { name, email, password } = req.validatedBody;
  const normalizedEmail = normalizeEmail(email);

  try {
    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Email is required" });
    }

    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) return res.status(400).json({ message: "User already exists" });
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
    });
    await seedStarterTasks(user._id);
    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      token: generateToken(user._id, user.tokenVersion),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/login
router.post("/login", validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.validatedBody;
  const normalizedEmail = normalizeEmail(email);

  try {
    const user = await User.findOne({ email: normalizedEmail });
    if (user && (await user.matchPassword(password))) {
      res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        token: generateToken(user._id, user.tokenVersion),
      });
    } else {
      res.status(401).json({ message: "Invalid email or password" });
    }
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/auth/oauth/status — tell Login page which OAuth providers are configured
router.get("/oauth/status", (req, res) => {
  const github = getGithubOAuthConfig(req);
  const google = getGoogleOAuthConfig(req);
  res.json({
    github: Boolean(github.clientId && github.clientSecret),
    google: Boolean(google.clientId && google.clientSecret),
    googleRedirectUri: `${google.backendBase}/api/v1/auth/google/callback`,
  });
});

// GET /api/auth/github/status — tell Login page whether GitHub OAuth is configured
router.get("/github/status", (req, res) => {
  const { clientId, clientSecret } = getGithubOAuthConfig(req);
  res.json({ configured: Boolean(clientId && clientSecret) });
});

// GET /api/auth/google/status — tell Login page whether Google OAuth is configured
router.get("/google/status", (req, res) => {
  const { clientId, clientSecret } = getGoogleOAuthConfig(req);
  res.json({ configured: Boolean(clientId && clientSecret) });
});

// GET /api/auth/google — start Google OAuth flow
router.get("/google", (req, res) => {
  const { clientId, clientSecret, backendBase, defaultFrontend } =
    getGoogleOAuthConfig(req);
  if (!clientId || !clientSecret) {
    return res.redirect(`${defaultFrontend}/login?oauth_error=google_not_configured`);
  }

  const state = signOAuthState({ ts: Date.now(), provider: "google" });
  const redirectUri = `${backendBase}/api/v1/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// GET /api/auth/google/callback — exchange code & issue short-lived one-time code
router.get("/google/callback", async (req, res) => {
  const { clientId, clientSecret, backendBase, defaultFrontend } =
    getGoogleOAuthConfig(req);
  const { code, state } = req.query;

  if (!clientId || !clientSecret) {
    return res.redirect(`${defaultFrontend}/login?oauth_error=google_not_configured`);
  }
  const parsedState = verifyOAuthState(String(state || ""));
  if (!code || !parsedState || parsedState.provider !== "google") {
    return res.redirect(`${defaultFrontend}/login?oauth_error=invalid_state`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${backendBase}/api/v1/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.redirect(`${defaultFrontend}/login?oauth_error=oauth_denied`);
    }

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profile?.sub || !profile?.email) {
      return res.redirect(`${defaultFrontend}/login?oauth_error=profile_failed`);
    }

    const normalizedEmail = normalizeEmail(profile.email);
    const googleIdStr = String(profile.sub);
    let user = await User.findOne({
      $or: [{ googleId: googleIdStr }, { email: normalizedEmail }],
    });

    if (!user) {
      user = await User.create({
        name: profile.name || normalizedEmail.split("@")[0] || "DevBoard Developer",
        email: normalizedEmail,
        googleId: googleIdStr,
        avatar: profile.picture || "",
      });
      await seedStarterTasks(user._id);
    } else {
      let dirty = false;
      if (!user.googleId) {
        user.googleId = googleIdStr;
        dirty = true;
      }
      if (!user.avatar && profile.picture) {
        user.avatar = profile.picture;
        dirty = true;
      }
      if (dirty) await user.save();
    }

    return issueOAuthRedirect(res, defaultFrontend, user);
  } catch (err) {
    console.error("Google OAuth callback error:", err.message);
    return res.redirect(`${defaultFrontend}/login?oauth_error=server_error`);
  }
});

// GET /api/auth/github — start GitHub OAuth flow
router.get("/github", (req, res) => {
  const { clientId, clientSecret, backendBase, defaultFrontend } =
    getGithubOAuthConfig(req);
  if (!clientId || !clientSecret) {
    return res.redirect(`${defaultFrontend}/login?oauth_error=github_not_configured`);
  }

  const state = signOAuthState({ ts: Date.now() });
  const redirectUri = `${backendBase}/api/v1/auth/github/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "read:user user:email",
    state,
  });
  return res.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
});

// GET /api/auth/github/callback — exchange code & issue short-lived one-time code
router.get("/github/callback", async (req, res) => {
  const { clientId, clientSecret, backendBase, defaultFrontend } =
    getGithubOAuthConfig(req);
  const { code, state } = req.query;

  if (!clientId || !clientSecret) {
    return res.redirect(`${defaultFrontend}/login?oauth_error=github_not_configured`);
  }
  if (!code || !verifyOAuthState(String(state || ""))) {
    return res.redirect(`${defaultFrontend}/login?oauth_error=invalid_state`);
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code: String(code),
        redirect_uri: `${backendBase}/api/v1/auth/github/callback`,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.redirect(`${defaultFrontend}/login?oauth_error=oauth_denied`);
    }

    const ghHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "DevBoard-OAuth",
    };
    const ghUser = await (await fetch("https://api.github.com/user", { headers: ghHeaders })).json();
    if (!ghUser?.id) {
      return res.redirect(`${defaultFrontend}/login?oauth_error=profile_failed`);
    }

    let email = ghUser.email;
    if (!email) {
      const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
      if (emailsRes.ok) {
        const emails = await emailsRes.json();
        const primary = Array.isArray(emails)
          ? emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0]
          : null;
        email = primary?.email;
      }
    }
    const normalizedEmail = normalizeEmail(
      email || `${ghUser.login}@users.noreply.github.com`
    );

    const githubIdStr = String(ghUser.id);
    let user = await User.findOne({
      $or: [{ githubId: githubIdStr }, { email: normalizedEmail }],
    });

    if (!user) {
      user = await User.create({
        name: ghUser.name || ghUser.login || "GitHub Developer",
        email: normalizedEmail,
        githubId: githubIdStr,
        githubUsername: ghUser.login || "",
        avatar: ghUser.avatar_url || "",
      });
      await seedStarterTasks(user._id);
    } else {
      let dirty = false;
      if (!user.githubId) {
        user.githubId = githubIdStr;
        dirty = true;
      }
      if (!user.githubUsername && ghUser.login) {
        user.githubUsername = ghUser.login;
        dirty = true;
      }
      if (!user.avatar && ghUser.avatar_url) {
        user.avatar = ghUser.avatar_url;
        dirty = true;
      }
      if (dirty) await user.save();
    }

    return issueOAuthRedirect(res, defaultFrontend, user);
  } catch (err) {
    console.error("GitHub OAuth callback error:", err.message);
    return res.redirect(`${defaultFrontend}/login?oauth_error=server_error`);
  }
});

// POST /api/auth/oauth/exchange (and /github/exchange alias) — trade short-lived oauth_code for session payload
const handleOAuthExchange = (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  const record = oauthOneTimeCodes.get(code);
  if (!record || record.expiresAt < Date.now()) {
    oauthOneTimeCodes.delete(code);
    return res.status(400).json({ message: "Invalid or expired sign-in code" });
  }
  oauthOneTimeCodes.delete(code);
  return res.json(record.payload);
};

router.post("/oauth/exchange", handleOAuthExchange);
router.post("/github/exchange", handleOAuthExchange);

// GET /api/auth/me — get current user profile
router.get("/me", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password -apiTokenHash");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/api-token — generate or rotate personal CLI bearer token
router.post("/api-token", protect, async (req, res) => {
  try {
    const rawToken = `db_live_${crypto.randomBytes(20).toString("hex")}`;
    const apiTokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");
    const apiTokenPrefix = `${rawToken.slice(0, 14)}...${rawToken.slice(-4)}`;

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { apiTokenHash, apiTokenPrefix },
      { new: true }
    );
    if (!user) return res.status(404).json({ message: "User not found" });

    res.json({ token: rawToken, apiTokenPrefix });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/standup-webhook — relay daily standup to user's Discord / Slack / n8n webhook
router.post("/standup-webhook", protect, async (req, res) => {
  try {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text) {
      return res.status(400).json({ message: "Standup text is required" });
    }

    const webhookUrl = req.user?.webhookUrl?.trim();
    if (!webhookUrl) {
      return res.status(400).json({
        message: "Configure your Discord / Slack / Webhook URL in settings first",
      });
    }

    let parsed;
    try {
      parsed = new URL(webhookUrl);
    } catch {
      return res.status(400).json({ message: "Invalid webhook URL" });
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return res.status(400).json({ message: "Webhook URL must use http or https" });
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.")
    ) {
      return res.status(400).json({ message: "Private/loopback webhook URLs are not allowed" });
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: text,
        text,
        source: "devboard-standup",
      }),
    });

    if (!response.ok) {
      return res.status(502).json({
        message: `Webhook returned HTTP ${response.status}`,
      });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ message: err.message || "Failed to send standup webhook" });
  }
});

// PUT /api/auth/profile — update your own profile fields (identity, academic/dev links & webhookUrl)
router.put("/profile", protect, async (req, res) => {
  try {
    const {
      name,
      githubUsername,
      avatar,
      webhookUrl,
      headline,
      bio,
      college,
      branch,
      graduationYear,
      skills,
      leetcodeUsername,
      linkedinUrl,
      portfolioUrl,
    } = req.body;
    const user = await User.findById(req.user._id).select("-password -apiTokenHash");
    if (!user) return res.status(404).json({ message: "User not found" });
    if (typeof name === "string" && name.trim()) user.name = name.trim();
    if (typeof githubUsername === "string") user.githubUsername = githubUsername.trim();
    if (typeof avatar === "string") user.avatar = avatar;
    if (typeof webhookUrl === "string") user.webhookUrl = webhookUrl.trim();
    if (typeof headline === "string") user.headline = headline.trim().slice(0, 120);
    if (typeof bio === "string") user.bio = bio.trim().slice(0, 320);
    if (typeof college === "string") user.college = college.trim().slice(0, 120);
    if (typeof branch === "string") user.branch = branch.trim().slice(0, 80);
    if (typeof graduationYear === "string") user.graduationYear = graduationYear.trim().slice(0, 16);
    if (typeof leetcodeUsername === "string") user.leetcodeUsername = leetcodeUsername.trim().slice(0, 80);
    if (typeof linkedinUrl === "string") user.linkedinUrl = linkedinUrl.trim();
    if (typeof portfolioUrl === "string") user.portfolioUrl = portfolioUrl.trim();
    if (Array.isArray(skills)) {
      user.skills = skills
        .filter((s) => typeof s === "string")
        .map((s) => s.trim())
        .filter(Boolean)
        .filter((s, idx, arr) => arr.indexOf(s) === idx)
        .slice(0, 20);
    }
    await user.save();
    res.json({ ...user.toObject() });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// POST /api/auth/logout-all
router.post("/logout-all", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
      return res.status(401).json({ message: "Not authorized, no token" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    user.tokenVersion += 1;
    await user.save();

    res.json({ message: "Logged out from all devices" });
  } catch (err) {
    res.status(401).json({ message: "Not authorized, invalid token" });
  }
});

module.exports = router;
