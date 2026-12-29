import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useBoard } from "../context/BoardContext";
import { useXP } from "../hooks/useXP";
import { getAvatarColor } from "../utils/avatarColor";
import { timeAgo } from "../utils/timeAgo";
import { copyText } from "../utils/copyText";
import { isDsaTask } from "../utils/studentUtils";
import {
  AwardIcon,
  BrainIcon,
  CheckIcon,
  ClockIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  GithubIcon,
  LayersIcon,
  LogoutIcon,
  PlusIcon,
  SparklesIcon,
  TrophyIcon,
  UserIcon,
  XIcon,
} from "../components/common/Icons";

const Profile = () => {
  const { user, allTasks = [], updateUser, logout, logoutAll } = useBoard();
  const gamification = useXP(allTasks);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("identity");
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    headline: user?.headline || "",
    bio: user?.bio || "",
    college: user?.college || "",
    branch: user?.branch || "",
    graduationYear: user?.graduationYear || "",
    skills: Array.isArray(user?.skills) ? user.skills : [],
    githubUsername: user?.githubUsername || "",
    leetcodeUsername: user?.leetcodeUsername || "",
    linkedinUrl: user?.linkedinUrl || "",
    portfolioUrl: user?.portfolioUrl || "",
    webhookUrl: user?.webhookUrl || "",
    createdAt: user?.createdAt || "",
    lastActive: user?.lastActive || "",
  });
  const [skillInput, setSkillInput] = useState("");

  // CLI / VS Code / MCP Token state
  const [cliToken, setCliToken] = useState("");
  const [cliTokenPrefix, setCliTokenPrefix] = useState(user?.apiTokenPrefix || "");
  const [cliTokenLoading, setCliTokenLoading] = useState(false);

  // Proof-of-Work Share Board state
  const [shareState, setShareState] = useState({
    token: null,
    url: null,
    intakeEnabled: false,
    loading: false,
  });

  const authHeaders = useMemo(
    () => ({
      headers: { Authorization: `Bearer ${user?.token}` },
    }),
    [user?.token],
  );

  const completedTasks = useMemo(
    () => allTasks.filter((t) => t.status === "done" || t.status === "completed"),
    [allTasks],
  );
  const completionRate = allTasks.length
    ? Math.round((completedTasks.length / allTasks.length) * 100)
    : 0;
  const dsaSolved = useMemo(
    () => allTasks.filter((t) => isDsaTask(t) && (t.status === "done" || t.status === "completed")).length,
    [allTasks],
  );
  const totalPomodoros = useMemo(
    () => allTasks.reduce((sum, t) => sum + (t.pomodoroCount || 0), 0),
    [allTasks],
  );

  useEffect(() => {
    document.title = `${form.name || user?.name || "Profile"} — DevBoard`;
  }, [form.name, user?.name]);

  useEffect(() => {
    if (!user?.token || user.token === "mock-token") return;
    let cancelled = false;
    setLoadingProfile(true);
    Promise.all([
      axios.get("/api/v1/auth/me", authHeaders),
      axios.get("/api/v1/share/status", authHeaders).catch(() => ({ data: null })),
    ])
      .then(([meRes, shareRes]) => {
        if (cancelled) return;
        const data = meRes?.data;
        if (data) {
          setForm({
            name: data.name || "",
            email: data.email || "",
            headline: data.headline || "",
            bio: data.bio || "",
            college: data.college || "",
            branch: data.branch || "",
            graduationYear: data.graduationYear || "",
            skills: Array.isArray(data.skills) ? data.skills : [],
            githubUsername: data.githubUsername || "",
            leetcodeUsername: data.leetcodeUsername || "",
            linkedinUrl: data.linkedinUrl || "",
            portfolioUrl: data.portfolioUrl || "",
            webhookUrl: data.webhookUrl || "",
            createdAt: data.createdAt || "",
            lastActive: data.lastActive || "",
          });
          setCliTokenPrefix(data.apiTokenPrefix || "");
          updateUser({
            name: data.name,
            email: data.email,
            headline: data.headline || "",
            bio: data.bio || "",
            college: data.college || "",
            branch: data.branch || "",
            graduationYear: data.graduationYear || "",
            skills: Array.isArray(data.skills) ? data.skills : [],
            githubUsername: data.githubUsername || "",
            leetcodeUsername: data.leetcodeUsername || "",
            linkedinUrl: data.linkedinUrl || "",
            portfolioUrl: data.portfolioUrl || "",
            webhookUrl: data.webhookUrl || "",
            apiTokenPrefix: data.apiTokenPrefix || "",
          });
        }
        if (shareRes?.data) {
          setShareState({
            token: shareRes.data.token || null,
            url: shareRes.data.url || null,
            intakeEnabled: Boolean(shareRes.data.intakeEnabled),
            loading: false,
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.token]);

  const handleAddSkill = () => {
    const clean = skillInput.trim();
    if (!clean) return;
    if (form.skills.includes(clean)) {
      setSkillInput("");
      return;
    }
    setForm((prev) => ({ ...prev, skills: [...prev.skills, clean].slice(0, 20) }));
    setSkillInput("");
  };

  const handleRemoveSkill = (skill) => {
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skill),
    }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Display name cannot be empty");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        headline: form.headline.trim(),
        bio: form.bio.trim(),
        college: form.college.trim(),
        branch: form.branch.trim(),
        graduationYear: form.graduationYear.trim(),
        skills: form.skills,
        githubUsername: form.githubUsername.trim(),
        leetcodeUsername: form.leetcodeUsername.trim(),
        linkedinUrl: form.linkedinUrl.trim(),
        portfolioUrl: form.portfolioUrl.trim(),
        webhookUrl: form.webhookUrl.trim(),
      };
      const { data } = await axios.put("/api/v1/auth/profile", payload, authHeaders);
      updateUser({
        name: data.name,
        headline: data.headline || "",
        bio: data.bio || "",
        college: data.college || "",
        branch: data.branch || "",
        graduationYear: data.graduationYear || "",
        skills: Array.isArray(data.skills) ? data.skills : [],
        githubUsername: data.githubUsername || "",
        leetcodeUsername: data.leetcodeUsername || "",
        linkedinUrl: data.linkedinUrl || "",
        portfolioUrl: data.portfolioUrl || "",
        webhookUrl: data.webhookUrl || "",
      });
      toast.success("Profile saved");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateCliToken = async () => {
    setCliTokenLoading(true);
    try {
      const { data } = await axios.post("/api/v1/auth/api-token", {}, authHeaders);
      setCliToken(data.token);
      setCliTokenPrefix(data.apiTokenPrefix || "");
      updateUser({ apiTokenPrefix: data.apiTokenPrefix || "" });
      toast.success("Generated CLI & VS Code token");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not generate token");
    } finally {
      setCliTokenLoading(false);
    }
  };

  const handleToggleShareBoard = async () => {
    setShareState((prev) => ({ ...prev, loading: true }));
    try {
      if (shareState.token) {
        await axios.delete("/api/v1/share/disable", authHeaders);
        setShareState({ token: null, url: null, intakeEnabled: false, loading: false });
        toast.info("Public portfolio board disabled");
      } else {
        const { data } = await axios.post("/api/v1/share/enable", {}, authHeaders);
        setShareState({
          token: data.token,
          url: data.url,
          intakeEnabled: Boolean(data.intakeEnabled),
          loading: false,
        });
        toast.success("Public Proof-of-Work link enabled!");
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update share settings");
      setShareState((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleToggleIntake = async () => {
    if (!shareState.token) return;
    try {
      const { data } = await axios.post(
        "/api/v1/share/intake-toggle",
        { enabled: !shareState.intakeEnabled },
        authHeaders,
      );
      setShareState((prev) => ({ ...prev, intakeEnabled: Boolean(data.intakeEnabled) }));
      toast.success(data.intakeEnabled ? "Public Bug Intake enabled" : "Public Bug Intake paused");
    } catch {
      toast.error("Could not toggle bug intake");
    }
  };

  const apiOrigin =
    import.meta.env.VITE_API_URL?.trim()?.replace(/\/+$/, "") || window.location.origin;
  const badgeUrl = shareState.token
    ? `${apiOrigin}/api/v1/share/badge/${shareState.token}.svg`
    : "";
  const publicBoardUrl = shareState.token
    ? `${window.location.origin}/share/board/${shareState.token}`
    : "";

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 p-5 md:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-sm tracking-tight text-black uppercase">DEVBOARD</span>
            <span className="w-1.5 h-3 bg-black inline-block" />
            <span className="text-xs text-zinc-500 font-mono-code">/ Profile & Developer Identity</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/campus"
              className="btn-tactile px-3.5 py-2 rounded-full border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 font-mono-code"
            >
              Campus Hub
            </Link>
            <Link
              to="/"
              className="btn-tactile px-4 py-2 rounded-full bg-black text-white hover:bg-zinc-800 text-xs font-medium font-mono-code"
            >
              ← Back to Board
            </Link>
          </div>
        </div>

        {/* Profile Hero Summary */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={form.name || "Avatar"}
                  className="w-16 h-16 rounded-2xl object-cover border border-zinc-200"
                />
              ) : (
                <div
                  className="w-16 h-16 rounded-2xl text-white flex items-center justify-center text-xl font-bold font-mono-code shadow-sm"
                  style={{ backgroundColor: getAvatarColor(form.name || user?.email || "D") }}
                >
                  {(form.name || user?.name || "U")[0].toUpperCase()}
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-zinc-900">
                    {form.name || user?.name || "Developer Profile"}
                  </h1>
                  {(form.college || form.branch) && (
                    <span className="text-[11px] font-mono-code px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      {[form.college, form.branch, form.graduationYear].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-600 mt-0.5">
                  {form.headline || "Add a headline in Identity tab (e.g. CS Undergrad · Full-Stack Builder)"}
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] font-mono-code text-zinc-500">
                  <span>{form.email || user?.email}</span>
                  {form.createdAt && (
                    <span>· Joined {new Date(form.createdAt).toLocaleDateString()}</span>
                  )}
                  {form.lastActive && <span>· Active {timeAgo(form.lastActive)}</span>}
                  {loadingProfile && <span className="text-blue-600">· Syncing...</span>}
                </div>
              </div>
            </div>

            {publicBoardUrl && (
              <a
                href={publicBoardUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile self-start md:self-center px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-xs font-mono-code text-zinc-800 flex items-center gap-1.5"
              >
                <ExternalLinkIcon className="w-3.5 h-3.5" />
                <span>View Public Portfolio</span>
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-zinc-100">
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="flex items-center justify-between text-[10px] font-mono-code text-zinc-500 uppercase">
                <span>Level & XP</span>
                <TrophyIcon className="w-3.5 h-3.5 text-purple-600" />
              </div>
              <p className="text-lg font-bold text-purple-700 font-mono-code mt-0.5">
                Lv.{gamification.level} · {gamification.currentXp}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="flex items-center justify-between text-[10px] font-mono-code text-zinc-500 uppercase">
                <span>Completed</span>
                <AwardIcon className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <p className="text-lg font-bold text-emerald-700 font-mono-code mt-0.5">
                {completedTasks.length} ({completionRate}%)
              </p>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="flex items-center justify-between text-[10px] font-mono-code text-zinc-500 uppercase">
                <span>DSA Solved</span>
                <BrainIcon className="w-3.5 h-3.5 text-indigo-600" />
              </div>
              <p className="text-lg font-bold text-zinc-900 font-mono-code mt-0.5">
                {dsaSolved}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="flex items-center justify-between text-[10px] font-mono-code text-zinc-500 uppercase">
                <span>Focus Cycles</span>
                <ClockIcon className="w-3.5 h-3.5 text-amber-600" />
              </div>
              <p className="text-lg font-bold text-zinc-900 font-mono-code mt-0.5">
                {totalPomodoros} sessions
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist">
          {[
            { id: "identity", label: "Identity & Academic", icon: UserIcon },
            { id: "portfolio", label: "Links & Recruiter Portfolio", icon: LayersIcon },
            { id: "cli", label: "CLI, VS Code & MCP", icon: CodeIcon },
            { id: "account", label: "Account & Sessions", icon: LogoutIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-1.5 border transition ${
                  active
                    ? "bg-black text-white border-black"
                    : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form wrapper for Identity, Portfolio & Webhook */}
        {(activeTab === "identity" || activeTab === "portfolio") && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5 shadow-xs"
          >
            {activeTab === "identity" && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Display Name</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Headline / Role</label>
                    <input
                      type="text"
                      placeholder="e.g. B.Tech CSE Student · MERN & DSA"
                      value={form.headline}
                      onChange={(e) => setForm({ ...form, headline: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Bio</label>
                  <textarea
                    rows={3}
                    placeholder="What are you building, learning, or preparing for this semester?"
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-3 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">College / Organization</label>
                    <input
                      type="text"
                      placeholder="e.g. NIT / VIT / Independent"
                      value={form.college}
                      onChange={(e) => setForm({ ...form, college: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Branch / Stream</label>
                    <input
                      type="text"
                      placeholder="e.g. CSE · 6th Sem"
                      value={form.branch}
                      onChange={(e) => setForm({ ...form, branch: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Graduation Year</label>
                    <input
                      type="text"
                      placeholder="e.g. 2027"
                      value={form.graduationYear}
                      onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Skills & Tech Stack</label>
                  <div className="flex gap-2 mb-2.5">
                    <input
                      type="text"
                      placeholder="Add skill (e.g. Python, SQL, React, C++)"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddSkill();
                        }
                      }}
                      className="flex-1 bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={handleAddSkill}
                      className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-xs font-medium flex items-center gap-1"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {form.skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-xs font-mono-code text-zinc-800"
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSkill(skill)}
                          className="text-zinc-400 hover:text-rose-600"
                          aria-label={`Remove ${skill}`}
                        >
                          <XIcon className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeTab === "portfolio" && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-zinc-700">GitHub Username</label>
                      {form.githubUsername?.trim() && (
                        <a
                          href={`https://github.com/${encodeURIComponent(form.githubUsername.trim())}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono-code text-zinc-500 hover:text-black inline-flex items-center gap-1"
                        >
                          <span>Open</span>
                          <ExternalLinkIcon className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. anoopcodehack"
                      value={form.githubUsername}
                      onChange={(e) => setForm({ ...form, githubUsername: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-zinc-700">LeetCode Username</label>
                      {form.leetcodeUsername?.trim() && (
                        <a
                          href={`https://leetcode.com/u/${encodeURIComponent(form.leetcodeUsername.trim())}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-mono-code text-zinc-500 hover:text-black inline-flex items-center gap-1"
                        >
                          <span>Open</span>
                          <ExternalLinkIcon className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. anoop_codes"
                      value={form.leetcodeUsername}
                      onChange={(e) => setForm({ ...form, leetcodeUsername: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">LinkedIn Profile URL</label>
                    <input
                      type="url"
                      placeholder="https://linkedin.com/in/..."
                      value={form.linkedinUrl}
                      onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Portfolio Website URL</label>
                    <input
                      type="url"
                      placeholder="https://yourportfolio.dev"
                      value={form.portfolioUrl}
                      onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })}
                      className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900"
                    />
                  </div>
                </div>

                {/* Public Proof-of-Work & GitHub README Badge */}
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
                        <SparklesIcon className="w-3.5 h-3.5 text-purple-600" />
                        <span>Recruiter Proof-of-Work Link & GitHub README Badge</span>
                      </h3>
                      <p className="text-[11px] text-zinc-500">
                        Generates a read-only public board showing your shipped tasks, DSA solved count, college/skills & live velocity badge.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={shareState.loading}
                      onClick={handleToggleShareBoard}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                        shareState.token
                          ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                          : "bg-black text-white border-black hover:bg-zinc-800"
                      }`}
                    >
                      {shareState.token ? "Disable Public Link" : "Enable Public Link"}
                    </button>
                  </div>

                  {shareState.token && (
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={publicBoardUrl}
                          className="flex-1 bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-code text-zinc-700"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await copyText(publicBoardUrl);
                            toast.success("Copied Proof-of-Work link");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-zinc-300 hover:bg-zinc-100 text-xs font-mono-code flex items-center gap-1"
                        >
                          <CopyIcon className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={shareState.intakeEnabled}
                            onChange={handleToggleIntake}
                            className="rounded border-zinc-300"
                          />
                          <span>Allow zero-signup public bug intake on my shared board</span>
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyText(`[![DevBoard Velocity](${badgeUrl})](${publicBoardUrl})`);
                            toast.success("Copied GitHub README Badge Markdown");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white border border-zinc-300 hover:bg-zinc-100 text-[11px] font-mono-code"
                        >
                          Copy README SVG Markdown
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="flex justify-end pt-2 border-t border-zinc-100">
              <button
                type="submit"
                disabled={saving}
                className="btn-tactile px-5 py-2.5 rounded-xl bg-black text-white hover:bg-zinc-800 text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckIcon className="w-3.5 h-3.5" />
                <span>{saving ? "Saving..." : "Save Profile Changes"}</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: CLI, VS Code, MCP & Webhooks */}
        {activeTab === "cli" && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5 shadow-xs">
            <form onSubmit={handleSaveProfile} className="space-y-3 pb-5 border-b border-zinc-100">
              <h2 className="text-sm font-bold text-zinc-900">Outgoing Standup & Task Webhook</h2>
              <p className="text-xs text-zinc-500">
                Connect Discord, Slack, Zapier, or n8n to receive task updates and daily standups.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="https://discord.com/api/webhooks/..."
                  value={form.webhookUrl}
                  onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
                  className="flex-1 bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-2 text-xs font-mono-code text-zinc-900"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-tactile px-4 py-2 rounded-xl bg-black text-white text-xs font-medium"
                >
                  {saving ? "Saving..." : "Save Webhook"}
                </button>
              </div>
            </form>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-zinc-900">Personal CLI, VS Code &amp; AI Agent MCP Token</h2>
                  <p className="text-xs text-zinc-500">
                    Powers <code className="font-mono-code">npx devboard-cli</code>, the VS Code extension, and <code className="font-mono-code">devboard-mcp</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateCliToken}
                  disabled={cliTokenLoading}
                  className="btn-tactile px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 text-xs font-mono-code text-zinc-800 disabled:opacity-50"
                >
                  {cliTokenLoading
                    ? "Generating..."
                    : cliTokenPrefix
                      ? "Rotate Token"
                      : "Generate Token"}
                </button>
              </div>

              {cliToken ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 bg-zinc-900 text-emerald-300 px-3 py-2 rounded-xl text-xs font-mono-code">
                    <span className="truncate select-all">{cliToken}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await copyText(cliToken);
                        toast.success("Copied token");
                      }}
                      className="text-zinc-300 hover:text-white shrink-0"
                    >
                      <CopyIcon className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await copyText(`npx devboard-cli init --token=${cliToken} --url=${apiOrigin}`);
                        toast.success("Copied npx CLI command");
                      }}
                      className="py-2 px-3 rounded-xl bg-zinc-50 border border-zinc-300 hover:bg-zinc-100 text-xs font-mono-code text-zinc-800"
                    >
                      Copy npx CLI Setup Command
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const mcpConfig = JSON.stringify(
                          {
                            mcpServers: {
                              devboard: {
                                command: "npx",
                                args: ["-y", "devboard-cli", "devboard-mcp"],
                                env: { DEVBOARD_URL: apiOrigin, DEVBOARD_TOKEN: cliToken },
                              },
                            },
                          },
                          null,
                          2,
                        );
                        await copyText(mcpConfig);
                        toast.success("Copied MCP JSON config");
                      }}
                      className="py-2 px-3 rounded-xl bg-zinc-50 border border-zinc-300 hover:bg-zinc-100 text-xs font-mono-code text-zinc-800"
                    >
                      Copy MCP Config (Cursor / Claude)
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs font-mono-code text-zinc-500 bg-zinc-50 border border-zinc-200 rounded-xl p-3">
                  {cliTokenPrefix
                    ? `Active token: ${cliTokenPrefix} — click Rotate Token to reveal a fresh token & copy CLI/MCP setup.`
                    : "No CLI/VS Code token generated yet. Click Generate Token above to connect your IDE or terminal."}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Account & Sessions */}
        {activeTab === "account" && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-xs">
            <h2 className="text-sm font-bold text-zinc-900">Account &amp; Active Sessions</h2>
            <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-zinc-900">{form.email || user?.email}</p>
                <p className="text-zinc-500 font-mono-code text-[11px] mt-0.5">
                  Authenticated session stored securely via JWT
                  {form.githubUsername ? ` · GitHub @${form.githubUsername}` : ""}
                </p>
              </div>
              <GithubIcon className="w-4 h-4 text-zinc-400" />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
                className="px-4 py-2 rounded-xl border border-zinc-300 bg-white hover:bg-zinc-100 text-xs font-mono-code text-zinc-800"
              >
                Sign Out This Device
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (window.confirm("Sign out from all devices and browsers?")) {
                    await logoutAll();
                    navigate("/login");
                  }
                }}
                className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-mono-code text-rose-700"
              >
                Sign Out All Devices
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Profile;
