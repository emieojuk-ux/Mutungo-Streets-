import React from 'react';
import { Camera, Pause, Star, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface HUDProps {
  hud: HudSnapshot;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  showTouchHints: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onToggleCamera?: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  minimapRef,
  showTouchHints,
  onPause,
  onToggleMute,
  onToggleCamera,
}) => {
  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-hud">
      {/* Top Row: Minimap (Left), Mission Banner (Center), Stats & Pause (Right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Minimap Radar + Vehicle Speedometer (side-by-side on short landscape phones) */}
        <div className="flex flex-col short:flex-row short:items-start gap-1.5 short:gap-2">
          <div className="relative rounded-xl overflow-hidden border-2 border-slate-700/90 bg-slate-950/90 shadow-lg w-[108px] h-[108px] sm:w-[132px] sm:h-[132px] short:w-[82px] short:h-[82px] shrink-0">
            <canvas
              ref={minimapRef}
              width={132}
              height={132}
              className="w-full h-full block"
            />
            <span className="absolute top-1 left-1.5 text-[10px] font-bold text-slate-300/90 tracking-wider">
              N
            </span>
          </div>
          {hud.inVehicle && (
            <div className="bg-slate-950/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 short:px-2 short:py-1 flex flex-col gap-1 short:gap-0.5 w-[132px] short:w-[120px]">
              <div className="flex items-baseline justify-between gap-1.5">
                <span className="text-[11px] short:text-[10px] font-medium text-slate-300 truncate max-w-[66px] short:max-w-[54px]">
                  {hud.vehicleName}
                </span>
                <span className="font-display font-bold text-sm short:text-xs text-orange-400 tabular-nums">
                  {hud.speedKmh} <span className="text-[9px] text-slate-400">KM/H</span>
                </span>
              </div>
              <div className="flex items-center justify-between text-[9px] font-semibold tracking-wide">
                <span
                  className={
                    hud.vehicleHealthPct > 70
                      ? 'text-emerald-400'
                      : hud.vehicleHealthPct > 32
                      ? 'text-amber-400'
                      : 'text-rose-400'
                  }
                >
                  {hud.vehicleCondition ?? 'Showroom'}
                </span>
                <span className="text-slate-400 tabular-nums">{hud.vehicleHealthPct}%</span>
              </div>
              <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.vehicleHealthPct > 70
                      ? 'bg-emerald-500'
                      : hud.vehicleHealthPct > 32
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${hud.vehicleHealthPct}%` }}
                />
              </div>
              {hud.vehicleWarning && (
                <div className="text-[9px] font-bold text-rose-400 tracking-wider uppercase leading-tight">
                  {hud.vehicleWarning}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Active Mission Objective + Toast */}
        <div className="flex flex-col items-center gap-1.5 short:gap-1 max-w-xs sm:max-w-md short:max-w-[270px] flex-1 min-w-0">
          {hud.mission && (
            <div className="bg-slate-950/85 border border-slate-700/80 rounded-lg px-3.5 py-2 short:px-2.5 short:py-1 text-center shadow-lg w-full">
              <div className="flex items-center justify-center gap-2 short:gap-1.5 text-xs short:text-[11px] font-display font-bold text-amber-400">
                <span className="truncate">{hud.mission.title}</span>
                <span className="text-slate-500">·</span>
                <span className="tabular-nums text-white">{hud.mission.timeLeft}s</span>
                {hud.mission.progressText && (
                  <>
                    <span className="text-slate-500">·</span>
                    <span className="tabular-nums text-cyan-300">{hud.mission.progressText}</span>
                  </>
                )}
              </div>
              <p className="text-[11px] sm:text-xs short:text-[10px] text-slate-200 mt-0.5 leading-snug line-clamp-2">
                {hud.mission.objective}
              </p>
              {hud.mission.targetHealthPct !== undefined && (
                <div className="mt-1.5 short:mt-1 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-100"
                    style={{ width: `${hud.mission.targetHealthPct}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {hud.toastText && (
            <div className="bg-slate-900/90 border border-orange-500/40 rounded-md px-3 py-1 short:px-2.5 short:py-0.5 text-xs short:text-[11px] font-medium text-orange-200 shadow">
              {hud.toastText}
            </div>
          )}

          {hud.interiorName && (
            <div className="bg-slate-950/85 border border-cyan-500/40 rounded-md px-3 py-1 short:px-2.5 short:py-0.5 text-xs short:text-[11px] font-medium text-cyan-200 shadow">
              Inside {hud.interiorName}
            </div>
          )}

          {!hud.inVehicle && hud.nearVehicle && !showTouchHints && (
            <div className="bg-slate-950/85 border border-slate-700/80 rounded-md px-3 py-1 text-xs text-slate-200">
              Press <span className="font-bold text-orange-400">F</span> to{' '}
              {hud.nearVehicleName === 'Solara Cruiser' || hud.nearVehicleName === 'Apex 600'
                ? 'ride'
                : 'drive'}{' '}
              {hud.nearVehicleName}
            </div>
          )}
        </div>

        {/* Top-Right: Cash, Health, Wanted Stars, Time & Controls */}
        <div className="flex flex-col items-end gap-1.5 short:gap-1 shrink-0">
          <div className="flex items-center gap-2 short:gap-1.5">
            {/* Cash & Clock Cluster */}
            <div className="bg-slate-950/85 border border-slate-700/80 rounded-lg px-3 py-1.5 short:px-2.5 short:py-1 flex items-center gap-3 short:gap-2 shadow-lg">
              <div className="text-right">
                <div className="font-display font-bold text-base sm:text-lg short:text-sm text-emerald-400 tabular-nums leading-none">
                  ${hud.cash.toLocaleString()}
                </div>
                <div className="text-[10px] short:text-[9px] text-slate-400 tabular-nums mt-0.5">
                  {hud.timeOfDayLabel} {hud.isNight ? 'Night' : 'Day'}
                </div>
              </div>
              {/* Health Bar */}
              <div className="w-16 sm:w-20 short:w-14">
                <div className="flex justify-between text-[10px] short:text-[9px] text-slate-300 font-semibold mb-0.5">
                  <span>HP</span>
                  <span className="tabular-nums">{hud.health}</span>
                </div>
                <div className="h-2 short:h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      healthPct > 50
                        ? 'bg-emerald-500'
                        : healthPct > 25
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${healthPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Camera, Mute & Pause Buttons */}
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {hud.inVehicle && hud.hasCockpitCam && onToggleCamera && (
                <button
                  type="button"
                  onClick={onToggleCamera}
                  aria-label="Toggle Cockpit Camera"
                  title="Toggle Camera (V)"
                  className={`w-10 h-10 short:w-9 short:h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    hud.cockpitCamActive
                      ? 'bg-orange-500/90 border-orange-300 text-slate-950'
                      : 'bg-slate-950/85 border-slate-700/80 hover:bg-slate-800 text-slate-200'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'Unmute' : 'Mute'}
                className="w-10 h-10 short:w-9 short:h-9 rounded-lg bg-slate-950/85 border border-slate-700/80 hover:bg-slate-800 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                aria-label="Pause Game"
                className="w-10 h-10 short:w-9 short:h-9 rounded-lg bg-slate-950/85 border border-slate-700/80 hover:bg-slate-800 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Wanted Level (1-3 Stars) */}
          {hud.wantedLevel > 0 && (
            <div className="bg-slate-950/85 border border-rose-500/40 rounded-lg px-2.5 py-1 short:px-2 short:py-0.5 flex flex-col items-end gap-1 shadow-lg">
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((starIdx) => (
                  <Star
                    key={starIdx}
                    className={`w-4 h-4 short:w-3.5 short:h-3.5 ${
                      starIdx <= hud.wantedLevel
                        ? hud.wantedEvading
                          ? 'text-blue-400 fill-blue-400'
                          : 'text-amber-400 fill-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
              {hud.wantedEvading && (
                <div className="w-24 short:w-20">
                  <div className="text-[9px] text-blue-300 font-semibold text-right">
                    Evading PD
                  </div>
                  <div className="h-1 bg-slate-800 rounded-full overflow-hidden mt-0.5">
                    <div
                      className="h-full bg-blue-400 transition-all duration-100"
                      style={{ width: `${Math.round(hud.wantedEvadeProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Desktop Hint (only when touch controls are hidden) */}
      {!showTouchHints && (
        <div className="self-center bg-slate-950/75 border border-slate-800 rounded-md px-3 py-1 text-[11px] text-slate-300">
          WASD Move/Ride · Drag Mouse Look · F Enter/Exit · Shift Sprint/Drift · Space Hit/Horn/Bell · Esc Pause
        </div>
      )}
    </div>
  );
};
