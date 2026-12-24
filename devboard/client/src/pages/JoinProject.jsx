import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { useBoard } from "../context/BoardContext";
import { LayersIcon, UsersIcon } from "../components/common/Icons";

const JoinProject = () => {
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const { user, joinProject, setActiveProjectId } = useBoard();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    axios
      .get(`/api/v1/projects/invite/${inviteCode}`)
      .then(({ data }) => {
        if (!cancelled) setPreview(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || "Invite link not found or expired.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inviteCode]);

  useEffect(() => {
    if (preview?.name) {
      document.title = `Join "${preview.name}" — DevBoard`;    
    } else if (error) {
      document.title = "Invite Unavailable — DevBoard";
    }
    return () => {
      document.title = "DevBoard — Developer Kanban & Workspaces";
    };
  }, [preview?.name, error]);

  const handleJoin = async () => {
    if (!user) {
      navigate(`/login?mode=signup&join=${inviteCode}`);
      return;
    }
    setJoining(true);
    try {
      const proj = await joinProject(inviteCode);
      if (proj?._id) setActiveProjectId(proj._id);
      toast.success(`Joined workspace "${proj?.name || preview?.name}"!`);
      navigate("/");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not join workspace");
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f9fc] flex items-center justify-center text-xs font-mono-code text-zinc-600">
        Loading workspace invite...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8f9fc] text-zinc-900 font-sans flex flex-col">
      <header className="w-full bg-white border-b border-zinc-200 px-6 h-14 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <span className="font-extrabold text-base tracking-tight text-black uppercase">
            DEVBOARD
          </span>
          <span className="w-2 h-3.5 bg-black inline-block" />
        </Link>
        <Link to="/" className="text-xs font-mono-code text-zinc-600 hover:text-black">
          ← Home
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="bg-white border border-zinc-200 rounded-2xl p-7 max-w-md w-full shadow-xs text-center space-y-4">
          {error || !preview ? (
            <>
              <h1 className="text-lg font-bold text-zinc-950">Invite Unavailable</h1>
              <p className="text-xs font-mono-code text-zinc-500">{error}</p>
              <Link
                to="/"
                className="btn-tactile inline-block px-4 py-2 rounded-full bg-black text-white text-xs font-medium"
              >
                Open DevBoard →
              </Link>
            </>
          ) : (
            <>
              <div
                className="w-11 h-11 rounded-xl mx-auto flex items-center justify-center text-white"
                style={{ backgroundColor: preview.color || "#3b82f6" }}
              >
                <LayersIcon className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-mono-code uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  Team Workspace Invite
                </span>
                <h1 className="text-xl font-bold text-zinc-950 mt-2">{preview.name}</h1>
                {preview.description && (
                  <p className="text-xs text-zinc-600 mt-1">{preview.description}</p>
                )}
              </div>
              <div className="inline-flex items-center gap-2 text-xs font-mono-code text-zinc-500 bg-zinc-50 border border-zinc-200 px-3 py-1.5 rounded-lg">
                <UsersIcon className="w-3.5 h-3.5 text-zinc-600" />
                <span>
                  Hosted by {preview.ownerName} · {preview.memberCount} member
                  {preview.memberCount === 1 ? "" : "s"}
                </span>
              </div>
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className="btn-tactile w-full py-2.5 px-4 rounded-xl bg-black hover:bg-zinc-800 text-white text-xs font-mono-code font-medium disabled:opacity-50"
              >
                {joining
                  ? "Joining..."
                  : user
                    ? "Accept Invite & Open Workspace →"
                    : "Sign Up / Sign In to Join →"}
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default JoinProject;
