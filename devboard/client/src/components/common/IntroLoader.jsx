import React, { useEffect, useState } from "react";

const BRAND_LETTERS = ["D", "E", "V", "B", "O", "A", "R", "D"];

/**
 * Brief startup intro loader where the DEVBOARD letters fall into place
 * before smoothly revealing the home page.
 */
const IntroLoader = ({ onComplete }) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setExiting(true), 1750);
    const doneTimer = setTimeout(() => onComplete?.(), 2150);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      aria-label="Loading DevBoard"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#f8f9fc] bg-dev-grid select-none transition-all duration-500 ease-out ${
        exiting ? "opacity-0 scale-[1.02] pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="absolute w-96 h-96 rounded-full bg-purple-200/35 blur-3xl pointer-events-none"
      />

      <div className="relative flex flex-col items-center">
        <div
          className="flex items-center gap-1 sm:gap-1.5"
          style={{ perspective: "700px" }}
        >
          {BRAND_LETTERS.map((char, idx) => (
            <span
              key={`${char}-${idx}`}
              style={{ animationDelay: `${idx * 95}ms` }}
              className="letter-fall text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-zinc-950 font-sans"
            >
              {char}
            </span>
          ))}
          <span
            style={{ animationDelay: `${BRAND_LETTERS.length * 95}ms` }}
            className="letter-fall w-3.5 h-8 sm:w-4 sm:h-10 bg-zinc-950 ml-1.5 rounded-[2px]"
          />
        </div>

        <p
          style={{ animationDelay: "920ms" }}
          className="fade-up mt-3 text-[11px] sm:text-xs font-mono-code tracking-[0.2em] uppercase text-zinc-500"
        >
          Developer Kanban Workspace
        </p>

        {/* Sleek hairline progress bar */}
        <div className="mt-6 w-44 h-[2px] bg-zinc-200/90 rounded-full overflow-hidden">
          <div className="loader-bar h-full w-full bg-gradient-to-r from-zinc-900 via-blue-600 to-purple-600 rounded-full" />
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setExiting(true);
          setTimeout(() => onComplete?.(), 200);
        }}
        className="fixed bottom-6 right-6 px-3 py-1.5 rounded-full bg-white/80 hover:bg-white border border-zinc-200 text-[11px] font-mono-code text-zinc-600 hover:text-zinc-950 shadow-xs transition"
      >
        Skip →
      </button>
    </div>
  );
};

export default IntroLoader;
