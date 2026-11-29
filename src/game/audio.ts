import {
  ENGINE_AUDIO_PROFILES,
  EngineAudioProfile,
  EngineSampleLayer,
} from './constants';
import { VehicleType } from './types';

// ============================================================================
// AUDIO SYSTEM — AudioLoader + EngineAudioManager (AudioBufferSourceNode) + SFX
// ============================================================================

const ENGINE_LAYERS: readonly EngineSampleLayer[] = ['idle', 'accel', 'cruise', 'decel'];

export interface VehicleEngineTelemetry {
  type: VehicleType;
  speedNorm: number;
  rpm: number;
  throttle: number;
  gear: number;
  engineRunning: boolean;
  engineDamage: number;
  stalled: boolean;
  disabled: boolean;
  drifting?: boolean;
}

export type LayerLoadState = 'unloaded' | 'loading' | 'loaded' | 'missing';

interface SynthLoopSpec {
  baseHz: number;
  harmonics: number[]; // [1f, 2f, 3f, 4f, 5f, 6f]
  halfHarmonics: [number, number, number]; // [1.5f, 2.5f, 3.5f] V8/V10/exhaust growl
  subWeight: number;
  drive: number;
  airAmount: number;
  bodyFreqHz: number;
  bodyGainDb: number;
}

const SYNTH_LOOP_SPECS: Record<VehicleType, SynthLoopSpec> = {
  compact: {
    baseHz: 48,
    harmonics: [0.88, 1.0, 0.72, 0.46, 0.28, 0.16],
    halfHarmonics: [0.2, 0.14, 0.08],
    subWeight: 0.48,
    drive: 2.9,
    airAmount: 0.2,
    bodyFreqHz: 138,
    bodyGainDb: 5.5,
  },
  sedan: {
    baseHz: 44,
    harmonics: [0.95, 0.92, 0.64, 0.38, 0.22, 0.12],
    halfHarmonics: [0.24, 0.16, 0.08],
    subWeight: 0.58,
    drive: 2.6,
    airAmount: 0.18,
    bodyFreqHz: 120,
    bodyGainDb: 6.0,
  },
  sports: {
    baseHz: 40,
    harmonics: [0.95, 1.0, 0.92, 0.7, 0.52, 0.36],
    halfHarmonics: [0.46, 0.34, 0.18],
    subWeight: 0.74,
    drive: 4.0,
    airAmount: 0.28,
    bodyFreqHz: 105,
    bodyGainDb: 8.5,
  },
  performance_sedan: {
    baseHz: 39,
    harmonics: [0.98, 1.0, 0.94, 0.72, 0.54, 0.36],
    halfHarmonics: [0.48, 0.36, 0.2],
    subWeight: 0.78,
    drive: 4.1,
    airAmount: 0.3,
    bodyFreqHz: 102,
    bodyGainDb: 8.8,
  },
  police: {
    baseHz: 38,
    harmonics: [1.0, 0.94, 0.74, 0.52, 0.34, 0.2],
    halfHarmonics: [0.44, 0.3, 0.15],
    subWeight: 0.76,
    drive: 3.5,
    airAmount: 0.23,
    bodyFreqHz: 98,
    bodyGainDb: 8.0,
  },
  suv: {
    baseHz: 36,
    harmonics: [1.0, 0.88, 0.64, 0.42, 0.24, 0.14],
    halfHarmonics: [0.38, 0.24, 0.12],
    subWeight: 0.74,
    drive: 2.8,
    airAmount: 0.19,
    bodyFreqHz: 95,
    bodyGainDb: 7.5,
  },
  pickup: {
    baseHz: 34,
    harmonics: [1.0, 0.96, 0.74, 0.5, 0.3, 0.18],
    halfHarmonics: [0.48, 0.32, 0.16],
    subWeight: 0.82,
    drive: 3.3,
    airAmount: 0.21,
    bodyFreqHz: 90,
    bodyGainDb: 8.5,
  },
  van: {
    baseHz: 33,
    harmonics: [1.0, 0.78, 0.58, 0.44, 0.28, 0.16],
    halfHarmonics: [0.34, 0.26, 0.18],
    subWeight: 0.76,
    drive: 2.7,
    airAmount: 0.19,
    bodyFreqHz: 88,
    bodyGainDb: 7.0,
  },
  motorcycle: {
    baseHz: 68,
    harmonics: [0.76, 1.0, 0.96, 0.82, 0.6, 0.42],
    halfHarmonics: [0.22, 0.28, 0.16],
    subWeight: 0.28,
    drive: 4.1,
    airAmount: 0.28,
    bodyFreqHz: 215,
    bodyGainDb: 6.5,
  },
  bicycle: {
    baseHz: 0,
    harmonics: [0],
    halfHarmonics: [0, 0, 0],
    subWeight: 0,
    drive: 1,
    airAmount: 0,
    bodyFreqHz: 100,
    bodyGainDb: 0,
  },
};

/**
 * Robust async AudioBuffer loader with caching, in-flight deduplication,
 * SPA HTML-fallback protection, and seamless procedural loop buffer synthesis
 * when external recordings are not present on disk.
 */
export class AudioLoader {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private fallbackCache = new Map<string, AudioBuffer>();
  private inFlightLoads = new Map<string, Promise<AudioBuffer | null>>();
  private missingUrls = new Set<string>();
  private customSamples: Partial<Record<VehicleType, Partial<Record<EngineSampleLayer, string>>>> = {};
  private preloadedTypes = new Set<VehicleType>();

  public attachContext(ctx: AudioContext | null): void {
    this.ctx = ctx;
  }

  public getSampleUrl(type: VehicleType, layer: EngineSampleLayer): string {
    return this.customSamples[type]?.[layer] ?? ENGINE_AUDIO_PROFILES[type].samples[layer];
  }

  public setSampleUrls(
    type: VehicleType,
    urls: Partial<Record<EngineSampleLayer, string>>
  ): void {
    this.customSamples[type] = {
      ...(this.customSamples[type] ?? {}),
      ...urls,
    };
    for (const url of Object.values(urls)) {
      if (url) {
        this.missingUrls.delete(url);
      }
    }
    this.preloadedTypes.delete(type);
  }

  public registerBuffer(
    type: VehicleType,
    layer: EngineSampleLayer,
    buffer: AudioBuffer
  ): string {
    const url = this.getSampleUrl(type, layer);
    this.missingUrls.delete(url);
    this.bufferCache.set(url, buffer);
    return url;
  }

  public getLoadedBuffer(type: VehicleType, layer: EngineSampleLayer): AudioBuffer | null {
    const url = this.getSampleUrl(type, layer);
    return this.bufferCache.get(url) ?? null;
  }

  public getStatus(type: VehicleType, layer: EngineSampleLayer): LayerLoadState {
    const profile = ENGINE_AUDIO_PROFILES[type];
    if (!profile.hasEngine) return 'missing';
    const url = this.getSampleUrl(type, layer);
    if (this.bufferCache.has(url)) return 'loaded';
    if (this.inFlightLoads.has(url)) return 'loading';
    if (this.missingUrls.has(url)) return 'missing';
    return 'unloaded';
  }

  public hasPreloaded(type: VehicleType): boolean {
    return this.preloadedTypes.has(type);
  }

  public async load(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const cached = this.bufferCache.get(url);
    if (cached) return cached;
    if (this.missingUrls.has(url)) return null;

    const existing = this.inFlightLoads.get(url);
    if (existing) return existing;

    const promise = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          this.missingUrls.add(url);
          return null;
        }
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        // Reject SPA index.html or JSON responses served with HTTP 200
        if (contentType.includes('text/html') || contentType.includes('application/json')) {
          this.missingUrls.add(url);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        if (arrayBuf.byteLength <= 64 || !this.ctx) {
          this.missingUrls.add(url);
          return null;
        }
        const decoded = await this.ctx.decodeAudioData(arrayBuf);
        this.bufferCache.set(url, decoded);
        return decoded;
      } catch {
        this.missingUrls.add(url);
        return null;
      } finally {
        this.inFlightLoads.delete(url);
      }
    })();

    this.inFlightLoads.set(url, promise);
    return promise;
  }

  public async preloadVehicle(
    type: VehicleType,
    onLayerLoaded?: (layer: EngineSampleLayer, url: string, buffer: AudioBuffer) => void
  ): Promise<void> {
    const profile = ENGINE_AUDIO_PROFILES[type];
    if (!profile.hasEngine || !this.ctx) return;

    this.preloadedTypes.add(type);
    await Promise.allSettled(
      ENGINE_LAYERS.map(async (layer) => {
        const url = this.getSampleUrl(type, layer);
        const buf = await this.load(url);
        if (buf && onLayerLoaded) {
          onLayerLoaded(layer, url, buf);
        }
      })
    );
  }

  /**
   * Returns a cached, seamlessly loopable PCM AudioBuffer for a vehicle layer
   * when external recorded files are missing, so AudioBufferSourceNode always plays.
   */
  public getOrCreateFallbackLoop(type: VehicleType, layer: EngineSampleLayer): AudioBuffer | null {
    if (!this.ctx) return null;
    const profile = ENGINE_AUDIO_PROFILES[type];
    if (!profile.hasEngine) return null;

    const key = `${type}:${layer}`;
    const existing = this.fallbackCache.get(key);
    if (existing) return existing;

    const buf = this.synthesizeLoopBuffer(this.ctx, type, layer);
    this.fallbackCache.set(key, buf);
    return buf;
  }

  private synthesizeLoopBuffer(
    ctx: AudioContext,
    type: VehicleType,
    layer: EngineSampleLayer
  ): AudioBuffer {
    const spec = SYNTH_LOOP_SPECS[type];
    const sampleRate = ctx.sampleRate;
    const baseHz = Math.max(24, spec.baseHz);

    // Choose an even integer number of firing cycles so 0.5x sub-octave also loops seamlessly
    const evenCycles = Math.max(20, Math.round((baseHz * 0.72) / 2) * 2);
    const length = Math.max(2048, Math.round((evenCycles / baseHz) * sampleRate));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Layer-specific tonal sculpting
    const layerDrive =
      layer === 'accel'
        ? spec.drive * 1.32
        : layer === 'decel'
        ? spec.drive * 1.1
        : layer === 'cruise'
        ? spec.drive * 0.78
        : spec.drive * 0.65;

    const upperBoost =
      layer === 'accel' ? 1.25 : layer === 'decel' ? 1.05 : layer === 'cruise' ? 0.75 : 0.45;
    const airScale =
      layer === 'accel' ? 1.35 : layer === 'decel' ? 1.15 : layer === 'cruise' ? 0.8 : 0.35;

    // Pre-build short band-limited filtered noise loop using exact integer harmonic phases
    // so combustion air roar loops with zero discontinuity
    const phaseScale = (Math.PI * 2 * evenCycles) / length;
    const h = spec.harmonics;
    const hh = spec.halfHarmonics;
    let peak = 0.001;

    // Seeded pseudo-random deterministic noise buffer smoothed with 1-pole filter + seam crossfade
    const rawNoise = new Float32Array(length);
    let seed = type.length * 131 + layer.length * 977 + 17;
    let lpNoise = 0;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) | 0;
      const white = ((seed >>> 16) / 32768) - 1;
      lpNoise = lpNoise * 0.76 + white * 0.24;
      rawNoise[i] = lpNoise;
    }
    // Crossfade end of noise into start for seamless looping
    const xfade = Math.min(1024, Math.floor(length * 0.08));
    for (let i = 0; i < xfade; i++) {
      const a = i / xfade;
      rawNoise[i] = rawNoise[i] * a + rawNoise[length - xfade + i] * (1 - a);
    }

    const halfScale = layer === 'accel' ? 1.22 : layer === 'decel' ? 1.12 : 0.85;

    for (let i = 0; i < length; i++) {
      const p = i * phaseScale;

      // Sub-harmonic exhaust thump (0.5x) + half-order crank growl (1.5x, 2.5x, 3.5x) + cylinder harmonics
      let tone =
        spec.subWeight * Math.sin(p * 0.5) +
        (h[0] ?? 0.9) * Math.sin(p) +
        hh[0] * halfScale * Math.sin(p * 1.5 + 0.24) +
        (h[1] ?? 0.8) * upperBoost * Math.sin(p * 2 + 0.35) +
        hh[1] * halfScale * Math.sin(p * 2.5 - 0.31) +
        (h[2] ?? 0.55) * upperBoost * Math.sin(p * 3 - 0.42) +
        hh[2] * halfScale * Math.sin(p * 3.5 + 0.17) +
        (h[3] ?? 0.35) * upperBoost * Math.sin(p * 4 + 0.21) +
        (h[4] ?? 0.2) * upperBoost * Math.sin(p * 5 - 0.18) +
        (h[5] ?? 0.12) * upperBoost * Math.sin(p * 6 + 0.45);

      // Subtle idle combustion lope or decel overrun burble
      if (layer === 'idle') {
        const lope = 0.86 + 0.14 * Math.sin((Math.PI * 2 * 4 * i) / length);
        tone *= lope;
      } else if (layer === 'decel') {
        const burble = 0.84 + 0.16 * Math.sin((Math.PI * 2 * 7 * i) / length);
        tone *= burble;
      }

      // Pulse-modulated combustion grit fuses turbulent exhaust air into each cylinder stroke
      const pulseEnv = 0.32 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin(p), 2);
      const exhaustGrit = rawNoise[i] * spec.airAmount * airScale * pulseEnv;

      const combined = tone * 0.38 + exhaustGrit;
      const shaped = Math.tanh(combined * layerDrive);
      data[i] = shaped;
      const abs = Math.abs(shaped);
      if (abs > peak) peak = abs;
    }

    const norm = 0.88 / peak;
    for (let i = 0; i < length; i++) {
      data[i] *= norm;
    }

    return buffer;
  }

  public clear(): void {
    this.bufferCache.clear();
    this.fallbackCache.clear();
    this.inFlightLoads.clear();
    this.missingUrls.clear();
    this.preloadedTypes.clear();
  }
}

interface ActiveLayerNode {
  source: AudioBufferSourceNode;
  gain: GainNode;
  url: string;
  isRecorded: boolean;
}

interface ActiveEngineRig {
  type: VehicleType;
  layers: Partial<Record<EngineSampleLayer, ActiveLayerNode>>;
  bodyFilter: BiquadFilterNode;
  filter: BiquadFilterNode;
  busGain: GainNode;
  lastGear: number;
  shiftDipTimer: number;
  shiftBarkTimer: number;
  shutdownTimer: number;
  shuttingDown: boolean;
}

/**
 * Plays looping engine samples via AudioBufferSourceNode and maps live vehicle RPM,
 * throttle, speed, gear shifts, damage, and stall/shutdown state to playbackRate and GainNode volumes.
 */
export class EngineAudioManager {
  private ctx: AudioContext | null = null;
  private outputNode: AudioNode | null = null;
  private loader: AudioLoader;
  private activeRig: ActiveEngineRig | null = null;

  constructor(loader: AudioLoader) {
    this.loader = loader;
  }

  public attachAudioGraph(ctx: AudioContext | null, outputNode: AudioNode | null): void {
    this.ctx = ctx;
    this.outputNode = outputNode;
    this.loader.attachContext(ctx);
  }

  public async preloadVehicle(type: VehicleType): Promise<void> {
    await this.loader.preloadVehicle(type, (layer, url, buffer) => {
      if (this.activeRig && this.activeRig.type === type && !this.activeRig.shuttingDown) {
        this.attachLayerNode(this.activeRig, layer, url, buffer, true);
      }
    });
  }

  public setSampleUrls(
    type: VehicleType,
    urls: Partial<Record<EngineSampleLayer, string>>
  ): void {
    this.loader.setSampleUrls(type, urls);
    if (this.activeRig && this.activeRig.type === type) {
      this.stopActiveNodes();
    }
  }

  public registerBuffer(
    type: VehicleType,
    layer: EngineSampleLayer,
    buffer: AudioBuffer
  ): void {
    const url = this.loader.registerBuffer(type, layer, buffer);
    if (this.activeRig && this.activeRig.type === type && !this.activeRig.shuttingDown) {
      this.attachLayerNode(this.activeRig, layer, url, buffer, true);
    }
  }

  public getSampleStatus(type: VehicleType, layer: EngineSampleLayer): LayerLoadState {
    return this.loader.getStatus(type, layer);
  }

  private ensureRig(type: VehicleType): ActiveEngineRig | null {
    if (!this.ctx || !this.outputNode) return null;
    const profile = ENGINE_AUDIO_PROFILES[type];
    if (!profile.hasEngine) return null;

    if (this.activeRig && this.activeRig.type !== type) {
      this.stopActiveNodes();
    }

    if (!this.loader.hasPreloaded(type)) {
      void this.preloadVehicle(type);
    }

    if (!this.activeRig) {
      const synthSpec = SYNTH_LOOP_SPECS[type];
      const bodyFilter = this.ctx.createBiquadFilter();
      bodyFilter.type = 'peaking';
      bodyFilter.frequency.value = synthSpec.bodyFreqHz;
      bodyFilter.Q.value = profile.isMotorcycle ? 1.4 : 1.25;
      bodyFilter.gain.value = synthSpec.bodyGainDb;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = profile.filterMinHz;
      filter.Q.value = profile.isMotorcycle ? 1.25 : 0.9;

      const busGain = this.ctx.createGain();
      busGain.gain.value = 0;

      bodyFilter.connect(filter);
      filter.connect(busGain);
      busGain.connect(this.outputNode);

      this.activeRig = {
        type,
        layers: {},
        bodyFilter,
        filter,
        busGain,
        lastGear: 1,
        shiftDipTimer: 0,
        shiftBarkTimer: 0,
        shutdownTimer: 0,
        shuttingDown: false,
      };
    }

    this.activeRig.shuttingDown = false;
    this.activeRig.shutdownTimer = 0;

    // Ensure every layer has a looping AudioBufferSourceNode:
    // use recorded buffer if available, otherwise use synthesized loop AudioBuffer
    for (const layer of ENGINE_LAYERS) {
      const recordedBuf = this.loader.getLoadedBuffer(type, layer);
      const url = this.loader.getSampleUrl(type, layer);
      const currentNode = this.activeRig.layers[layer];

      if (recordedBuf && (!currentNode || !currentNode.isRecorded)) {
        this.attachLayerNode(this.activeRig, layer, url, recordedBuf, true);
      } else if (!currentNode) {
        const fallbackBuf = this.loader.getOrCreateFallbackLoop(type, layer);
        if (fallbackBuf) {
          this.attachLayerNode(this.activeRig, layer, url, fallbackBuf, false);
        }
      }
    }

    return this.activeRig;
  }

  private attachLayerNode(
    rig: ActiveEngineRig,
    layer: EngineSampleLayer,
    url: string,
    buffer: AudioBuffer,
    isRecorded: boolean
  ): void {
    if (!this.ctx) return;

    // Cleanly replace fallback node if a recorded buffer arrives
    const prev = rig.layers[layer];
    if (prev) {
      if (prev.isRecorded === isRecorded && prev.url === url) return;
      try {
        prev.source.stop();
        prev.source.disconnect();
        prev.gain.disconnect();
      } catch {
        // ignore
      }
      delete rig.layers[layer];
    }

    try {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      source.connect(gain);
      gain.connect(rig.bodyFilter);

      const offset =
        buffer.duration > 0.2 ? Math.random() * Math.min(0.35, buffer.duration * 0.5) : 0;
      source.start(this.ctx.currentTime, offset);

      rig.layers[layer] = { source, gain, url, isRecorded };
    } catch {
      // Ignore invalid buffer playback errors gracefully
    }
  }

  private stopActiveNodes(): void {
    const rig = this.activeRig;
    if (!rig) return;
    for (const layer of ENGINE_LAYERS) {
      const node = rig.layers[layer];
      if (node) {
        try {
          node.source.stop();
          node.source.disconnect();
          node.gain.disconnect();
        } catch {
          // ignore
        }
      }
    }
    try {
      rig.bodyFilter.disconnect();
      rig.filter.disconnect();
      rig.busGain.disconnect();
    } catch {
      // ignore
    }
    this.activeRig = null;
  }

  public shutdown(dt = 0.016): void {
    if (!this.ctx || !this.activeRig) return;
    const now = this.ctx.currentTime;
    const rig = this.activeRig;

    rig.shuttingDown = true;
    rig.shutdownTimer += dt;
    rig.busGain.gain.setTargetAtTime(0, now, 0.065);
    rig.filter.frequency.setTargetAtTime(180, now, 0.08);

    for (const layer of ENGINE_LAYERS) {
      const node = rig.layers[layer];
      if (node) {
        node.source.playbackRate.setTargetAtTime(0.45, now, 0.12);
      }
    }

    if (rig.shutdownTimer >= 0.28) {
      this.stopActiveNodes();
    }
  }

  /**
   * Maps vehicle RPM (from src/game/vehicles.ts), throttle, speed, gear shifts,
   * damage, and stall state to AudioBufferSourceNode playbackRate and GainNode volumes.
   */
  public update(
    telemetry: VehicleEngineTelemetry | null,
    timeSec: number,
    dt = 0.016
  ): void {
    if (!this.ctx || !this.outputNode) return;
    const now = this.ctx.currentTime;

    if (!telemetry) {
      this.shutdown(dt);
      return;
    }

    const profile: EngineAudioProfile = ENGINE_AUDIO_PROFILES[telemetry.type];
    if (!profile.hasEngine) {
      this.stopActiveNodes();
      return;
    }

    if (telemetry.disabled) {
      this.shutdown(dt);
      return;
    }

    const rig = this.ensureRig(telemetry.type);
    if (!rig) return;

    // Gear-shift micro dip + high-RPM upshift exhaust bark on sports & motorcycles
    if (telemetry.gear !== rig.lastGear) {
      const upshift = telemetry.gear > rig.lastGear && rig.lastGear > 0;
      rig.shiftDipTimer = upshift ? 0.08 : 0.05;
      if (
        upshift &&
        telemetry.rpm > 0.65 &&
        (telemetry.type === 'sports' ||
          telemetry.type === 'performance_sedan' ||
          profile.isMotorcycle)
      ) {
        rig.shiftBarkTimer = 0.095;
      }
      rig.lastGear = telemetry.gear;
    } else {
      if (rig.shiftDipTimer > 0) rig.shiftDipTimer = Math.max(0, rig.shiftDipTimer - dt);
      if (rig.shiftBarkTimer > 0) rig.shiftBarkTimer = Math.max(0, rig.shiftBarkTimer - dt);
    }

    const rpm = Math.max(0, Math.min(1, telemetry.rpm));
    const throttle = Math.max(0, Math.min(1, telemetry.throttle));
    const speedNorm = Math.max(0, Math.min(1.3, telemetry.speedNorm));
    const dmg = Math.max(0, Math.min(1, telemetry.engineDamage));
    const isMoto = !!profile.isMotorcycle;
    const responseTau = isMoto ? 0.028 : 0.05;

    // Stalled or shut off engine: wind down playbackRate and ramp volume to zero
    if (telemetry.stalled || !telemetry.engineRunning) {
      rig.busGain.gain.setTargetAtTime(0, now, 0.07);
      rig.filter.frequency.setTargetAtTime(Math.max(180, profile.filterMinHz * 0.35), now, 0.08);
      for (const layer of ENGINE_LAYERS) {
        const node = rig.layers[layer];
        if (node) {
          node.source.playbackRate.setTargetAtTime(
            Math.max(0.42, profile.minPitchRate * 0.55),
            now,
            0.1
          );
        }
      }
      return;
    }

    // Smooth crossfade weights across idle / accel / cruise / decel based on RPM & throttle
    const idleSpread = Math.max(0.01, 0.34 - profile.idleRpm);
    const rawIdle =
      Math.max(0, 1 - Math.max(0, rpm - profile.idleRpm) / idleSpread) * (1 - throttle * 0.55);

    const accelRpmBoost = Math.min(1, Math.max(0, (rpm - 0.14) / 0.72));
    const rawAccel =
      throttle * (0.45 + 0.55 * accelRpmBoost) * (isMoto ? 1.18 : 1.0) +
      (telemetry.drifting && throttle > 0.2 ? 0.22 : 0);

    const cruiseSpeedFactor = Math.min(1, Math.max(0, (speedNorm - 0.14) / 0.65));
    const steadyFactor = 1 - Math.abs(throttle - 0.35) * 0.6;
    const rawCruise =
      cruiseSpeedFactor *
      Math.max(0.15, steadyFactor) *
      (throttle > 0.05 ? 0.88 : 0.45) *
      (isMoto ? 0.78 : 1.0);

    const offThrottle = Math.max(0, 1 - throttle * 5.2);
    const overrunRpm = Math.min(1, Math.max(0, (rpm - profile.idleRpm - 0.08) / 0.55));
    const rawDecel =
      offThrottle *
      Math.max(overrunRpm, Math.min(1, speedNorm * 0.9)) *
      (isMoto ? 1.25 : 0.9);

    const targetWeights: Record<EngineSampleLayer, number> = {
      idle: rawIdle,
      accel: rawAccel,
      cruise: rawCruise,
      decel: rawDecel,
    };

    let availableSum = 0;
    for (const layer of ENGINE_LAYERS) {
      if (rig.layers[layer]) {
        availableSum += targetWeights[layer];
      }
    }

    for (const layer of ENGINE_LAYERS) {
      const node = rig.layers[layer];
      if (!node) continue;
      let normalizedWeight = 0;
      if (availableSum > 0.001) {
        normalizedWeight = targetWeights[layer] / availableSum;
      } else if (layer === 'idle') {
        normalizedWeight = 1;
      }
      node.gain.gain.setTargetAtTime(normalizedWeight, now, responseTau);
    }

    // Engine damage sputter & misfire roughness
    let misfireGain = 1;
    let misfirePitch = 0;
    if (dmg > 0.22) {
      const severity = (dmg - 0.22) / 0.78;
      const pulse =
        Math.sin(timeSec * (16 + severity * 14)) *
        Math.sin(timeSec * 6.7 + 1.1);
      if (pulse > 0.35) {
        misfireGain = Math.max(0.28, 1 - severity * 0.65);
        misfirePitch = -severity * 0.14;
      }
    }

    // Motorcycle / sports car exhaust overrun crackle on off-throttle decel
    let overrunPop = 1;
    if (
      (isMoto || telemetry.type === 'sports' || telemetry.type === 'performance_sedan') &&
      offThrottle > 0.5 &&
      rpm > 0.34
    ) {
      const pop = Math.sin(timeSec * (isMoto ? 31 : 24)) * Math.cos(timeSec * 19);
      if (pop > 0.58) {
        overrunPop = isMoto ? 1.16 : 1.12;
      }
    }

    const shiftDipFactor = rig.shiftDipTimer > 0 ? 0.74 : rig.shiftBarkTimer > 0 ? 1.15 : 1.0;

    // Map RPM & throttle load to master bus volume with strong acceleration swell
    const normRpm = Math.max(
      0,
      Math.min(1, (rpm - profile.idleRpm) / Math.max(0.1, 1 - profile.idleRpm))
    );
    const rpmVolume = 0.24 + normRpm * 0.28 + throttle * 0.22;
    const targetBusGain =
      rpmVolume * profile.volumeScale * misfireGain * overrunPop * shiftDipFactor;
    rig.busGain.gain.setTargetAtTime(targetBusGain, now, responseTau);

    // Dynamic lowpass cutoff sweeps dramatically open when accelerating
    const damageMuffle = 1 - dmg * 0.45;
    const filterNorm = Math.min(1, normRpm * 0.65 + throttle * 0.42);
    const filterCurve = Math.pow(filterNorm, 1.32);
    const targetCutoff =
      (profile.filterMinHz + (profile.filterMaxHz - profile.filterMinHz) * filterCurve) *
      damageMuffle;
    rig.filter.frequency.setTargetAtTime(
      Math.max(240, targetCutoff),
      now,
      responseTau
    );

    // Track exhaust resonator gently upward as RPM builds
    const synthSpec = SYNTH_LOOP_SPECS[telemetry.type];
    rig.bodyFilter.frequency.setTargetAtTime(
      synthSpec.bodyFreqHz * (1 + normRpm * 0.28),
      now,
      responseTau
    );

    // Map RPM to AudioBufferSourceNode.playbackRate across each layer
    const basePitch =
      profile.minPitchRate +
      (profile.maxPitchRate - profile.minPitchRate) * normRpm +
      throttle * (isMoto ? 0.08 : 0.04) +
      speedNorm * 0.04 +
      misfirePitch;

    for (const layer of ENGINE_LAYERS) {
      const node = rig.layers[layer];
      if (!node) continue;
      let layerPitch = basePitch;
      if (layer === 'idle') {
        layerPitch = Math.min(profile.minPitchRate * 1.28, Math.max(0.75, basePitch * 0.94));
      } else if (layer === 'decel') {
        layerPitch = Math.max(0.68, basePitch * (isMoto ? 1.03 : 0.97));
      }
      node.source.playbackRate.setTargetAtTime(
        Math.max(0.45, Math.min(2.6, layerPitch)),
        now,
        responseTau
      );
    }
  }

  public dispose(): void {
    this.stopActiveNodes();
    this.ctx = null;
    this.outputNode = null;
  }
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private screechNode: AudioBufferSourceNode | null = null;
  private screechGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private initialized = false;

  public readonly audioLoader = new AudioLoader();
  public readonly engineAudio = new EngineAudioManager(this.audioLoader);

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.48, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setEngineSampleUrls(
    type: VehicleType,
    urls: Partial<Record<EngineSampleLayer, string>>
  ): void {
    this.engineAudio.setSampleUrls(type, urls);
  }

  public registerEngineBuffer(
    type: VehicleType,
    layer: EngineSampleLayer,
    buffer: AudioBuffer
  ): void {
    this.engineAudio.registerBuffer(type, layer, buffer);
  }

  public getSampleStatus(type: VehicleType, layer: EngineSampleLayer): LayerLoadState {
    return this.engineAudio.getSampleStatus(type, layer);
  }

  public async preloadVehicle(type: VehicleType): Promise<void> {
    await this.engineAudio.preloadVehicle(type);
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.48;
      master.connect(ctx.destination);
      this.masterGain = master;

      this.engineAudio.attachAudioGraph(ctx, master);

      // Pre-build 1s white noise buffer for crashes, punches, and tire screeches
      const sampleRate = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sampleRate, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < sampleRate; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Continuous police siren oscillator
      const sirOsc = ctx.createOscillator();
      sirOsc.type = 'triangle';
      sirOsc.frequency.value = 660;
      const sirGain = ctx.createGain();
      sirGain.gain.value = 0;
      sirOsc.connect(sirGain);
      sirGain.connect(master);
      sirOsc.start();
      this.sirenOsc = sirOsc;
      this.sirenGain = sirGain;

      // Continuous tire screech (bandpass filtered noise)
      const scrSrc = ctx.createBufferSource();
      scrSrc.buffer = buf;
      scrSrc.loop = true;
      const scrFilter = ctx.createBiquadFilter();
      scrFilter.type = 'bandpass';
      scrFilter.frequency.value = 1850;
      scrFilter.Q.value = 4.5;
      const scrGain = ctx.createGain();
      scrGain.gain.value = 0;
      scrSrc.connect(scrFilter);
      scrFilter.connect(scrGain);
      scrGain.connect(master);
      scrSrc.start();
      this.screechNode = scrSrc;
      this.screechGain = scrGain;

      this.initialized = true;
    } catch {
      // Ignore if audio context blocked
    }
  }

  public updateContinuous(
    active: boolean,
    inVehicle: boolean,
    speedNorm: number,
    drifting: boolean,
    sirenActive: boolean,
    timeSec: number,
    telemetry?: VehicleEngineTelemetry | null,
    dt = 0.016,
    skipEngineUpdate = false
  ): void {
    if (!this.ctx || !this.initialized) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;

    if (!active) {
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.05);
      if (!skipEngineUpdate) {
        this.engineAudio.shutdown(0.05);
      }
      return;
    }

    if (!skipEngineUpdate) {
      this.engineAudio.update(inVehicle ? telemetry ?? null : null, timeSec, dt);
    }

    // Tire screech (preserved)
    if (this.screechGain) {
      const targetScreech = inVehicle && drifting && speedNorm > 0.2 ? 0.09 : 0;
      this.screechGain.gain.setTargetAtTime(targetScreech, now, 0.04);
    }

    // Police siren (preserved)
    if (this.sirenOsc && this.sirenGain) {
      if (sirenActive) {
        const wail = 640 + Math.sin(timeSec * 6.5) * 210;
        this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.045, now, 0.08);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public playBikeBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [1318.5, 1760].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [340, 425].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
      gain.gain.setValueAtTime(0.11, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.26);
    });
  }

  public playPunch(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.11);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.13);
  }

  public playImpact(strength = 1): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.45, 0.14 + strength * 0.22);

    // Low thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.18);
    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(vol, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);

    // Metallic crunch burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.7, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.17);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.06 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.2);
    });
  }

  public playDoor(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playMissionComplete(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playWantedAlert(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(520, now + 0.09);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playGlassBreak(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2400, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.65);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.45, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.72);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.68);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.75);
  }

  public playRepair(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Pneumatic wrench + restoration chime
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public dispose(): void {
    this.engineAudio.dispose();
    this.audioLoader.clear();
    try {
      this.sirenOsc?.stop();
      this.screechNode?.stop();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}
