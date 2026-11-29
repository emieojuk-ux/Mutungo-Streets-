import React, { useRef, useState } from 'react';
import { Bell, Bike, CarFront, Flame, Hand, Megaphone, Zap } from 'lucide-react';
import { InputManager } from '../game/input';
import { VehicleType } from '../game/types';

interface TouchControlsProps {
  input: InputManager;
  inVehicle: boolean;
  vehicleType: VehicleType | null;
  nearVehicle: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  input,
  inVehicle,
  vehicleType,
  nearVehicle,
}) => {
  const isBike = vehicleType === 'bicycle';
  const isTwoWheeler = vehicleType === 'bicycle' || vehicleType === 'motorcycle';
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const joyRadius = useRef(46);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    joyRadius.current = Math.max(32, rect.width * 0.36);
    setJoyActive(true);
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    input.joyX = 0;
    input.joyY = 0;
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const maxR = joyRadius.current;
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    setKnobOffset({ x: kx, y: ky });
    input.joyX = kx / maxR;
    input.joyY = -ky / maxR; // up on screen = +1 forward
  };

  // Right-side camera swipe-to-look area
  const onSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    input.handleSwipeStart(e.pointerId, e.clientX, e.clientY);
  };

  const onSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    input.handleSwipeMove(e.pointerId, e.clientX, e.clientY);
  };

  const onSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    input.handleSwipeEnd(e.pointerId);
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Right Half: Swipe-to-Look Camera Drag Zone (avoids top HUD & left joystick) */}
      <div
        onPointerDown={onSwipeDown}
        onPointerMove={onSwipeMove}
        onPointerUp={onSwipeUp}
        onPointerCancel={onSwipeUp}
        className="absolute top-16 short:top-14 right-0 bottom-0 left-[38%] pointer-events-auto touch-none"
        aria-label="Camera Look Area"
      />

      {/* Bottom-Left: Virtual Thumb Joystick (safe-area inset aware) */}
      <div className="absolute safe-ctrl-left pointer-events-auto">
        <div
          onPointerDown={onJoyDown}
          onPointerMove={onJoyMove}
          onPointerUp={onJoyUp}
          onPointerCancel={onJoyUp}
          className={`relative w-32 h-32 short:w-28 short:h-28 rounded-full border-2 touch-none flex items-center justify-center transition-opacity ${
            joyActive
              ? 'bg-slate-900/55 border-orange-400/70'
              : 'bg-slate-900/40 border-white/25'
          }`}
          aria-label="Virtual Movement Joystick"
        >
          {/* Subtle crosshairs */}
          <div className="absolute w-16 short:w-14 h-px bg-white/15 pointer-events-none" />
          <div className="absolute h-16 short:h-14 w-px bg-white/15 pointer-events-none" />
          {/* Thumb knob */}
          <div
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
            className="w-14 h-14 short:w-12 short:h-12 rounded-full bg-orange-500/80 border-2 border-white/80 shadow-lg pointer-events-none"
          />
        </div>
      </div>

      {/* Bottom-Right: Multi-Touch Driving & Action Cluster (safe-area inset aware) */}
      <div className="absolute safe-ctrl-right flex items-end gap-3.5 short:gap-2.5 pointer-events-auto">
        {/* Attack / Honk / Bell */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            input.triggerAttack();
          }}
          className="w-16 h-16 short:w-14 short:h-14 rounded-full bg-slate-900/65 active:bg-amber-500/80 border-2 border-white/30 flex flex-col items-center justify-center text-white shadow-lg active:scale-95 transition-transform touch-none"
          aria-label={inVehicle ? (isBike ? 'Ring Bell' : 'Honk Horn') : 'Punch Attack'}
        >
          {inVehicle ? (
            isBike ? (
              <Bell className="w-5 h-5 short:w-4 short:h-4" />
            ) : (
              <Megaphone className="w-5 h-5 short:w-4 short:h-4" />
            )
          ) : (
            <Hand className="w-5 h-5 short:w-4 short:h-4" />
          )}
          <span className="text-[10px] short:text-[9px] font-semibold mt-0.5">
            {inVehicle ? (isBike ? 'Ring' : 'Horn') : 'Hit'}
          </span>
        </button>

        {/* Sprint / Brake-Drift (Hold) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            input.touchSprint = true;
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            input.touchSprint = false;
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            input.touchSprint = false;
          }}
          className="w-16 h-16 short:w-14 short:h-14 rounded-full bg-slate-900/65 active:bg-rose-500/80 border-2 border-white/30 flex flex-col items-center justify-center text-white shadow-lg active:scale-95 transition-transform touch-none"
          aria-label={inVehicle ? (isBike ? 'Brake' : 'Brake or Drift') : 'Sprint'}
        >
          {inVehicle ? (
            <Flame className="w-5 h-5 short:w-4 short:h-4" />
          ) : (
            <Zap className="w-5 h-5 short:w-4 short:h-4" />
          )}
          <span className="text-[10px] short:text-[9px] font-semibold mt-0.5">
            {inVehicle ? (isBike ? 'Brake' : 'Drift') : 'Run'}
          </span>
        </button>

        {/* Action (Enter / Exit Vehicle) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            input.triggerAction();
          }}
          className={`w-[72px] h-[72px] short:w-16 short:h-16 rounded-full border-2 flex flex-col items-center justify-center shadow-lg active:scale-95 transition-all touch-none ${
            inVehicle || nearVehicle
              ? 'bg-orange-500/85 border-white text-slate-950'
              : 'bg-slate-900/55 border-white/25 text-slate-300'
          }`}
          aria-label={inVehicle ? 'Exit Vehicle' : 'Enter Vehicle'}
        >
          {isTwoWheeler ? (
            <Bike className="w-6 h-6 short:w-5 short:h-5" />
          ) : (
            <CarFront className="w-6 h-6 short:w-5 short:h-5" />
          )}
          <span className="text-[11px] short:text-[10px] font-bold mt-0.5">
            {inVehicle ? 'Exit' : 'Enter'}
          </span>
        </button>
      </div>
    </div>
  );
};
