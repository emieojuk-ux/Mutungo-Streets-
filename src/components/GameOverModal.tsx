import React from 'react';
import { RotateCcw } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameOverModalProps {
  hud: HudSnapshot;
  onRestart: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({ hud, onRestart }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 safe-pad bg-slate-950/85">
      <div className="w-full max-w-sm max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl bg-slate-900 border border-rose-500/40 p-6 short:p-4 text-center shadow-2xl">
        <div className="text-xs font-semibold text-rose-400 tracking-wider uppercase mb-1">
          Run Ended
        </div>
        <h2 className="font-display text-3xl short:text-2xl font-bold text-white mb-2 short:mb-1">
          {hud.gameOverReason || 'Wasted'}
        </h2>
        <p className="text-xs text-slate-400 mb-5 short:mb-3">
          Solara PD and the streets caught up with you.
        </p>

        <div className="grid grid-cols-3 gap-2 py-3 short:py-2 px-2 rounded-lg bg-slate-950 border border-slate-800 mb-5 short:mb-3">
          <div>
            <div className="text-[11px] text-slate-400">Cash</div>
            <div className="font-display font-bold text-base text-emerald-400 tabular-nums">
              ${hud.cash.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Contracts</div>
            <div className="font-display font-bold text-base text-white tabular-nums">
              {hud.missionsCompleted}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Peak Stars</div>
            <div className="font-display font-bold text-base text-amber-400 tabular-nums">
              {hud.peakWanted}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRestart}
          className="w-full flex items-center justify-center gap-2 py-3 short:py-2.5 px-5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-base cursor-pointer transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Respawn in Solara Bay</span>
        </button>
      </div>
    </div>
  );
};
