import React from 'react';
import { Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { QualityMode, TouchMode } from '../game/types';

interface PauseModalProps {
  touchMode: TouchMode;
  qualityMode: QualityMode;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onChangeTouchMode: (m: TouchMode) => void;
  onChangeQuality: (q: QualityMode) => void;
  onToggleMute: () => void;
  onSelectMission: (id: number) => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  touchMode,
  qualityMode,
  muted,
  onResume,
  onRestart,
  onChangeTouchMode,
  onChangeQuality,
  onToggleMute,
  onSelectMission,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 safe-pad bg-slate-950/80">
      <div className="w-full max-w-md short:max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 p-6 short:p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-5 short:mb-3">
          <h2 className="font-display text-2xl short:text-xl font-bold text-white tracking-wide">
            Paused
          </h2>
          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>

        {/* Primary Actions */}
        <div className="grid grid-cols-2 gap-3 mb-5 short:mb-3">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 py-2.5 short:py-2 px-4 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 py-2.5 short:py-2 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart City</span>
          </button>
        </div>

        {/* Jump to Mission */}
        <div className="mb-4 short:mb-2.5">
          <div className="text-xs font-semibold text-slate-400 mb-2 short:mb-1">
            Start Contract
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 0, label: 'Hot Delivery' },
              { id: 1, label: 'Courier' },
              { id: 2, label: 'Interceptor' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMission(m.id);
                  onResume();
                }}
                className="py-2 short:py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 truncate cursor-pointer"
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Settings Row (side-by-side on compact landscape phones, stacked on desktop) */}
        <div className="grid grid-cols-1 short:grid-cols-2 gap-4 short:gap-3">
          {/* Touch Controls Mode */}
          <div>
            <div className="text-xs font-semibold text-slate-400 mb-2 short:mb-1">
              On-Screen Touch Controls
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950 rounded-lg">
              {(['auto', 'on', 'off'] as TouchMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeTouchMode(mode)}
                  className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                    touchMode === mode
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality */}
          <div>
            <div className="text-xs font-semibold text-slate-400 mb-2 short:mb-1">
              Graphics Quality
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950 rounded-lg">
              {(['auto', 'performance', 'high'] as QualityMode[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onChangeQuality(q)}
                  className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                    qualityMode === q
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
