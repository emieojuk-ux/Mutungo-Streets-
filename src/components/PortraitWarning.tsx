import React from 'react';

export const PortraitWarning: React.FC = () => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rotate Device to Landscape"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/96 backdrop-blur-md text-center safe-pad px-6"
    >
      {/* Animated Phone Rotation Icon */}
      <div className="mb-6 flex items-center justify-center">
        <div className="relative w-28 h-28 flex items-center justify-center">
          {/* Subtle curved rotation guide arc */}
          <svg
            viewBox="0 0 112 112"
            className="absolute inset-0 w-full h-full text-orange-400/75"
            aria-hidden="true"
          >
            <path
              d="M 86 52 A 32 32 0 0 0 56 22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="4 4"
            />
            <polygon points="52,22 60,17 60,27" fill="currentColor" />
          </svg>

          {/* Rotating Phone Silhouette */}
          <svg
            viewBox="0 0 64 64"
            className="w-16 h-16 text-white animate-rotate-landscape drop-shadow-[0_4px_16px_rgba(249,115,22,0.35)]"
            aria-hidden="true"
          >
            <rect
              x="18"
              y="8"
              width="28"
              height="48"
              rx="5"
              fill="#0f172a"
              stroke="#fb923c"
              strokeWidth="2.75"
            />
            <rect x="22" y="14" width="20" height="34" rx="2" fill="#1e293b" />
            <circle cx="32" cy="52" r="1.8" fill="#94a3b8" />
            <line
              x1="28"
              y1="11.5"
              x2="36"
              y2="11.5"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide max-w-xs leading-snug">
        Please rotate your device to landscape to play Solara Bay.
      </h2>
    </div>
  );
};
