/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { GameOverModal } from './components/GameOverModal';
import { HUD } from './components/HUD';
import { PauseModal } from './components/PauseModal';
import { PortraitWarning } from './components/PortraitWarning';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { SolaraEngine } from './game/engine';
import {
  isMobileTouchDevice,
  isPortraitViewport,
  requestLandscapeOrientation,
} from './game/orientation';
import { HudSnapshot, QualityMode, TouchMode } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  health: 100,
  maxHealth: 100,
  cash: 250,
  wantedLevel: 0,
  wantedEvading: false,
  wantedEvadeProgress: 0,
  inVehicle: false,
  vehicleType: null,
  vehicleName: '',
  speedKmh: 0,
  vehicleCondition: null,
  vehicleHealthPct: 100,
  vehicleWarning: null,
  nearVehicle: false,
  nearVehicleName: '',
  interiorName: null,
  timeOfDayLabel: '16:30',
  isNight: false,
  mission: null,
  missionsCompleted: 0,
  peakWanted: 0,
  gameOverReason: '',
  toastText: null,
  muted: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolaraEngine | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [contextLost, setContextLost] = useState(false);
  const [touchMode, setTouchMode] = useState<TouchMode>('auto');
  const [qualityMode, setQualityMode] = useState<QualityMode>('auto');
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const syncViewportState = () => {
      const hasTouch =
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0);
      setIsTouchDevice(hasTouch);
      setIsMobileDevice(isMobileTouchDevice());
      setIsPortrait(isPortraitViewport());
      engineRef.current?.forceResize();
    };

    syncViewportState();
    window.addEventListener('resize', syncViewportState);
    window.addEventListener('orientationchange', syncViewportState);
    window.visualViewport?.addEventListener('resize', syncViewportState);
    screen.orientation?.addEventListener?.('change', syncViewportState);

    return () => {
      window.removeEventListener('resize', syncViewportState);
      window.removeEventListener('orientationchange', syncViewportState);
      window.visualViewport?.removeEventListener('resize', syncViewportState);
      screen.orientation?.removeEventListener?.('change', syncViewportState);
    };
  }, []);

  const showPortraitWarning = isMobileDevice && isPortrait;

  // Clear stuck touch/joystick input whenever device rotates into portrait warning
  useEffect(() => {
    if (showPortraitWarning) {
      engineRef.current?.input.resetActiveInput();
    }
  }, [showPortraitWarning]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SolaraEngine(
      mount,
      (snapshot) => setHud(snapshot),
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep engine's minimap canvas reference synced when HUD mounts
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setMinimapCanvas(
        hud.phase === 'playing' ? minimapRef.current : null
      );
    }
  }, [hud.phase]);

  const showTouchControls =
    hud.phase === 'playing' &&
    (touchMode === 'on' || (touchMode === 'auto' && isTouchDevice));

  const tryLockLandscape = () => {
    if (isMobileDevice || isTouchDevice) {
      void requestLandscapeOrientation();
    }
  };

  const handleStartGame = () => {
    tryLockLandscape();
    engineRef.current?.startGame();
  };

  const handleResumeGame = () => {
    tryLockLandscape();
    engineRef.current?.resumeGame();
  };

  const handleRestartGame = () => {
    tryLockLandscape();
    engineRef.current?.restartGame();
  };

  const handleQualityChange = (mode: QualityMode) => {
    setQualityMode(mode);
    engineRef.current?.setQualityMode(mode);
  };

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-slate-950 select-none">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center safe-pad">
          <div className="max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6">
            <h2 className="font-display text-xl font-bold text-white mb-2">
              Graphics Context Paused
            </h2>
            <p className="text-sm text-slate-300">
              Your browser temporarily paused WebGL rendering. Waiting for GPU recovery...
            </p>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleScreen
          muted={hud.muted}
          onStart={handleStartGame}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Active Gameplay HUD & Touch Controls */}
      {hud.phase === 'playing' && (
        <>
          <HUD
            hud={hud}
            minimapRef={minimapRef}
            showTouchHints={showTouchControls}
            onPause={() => engineRef.current?.pauseGame()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onToggleCamera={() => engineRef.current?.toggleCameraView()}
          />
          {showTouchControls && engineRef.current && (
            <TouchControls
              input={engineRef.current.input}
              inVehicle={hud.inVehicle}
              vehicleType={hud.vehicleType}
              nearVehicle={hud.nearVehicle}
            />
          )}
        </>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <PauseModal
          touchMode={touchMode}
          qualityMode={qualityMode}
          muted={hud.muted}
          onResume={handleResumeGame}
          onRestart={handleRestartGame}
          onChangeTouchMode={setTouchMode}
          onChangeQuality={handleQualityChange}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSelectMission={(id) => engineRef.current?.selectMission(id)}
        />
      )}

      {/* Game Over Modal */}
      {hud.phase === 'gameover' && (
        <GameOverModal
          hud={hud}
          onRestart={handleRestartGame}
        />
      )}

      {/* Mobile Portrait Orientation Warning Overlay */}
      {showPortraitWarning && <PortraitWarning />}
    </div>
  );
}
