import React, { useState, useEffect } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useBoard } from "../context/BoardContext";
import { CheckIcon, GithubIcon, GoogleIcon, XIcon } from "../components/common/Icons";

const OAUTH_ERRORS = {
  github_not_configured: "GitHub Sign-In is not configured on this server yet.",
  google_not_configured: "Google Sign-In is not configured on this server yet.",
  invalid_state: "Sign-in session expired. Please try again.",
  oauth_denied: "OAuth authorization was cancelled.",
  profile_failed: "Could not read your account profile.",
  server_error: "Social sign-in failed on the server. Please try again.",
};

const Login = () => {
  const { user, login } = useBoard();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [fade, setFade] = useState(true);

  const [isRegister, setIsRegister] = useState(
    () => searchParams.get("mode") === "signup"
  );
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [slowServer, setSlowServer] = useState(false);
  const [githubOAuthEnabled, setGithubOAuthEnabled] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(null);
  const [show, setShow] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  useEffect(() => {
    document.title = isRegister
      ? "Create Account — DevBoard"
      : "Sign In — DevBoard";
  }, [isRegister]);

  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") || "";
    fetch(`${apiBase}/api/v1/health`).catch(() => {});
    fetch(`${apiBase}/api/v1/auth/oauth/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === "object") {
          setGithubOAuthEnabled(Boolean(data.github));
          setGoogleOAuthEnabled(Boolean(data.google));
          return;
        }
        return fetch(`${apiBase}/api/v1/auth/github/status`)
          .then((r) => (r.ok ? r.json() : null))
          .then((gh) => {
            if (gh?.configured) setGithubOAuthEnabled(true);
            setGoogleOAuthEnabled(false);
          });
      })
      .catch(() => {
        setGoogleOAuthEnabled(false);
      });
  }, []);

  useEffect(() => {
    const cloneParam = searchParams.get("clone");
    if (cloneParam) {
      try {
        localStorage.setItem("devboard_pending_clone", cloneParam);
      } catch {}
    }
    const joinParam = searchParams.get("join");
    if (joinParam) {
      try {
        localStorage.setItem("devboard_pending_join", joinParam);
      } catch {}
    }
  }, [searchParams]);

  const finishAuth = async (authPayload) => {
    let pendingClone = null;
    let pendingJoin = null;
    try {
      pendingClone = localStorage.getItem("devboard_pending_clone");
      pendingJoin = localStorage.getItem("devboard_pending_join");
    } catch {}

    if (pendingClone && authPayload?.token) {
      try {
        await axios.post(
          `/api/v1/tasks/clone/${pendingClone}`,
          {},
          { headers: { Authorization: `Bearer ${authPayload.token}` } }
        );
      } catch {
        // Continue to board even if shared link was revoked
      } finally {
        try {
          localStorage.removeItem("devboard_pending_clone");
        } catch {}
      }
    }

    if (pendingJoin && authPayload?.token) {
      try {
        await axios.post(
          `/api/v1/projects/join/${pendingJoin}`,
          {},
          { headers: { Authorization: `Bearer ${authPayload.token}` } }
        );
      } catch {
        // Ignore invalid invite on login
      } finally {
        try {
          localStorage.removeItem("devboard_pending_join");
        } catch {}
      }
    }

    login(authPayload);
    navigate("/", { replace: true });
  };

  useEffect(() => {
    const oauthErr = searchParams.get("oauth_error");
    if (oauthErr) {
      setError(OAUTH_ERRORS[oauthErr] || "Sign-in failed. Please try again.");
      return;
    }

    const oauthCode = searchParams.get("oauth_code");
    if (!oauthCode) return;

    let cancelled = false;
    setLoading(true);
    axios
      .post("/api/v1/auth/oauth/exchange", { code: oauthCode })
      .then(async ({ data }) => {
        if (cancelled) return;
        await finishAuth(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.response?.data?.message || "Sign-in code expired. Try again."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams, login, navigate]);

  const handleGithubLogin = () => {
    const apiBase = import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") || "";
    window.location.assign(`${apiBase}/api/v1/auth/github`);
  };

  const handleGoogleLogin = () => {
    if (googleOAuthEnabled === false) {
      setError(
        "Google Sign-In is not configured on the server yet (add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET)."
      );
      return;
    }
    const apiBase = import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") || "";
    window.location.assign(`${apiBase}/api/v1/auth/google`);
  };

  useEffect(() => {
    if (user) {
      navigate("/", { replace: true });
    }
  }, [user, navigate]);

  const switchMode = (registerMode) => {
    if (registerMode === isRegister) return;
    setFade(false);
    setTimeout(() => {
      setIsRegister(registerMode);
      setError("");
      setSuccess("");
      setSearchParams(registerMode ? { mode: "signup" } : {}, { replace: true });
      setFade(true);
    }, 140);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (isRegister && !form.name.trim()) {
      return setError("Name is required");
    }

    if (!form.email.includes("@")) {
      return setError("Enter a valid email address");
    }

    if (form.password.length < 6) {
      return setError("Password must be at least 6 characters");
    }

    setLoading(true);
    setSlowServer(false);
    const slowTimer = setTimeout(() => setSlowServer(true), 3000);

    try {
      const endpoint = isRegister
        ? "/api/v1/auth/register"
        : "/api/v1/auth/login";

      const payload = isRegister
        ? {
            name: form.name.trim(),
            email: form.email.trim().toLowerCase(),
            password: form.password,
          }
        : {
            email: form.email.trim().toLowerCase(),
            password: form.password,
          };

      const { data } = await axios.post(endpoint, payload);
      setError("");

      if (isRegister) {
        setSuccess("Account created successfully. Opening your workspace...");
        setTimeout(() => {
          finishAuth(data);
        }, 700);
      } else {
        await finishAuth(data);
      }
    } catch (err) {
      const apiErr = err.response?.data;
      const rawMessage =
        typeof apiErr?.message === "string"
          ? apiErr.message
          : typeof apiErr?.error === "string"
            ? apiErr.error
            : typeof apiErr?.error?.message === "string"
              ? apiErr.error.message
              : "";

      if (
        !err.response ||
        err.response.status >= 502 ||
        (err.response.status === 500 && !rawMessage)
      ) {
        setError(
          "Cannot reach the backend server. Make sure the server is running (`npm run dev`)."
        );
      } else if (err.response.status === 404) {
        setError(
          "Backend API not found (404). Deploy devboard/server and set VITE_API_URL on Vercel."
        );
      } else {
        setError(
          rawMessage || "Authentication failed. Please verify credentials."
        );
      }
    } finally {
      clearTimeout(slowTimer);
      setSlowServer(false);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fc] bg-dev-grid text-zinc-900 font-sans flex flex-col relative overflow-hidden">
      {/* Subtle ambient SaaS aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-72 rounded-full bg-gradient-to-r from-blue-200/35 via-purple-200/35 to-rose-200/25 blur-3xl"
      />

      {/* Minimal Header */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <span className="font-extrabold text-lg tracking-tight text-black uppercase">
            DEVBOARD
          </span>
          <span className="w-2 h-3.5 bg-black inline-block group-hover:scale-105 transition-transform" />
        </Link>

        <Link
          to="/"
          className="btn-tactile px-3.5 py-1.5 rounded-full text-xs font-medium text-zinc-700 hover:text-black bg-white border border-zinc-200 shadow-xs"
        >
          ← Back to Home
        </Link>
      </header>

      {/* Centered Clean Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div className="modal-panel w-full max-w-md bg-white border border-zinc-200/90 rounded-2xl p-7 sm:p-8">
          <div className="text-center mb-6">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">
              {isRegister ? "Create your workspace" : "Welcome back"}
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              {isRegister
                ? "Sign up to save tasks, snippets, and sprints to MongoDB"
                : "Sign in to access your Kanban board and sprints"}
            </p>
          </div>

          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-100 border border-zinc-200/80 mb-5">
            <button
              type="button"
              onClick={() => switchMode(false)}
              className={`py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                !isRegister
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode(true)}
              className={`py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                isRegister
                  ? "bg-white text-zinc-950 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="popover-in mb-4 px-3.5 py-2.5 text-xs rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2">
              <XIcon className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="popover-in mb-4 px-3.5 py-2.5 text-xs rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-start gap-2">
              <CheckIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <div className="mb-4 space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="btn-tactile w-full py-2.5 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 text-xs font-medium flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
            >
              <GoogleIcon className="w-4 h-4" />
              <span>Continue with Google</span>
            </button>

            {githubOAuthEnabled && (
              <button
                type="button"
                onClick={handleGithubLogin}
                disabled={loading}
                className="btn-tactile w-full py-2.5 px-4 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 text-xs font-medium flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
              >
                <GithubIcon className="w-4 h-4" />
                <span>Continue with GitHub</span>
              </button>
            )}

            <div className="flex items-center gap-3 pt-0.5 text-[10px] font-mono-code uppercase tracking-wider text-zinc-400">
              <div className="flex-1 h-px bg-zinc-200" />
              <span>or email</span>
              <div className="flex-1 h-px bg-zinc-200" />
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className={`flex flex-col gap-4 transition-all duration-150 ${
              fade ? "opacity-100 translate-y-0" : "opacity-0 translate-y-1"
            }`}
          >
            {isRegister && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  autoFocus
                  autoComplete="name"
                  placeholder="e.g. Anoop"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={!isRegister}
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-zinc-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="text-[11px] font-mono-code text-zinc-500 hover:text-zinc-900 transition"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
              <input
                type={show ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="At least 6 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition font-mono-code"
                required
                onKeyDown={(e) => setCapsLock(Boolean(e.getModifierState?.("CapsLock")))}
                onKeyUp={(e) => setCapsLock(Boolean(e.getModifierState?.("CapsLock")))}
                onBlur={() => setCapsLock(false)}
              />
              {capsLock && (
                <p className="mt-1 text-[11px] font-mono-code text-amber-600">
                  Caps Lock is on
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-tactile mt-1 w-full bg-black hover:bg-zinc-800 text-white text-xs font-medium py-3 rounded-xl disabled:opacity-60 flex items-center justify-center gap-2 shadow-sm hover:shadow-md"
            >
              {loading && (
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              )}
              <span>
                {isRegister
                  ? loading
                    ? "Creating account..."
                    : "Create Account"
                  : loading
                    ? "Signing in..."
                    : "Sign In"}
              </span>
            </button>

            {slowServer && (
              <p className="text-[11px] text-center font-mono-code text-zinc-500">
                Waking up backend server (free-tier cold start can take ~15s)...
              </p>
            )}
          </form>

          <p className="mt-5 pt-4 border-t border-zinc-100 text-center text-[11px] text-zinc-500">
            {isRegister
              ? "Already registered? "
              : "New to DevBoard? "}
            <button
              type="button"
              onClick={() => switchMode(!isRegister)}
              className="text-zinc-900 font-medium hover:underline"
            >
              {isRegister ? "Sign in instead" : "Create an account"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
};

export default Login;
