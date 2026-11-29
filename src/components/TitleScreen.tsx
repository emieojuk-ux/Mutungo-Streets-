import React, { useEffect } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  muted,
  onStart,
  onToggleMute,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 safe-pad short:py-3 short:px-6 overflow-y-auto pointer-events-none bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-slate-950/45">
      {/* Top Bar: Audio Toggle */}
      <div className="flex justify-end pointer-events-auto shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          className="flex items-center gap-2 px-3.5 py-2 short:px-3 short:py-1.5 rounded-lg bg-slate-900/90 border border-white/15 text-slate-200 hover:bg-slate-800 text-xs font-medium transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'Audio Off' : 'Audio On'}</span>
        </button>
      </div>

      {/* Center-Left Hero Lockup over Calm Negative Space */}
      <div className="max-w-xl my-auto pointer-events-auto">
        <svg
          viewBox="0 0 460 116"
          className="w-full max-w-md short:max-w-[260px] mb-3 short:mb-1.5 drop-shadow-[0_6px_22px_rgba(0,0,0,0.65)]"
          aria-label="Solara Bay"
          role="img"
        >
          <defs>
            <linearGradient id="solaraGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="55%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <path
            d="M12 86 L42 22 L72 86 Z"
            fill="none"
            stroke="url(#solaraGrad)"
            strokeWidth="4.5"
          />
          <circle cx="42" cy="54" r="9" fill="url(#solaraGrad)" />
          <text
            x="92"
            y="62"
            fill="#ffffff"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="52"
            letterSpacing="2"
          >
            SOLARA
          </text>
          <text
            x="94"
            y="102"
            fill="url(#solaraGrad)"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="36"
            letterSpacing="9"
          >
            BAY
          </text>
        </svg>

        <p className="text-slate-200 text-sm sm:text-base short:text-xs max-w-md short:max-w-sm mb-6 short:mb-3 leading-relaxed short:leading-snug">
          Open-world coastal sandbox across 8x8 city blocks, Palm Park, and the Marina Pier. Hijack cars, outrun Solara PD, and clear street contracts.
        </p>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onStart}
            className="px-7 py-3.5 short:px-5 short:py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 active:scale-[0.98] text-slate-950 font-display font-bold text-base short:text-sm tracking-wide uppercase transition-all shadow-lg cursor-pointer"
          >
            Enter Solara Bay
          </button>
        </div>
      </div>

      {/* Bottom Single-Line Control Hint */}
      <div className="text-xs short:text-[11px] text-slate-300/90 tracking-wide shrink-0">
        <span>Touch: Left Stick Move · Right Drag Look · Thumb Buttons Action</span>
        <span className="mx-2 text-slate-500">·</span>
        <span>Desktop: WASD Move · Drag Look · F Enter Car · Shift Sprint/Drift · Space Attack/Horn</span>
      </div>
    </div>
  );
};
