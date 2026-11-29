import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AIManager } from './ai';
import { EngineAudioManager, SoundEngine, VehicleEngineTelemetry } from './audio';
import {
  BLOCK_COORDS,
  BLOCK_SIZE,
  VEHICLE_SPECS,
} from './constants';
import { InputManager } from './input';
import { MissionManager } from './missions';
import { resetCharacterPose, updateCharacterAnimation } from './characterAnimator';
import {
  clampToWorldBounds,
  CollisionPush,
  groundHeightAt,
  intersectSegmentBuildings,
  ParticlePool,
  resolveCircleBuildings,
  setWorldPhysicsConfig,
} from './physics';
import { PlayerController } from './player';
import {
  MUTUNGO_BUILDINGS,
  MUTUNGO_COMPOUNDS,
  MUTUNGO_LANDMARKS,
  MUTUNGO_ROADS,
  MUTUNGO_VEG_PATCHES,
  mutungoTerrainHeight,
} from './mutungoLayout';
import { createMutungoWorld, MUTUNGO_BOUNDS } from './mutungoWorld';
import { CityTextures, createCityTextures } from './textures';
import {
  GamePhase,
  HudSnapshot,
  MinimapData,
  MinimapEntity,
  MissionSummary,
  QualityMode,
  WorldMapId,
} from './types';
import {
  DebrisPool,
  getConditionStage,
  VehicleEffectsPool,
} from './vehicleDamage';
import { VehicleEntity, VehicleManager } from './vehicles';
import { createCityWorld, WalkInZone, WorldContext } from './world';

// ============================================================================
// CORE ENGINE — Renderer Lifecycle, Camera Collision, Game Loop & Minimap
// ============================================================================

const _push: CollisionPush = { hit: false, nx: 0, nz: 0 };
const _fpAnchorPos = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class SolaraEngine {
  public readonly input = new InputManager();
  public readonly audio = new SoundEngine();
  public readonly engineAudio: EngineAudioManager = this.audio.engineAudio;

  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onContextLostCb: (lost: boolean) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTarget: THREE.WebGLRenderTarget;

  private textures: CityTextures;
  private world: WorldContext;
  private player: PlayerController;
  private vehicleMgr: VehicleManager;
  private aiMgr: AIManager;
  private missionMgr: MissionManager;
  private particles: ParticlePool;
  private debrisPool: DebrisPool;
  private vehicleFx: VehicleEffectsPool;

  private phase: GamePhase = 'title';
  private worldId: WorldMapId = 'mutungo';
  private qualityMode: QualityMode = 'auto';
  private frameId = 0;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private repairCooldown = 0;
  private hudEmitAccum = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private gameOverReason = '';

  // Camera state
  private camYaw = 0; // 0 = behind player facing -Z
  private camPitch = 0.28;
  private camPos = new THREE.Vector3(0, 8, 160);
  private camLook = new THREE.Vector3(0, 1.5, 142);
  private cockpitCamActive = false;
  private cockpitLookYaw = 0;
  private cockpitLookPitch = 0;

  // Minimap cached list to avoid per-frame array allocations
  private minimapData: MinimapData = {
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    markerX: null,
    markerZ: null,
    markerColor: '#f59e0b',
    entities: [],
  };

  private lastDayInfo = { isNight: false, nightFactor: 0, timeLabel: '16:30' };
  private lastWantedEvade = { evading: false, evadeProgress: 0 };
  private lastMissionSummary: MissionSummary | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private orientationTimers: number[] = [];
  private disposed = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onContextLost: (lost: boolean) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLostCb = onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(w, h);

    const shadowsEnabled = !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.3, 420);

    // Studio PBR environment reflection
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    // Procedural textures & world
    this.textures = createCityTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.applyWorldPhysics();
    this.world = this.buildActiveWorld(shadowsEnabled);
    this.particles = new ParticlePool(this.scene, 84);
    this.debrisPool = new DebrisPool(this.scene);
    this.vehicleFx = new VehicleEffectsPool(this.scene, 160);
    this.player = new PlayerController(this.scene, this.textures.contactShadow, shadowsEnabled);
    this.resetPlayerForWorld();
    this.vehicleMgr = new VehicleManager(
      this.scene,
      this.textures.contactShadow,
      shadowsEnabled,
      this.textures
    );
    this.aiMgr = new AIManager(this.scene, this.textures.contactShadow, shadowsEnabled);
    this.missionMgr = new MissionManager(this.scene, this.worldId);

    // Populate live world immediately so Title Screen pans over a living neighborhood!
    this.vehicleMgr.spawnInitialFleet(this.worldId);
    this.aiMgr.spawnPedestrians(22, this.worldId);
    this.missionMgr.startMission(0, this.vehicleMgr);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.input.attach(canvas);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    screen.orientation?.addEventListener?.('change', this.handleOrientationChange);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.emitHud();
    this.scheduleNextFrame();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  public setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
    if (this.isSoftwareGl) return;
    if (mode === 'performance') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.world.sunLight.castShadow = false;
    } else {
      const pr = Math.min(window.devicePixelRatio || 1, mode === 'high' ? 2 : 1.75);
      this.renderer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = true;
      this.world.sunLight.castShadow = true;
    }
    this.handleResize();
  }

  public getQualityMode(): QualityMode {
    return this.qualityMode;
  }

  private applyWorldPhysics(): void {
    if (this.worldId === 'mutungo') {
      setWorldPhysicsConfig({
        ...MUTUNGO_BOUNDS,
        allowPier: false,
        groundHeightFn: mutungoTerrainHeight,
      });
    } else {
      setWorldPhysicsConfig({ allowPier: true, groundHeightFn: undefined });
    }
  }

  private buildActiveWorld(shadowsEnabled: boolean): WorldContext {
    if (this.worldId === 'mutungo') {
      return createMutungoWorld(
        this.scene,
        this.textures,
        shadowsEnabled,
        this.renderer.capabilities.getMaxAnisotropy()
      );
    }
    return createCityWorld(this.scene, this.textures, shadowsEnabled);
  }

  private resetPlayerForWorld(): void {
    if (this.worldId === 'mutungo') {
      this.player.reset(28, 43, -Math.PI * 0.55);
      this.camPos.set(36, 8, 48);
      this.camLook.set(28, 1.5, 43);
    } else {
      this.player.reset(-2, 142, Math.PI);
      this.camPos.set(0, 8, 160);
      this.camLook.set(0, 1.5, 142);
    }
  }

  public getWorldMap(): WorldMapId {
    return this.worldId;
  }

  public setWorldMap(id: WorldMapId): void {
    if (this.worldId === id) return;
    this.worldId = id;
    this.world.dispose();
    this.applyWorldPhysics();
    const shadowsEnabled = !this.isSoftwareGl && this.qualityMode !== 'performance';
    this.world = this.buildActiveWorld(shadowsEnabled);
    this.missionMgr.setWorldId(this.worldId);
    this.resetRun();
    this.emitHud();
  }

  public startGame(): void {
    this.audio.unlock();
    if (this.phase === 'title' || this.phase === 'gameover') {
      this.resetRun();
    }
    this.phase = 'playing';
    this.showToast(
      this.worldId === 'mutungo'
        ? 'Welcome to Mutungo, Kampala! Explore roads or follow the beacon.'
        : 'Welcome to Solara Bay. Follow the beacon to start!'
    );
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.engineAudio.shutdown(0.05);
      this.audio.updateContinuous(false, false, 0, false, false, 0, null, 0.05, true);
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.audio.unlock();
      this.phase = 'playing';
      this.lastTimeMs = performance.now();
      this.emitHud();
    }
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetRun();
    this.phase = 'playing';
    this.showToast('New run started in Solara Bay.');
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  public toggleCameraView(): void {
    const activeVehicle =
      this.player.inVehicleIndex >= 0
        ? this.vehicleMgr.vehicles[this.player.inVehicleIndex] ?? null
        : null;
    if (!activeVehicle?.rig.firstPersonAnchor) return;
    this.cockpitCamActive = !this.cockpitCamActive;
    this.cockpitLookYaw = 0;
    this.cockpitLookPitch = 0;
    this.showToast(this.cockpitCamActive ? 'First-Person Cockpit View' : 'Third-Person View');
    this.emitHud();
  }

  public selectMission(id: number): void {
    this.missionMgr.startMission(id, this.vehicleMgr);
    this.showToast(`Contract started: ${this.missionMgr.getSummary()?.title ?? ''}`);
    this.emitHud();
  }

  private resetRun(): void {
    this.scene.add(this.player.rig.group);
    this.player.rig.shadow.visible = true;
    this.player.rig.bodyGroup.scale.set(1, 1, 1);
    this.resetPlayerForWorld();
    this.debrisPool.clear();
    this.vehicleFx.clear();
    this.vehicleMgr.clearAll();
    this.vehicleMgr.spawnInitialFleet(this.worldId);
    this.aiMgr.resetWanted(this.vehicleMgr);
    this.aiMgr.peakWanted = 0;
    this.aiMgr.spawnPedestrians(22, this.worldId);
    this.missionMgr.resetAll(this.vehicleMgr);
    this.camYaw = this.worldId === 'mutungo' ? Math.PI * 0.45 : 0;
    this.camPitch = 0.26;
    this.cockpitCamActive = false;
    this.cockpitLookYaw = 0;
    this.cockpitLookPitch = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.repairCooldown = 0;
    this.gameOverReason = '';
    this.lastMissionSummary = this.missionMgr.getSummary();
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 3.2;
  }

  public forceResize(): void {
    this.handleResize();
  }

  private handleOrientationChange = (): void => {
    this.handleResize();
    for (const id of this.orientationTimers) {
      window.clearTimeout(id);
    }
    this.orientationTimers.length = 0;
    // Mobile browsers often settle clientWidth/clientHeight slightly after orientationchange fires
    this.orientationTimers.push(
      window.setTimeout(() => this.handleResize(), 60),
      window.setTimeout(() => this.handleResize(), 220)
    );
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCb(true);
  };

  private handleContextRestored = (): void => {
    this.onContextLostCb(false);
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.input.consumeMute()) {
      this.toggleMute();
    }

    if (this.phase === 'title') {
      this.elapsedSec += dt;
      this.updateTitleScene(dt);
    } else if (this.phase === 'playing') {
      this.elapsedSec += dt;
      this.updateGameplay(dt);
    } else {
      // Paused or GameOver — keep audio silent
      this.engineAudio.shutdown(dt);
      this.audio.updateContinuous(false, false, 0, false, false, this.elapsedSec, null, dt, true);
      const inp = this.input.sample(dt);
      if (this.phase === 'paused' && inp.pausePressed) {
        this.resumeGame();
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateTitleScene(dt: number): void {
    // Live traffic & pedestrians cruise while camera pans around active world
    const focusX = 0;
    const focusZ = this.worldId === 'mutungo' ? 5 : 20;
    this.aiMgr.updateTraffic(
      dt,
      this.elapsedSec,
      this.vehicleMgr,
      this.world.colliders,
      focusX,
      142,
      this.worldId
    );
    this.lastDayInfo = this.world.updateDayNight(this.elapsedSec, focusX, focusZ);
    this.vehicleMgr.updateEffectsAndKinematics(dt, focusX, focusZ);
    this.vehicleMgr.updateLightsAndVisuals(this.lastDayInfo.isNight, this.elapsedSec, focusX);

    const orbitAngle = this.elapsedSec * 0.14;
    const radX = this.worldId === 'mutungo' ? 68 : 76;
    const radZ = this.worldId === 'mutungo' ? 56 : 65;
    const cx = Math.sin(orbitAngle) * radX;
    const cz = (this.worldId === 'mutungo' ? 6 : 45) + Math.cos(orbitAngle) * radZ;
    this.camera.position.set(cx, this.worldId === 'mutungo' ? 28 : 32, cz);
    this.camera.lookAt(0, this.worldId === 'mutungo' ? 3.5 : 6, this.worldId === 'mutungo' ? 6 : 15);
  }

  private updateGameplay(dt: number): void {
    const inp = this.input.sample(dt);
    if (inp.pausePressed) {
      this.pauseGame();
      return;
    }

    // Brief hitstop freeze on heavy collisions
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt, inp);
      return;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    if (this.input.consumeCameraToggle()) {
      this.toggleCameraView();
    }

    // Camera look input
    if (this.cockpitCamActive) {
      this.cockpitLookYaw = THREE.MathUtils.clamp(
        this.cockpitLookYaw - inp.lookDeltaX,
        -1.05,
        1.05
      );
      this.cockpitLookPitch = THREE.MathUtils.clamp(
        this.cockpitLookPitch + inp.lookDeltaY,
        -0.28,
        0.32
      );
    } else {
      this.camYaw -= inp.lookDeltaX;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + inp.lookDeltaY, 0.08, 0.72);
    }

    const currentVehicle =
      this.player.inVehicleIndex >= 0
        ? this.vehicleMgr.vehicles[this.player.inVehicleIndex] ?? null
        : null;

    // Enter / Exit Vehicle action
    if (inp.actionPressed) {
      if (currentVehicle) {
        this.exitVehicle(currentVehicle);
      } else {
        const nearIdx = this.vehicleMgr.findNearestEnterable(this.player.x, this.player.z);
        if (nearIdx >= 0) {
          this.enterVehicle(nearIdx);
        }
      }
    }

    const activeVehicle =
      this.player.inVehicleIndex >= 0
        ? this.vehicleMgr.vehicles[this.player.inVehicleIndex] ?? null
        : null;

    if (activeVehicle) {
      // Driving / Riding mode
      const isTwoWheeler = !!VEHICLE_SPECS[activeVehicle.type].isTwoWheeler;
      this.player.rig.group.visible = isTwoWheeler;
      this.player.x = activeVehicle.x;
      this.player.y = activeVehicle.y;
      this.player.z = activeVehicle.z;
      this.player.yaw = activeVehicle.yaw;

      if (inp.attackPressed) {
        if (activeVehicle.type === 'bicycle') {
          this.audio.playBikeBell();
        } else {
          this.audio.playHorn();
        }
      }

      // Gently auto-align camera behind moving vehicle when not manually swiping
      if (this.cockpitCamActive) {
        if (Math.abs(inp.lookDeltaX) < 0.002 && Math.abs(activeVehicle.speed) > 2) {
          this.cockpitLookYaw = THREE.MathUtils.damp(this.cockpitLookYaw, 0, 3.5, dt);
        }
      } else if (Math.abs(inp.lookDeltaX) < 0.002 && Math.abs(activeVehicle.speed) > 4) {
        const behindYaw = activeVehicle.yaw + Math.PI;
        let diff = behindYaw - this.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.camYaw += diff * (1 - Math.exp(-2.2 * dt));
      }

      this.vehicleMgr.updatePlayerVehicle(
        activeVehicle,
        dt,
        inp,
        this.world.colliders,
        (ix, iz, intensity, hitX?: number, hitZ?: number) => {
          this.vehicleMgr.applyImpact(
            activeVehicle,
            intensity,
            hitX ?? ix,
            hitZ ?? iz,
            undefined,
            this.debrisPool,
            this.vehicleFx,
            () => this.audio.playGlassBreak(),
            (veh) => this.handleVehicleExploded(veh)
          );
          this.onHeavyImpact(ix, iz, intensity, intensity > 0.85 ? 8 * intensity : 0);
        },
        this.worldId === 'mutungo'
      );

      if (activeVehicle.type === 'bicycle' || activeVehicle.type === 'motorcycle') {
        updateCharacterAnimation(this.player.rig, this.player.animMem, {
          state: activeVehicle.type === 'motorcycle' ? 'ride_moto' : 'ride_bike',
          dt,
          elapsed: this.elapsedSec,
          speed: activeVehicle.speed,
          steerAngle: activeVehicle.steerAngle,
        });
      }

      if (activeVehicle.isDrifting && Math.random() < 0.45) {
        this.particles.spawnBurst(
          activeVehicle.x,
          activeVehicle.y + 0.25,
          activeVehicle.z,
          this.worldId === 'mutungo' ? 0xb46b42 : 0xcbd5e1,
          2,
          2.2,
          0.9
        );
      } else if (
        this.worldId === 'mutungo' &&
        Math.abs(activeVehicle.speed) > 9 &&
        Math.random() < 0.28
      ) {
        this.particles.spawnBurst(
          activeVehicle.x - Math.sin(activeVehicle.yaw) * 1.4,
          activeVehicle.y + 0.18,
          activeVehicle.z - Math.cos(activeVehicle.yaw) * 1.4,
          0xa6633e,
          1,
          1.4,
          0.75
        );
      }
    } else {
      // On foot mode
      this.player.updateOnFoot(
        dt,
        this.elapsedSec,
        inp,
        this.camYaw,
        this.world.colliders,
        (hx, hz) => {
          this.audio.playPunch();
          const hits = this.aiMgr.knockPedestriansInRadius(hx, hz, 1.85, (px, pz) => {
            this.particles.spawnBurst(px, 1.0, pz, 0xf59e0b, 6, 4.2, 0.8);
            this.player.cash += 35;
            this.audio.playPickup();
            this.aiMgr.addWantedStar(1, (lvl) => {
              this.audio.playWantedAlert();
              this.showToast(`Wanted Level ${lvl} Star!`);
            });
          });
          if (hits > 0) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
          }
        }
      );
    }

    // AI Traffic, Vehicle-to-Vehicle Collisions, Pedestrians & Police
    this.aiMgr.updateTraffic(
      dt,
      this.elapsedSec,
      this.vehicleMgr,
      this.world.colliders,
      this.player.x,
      this.player.z,
      this.worldId
    );

    this.vehicleMgr.resolveVehicleCollisions(dt, (a, b, intensity, hitX, hitZ) => {
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      if (a.role === 'traffic') a.stunTimer = 2.0;
      if (b.role === 'traffic') b.stunTimer = 2.0;

      const hitTarget = this.missionMgr.damageTargetIfMatch(a, b, intensity);
      if (hitTarget) {
        this.particles.spawnBurst(mx, 1.1, mz, 0xfef08a, 10, 6.5, 1.2);
      }

      const colorA = a.damage.baseColor;
      const colorB = b.damage.baseColor;
      this.vehicleMgr.applyImpact(
        a,
        intensity,
        hitX,
        hitZ,
        colorB,
        this.debrisPool,
        this.vehicleFx,
        () => this.audio.playGlassBreak(),
        (veh) => this.handleVehicleExploded(veh)
      );
      this.vehicleMgr.applyImpact(
        b,
        intensity,
        hitX,
        hitZ,
        colorA,
        this.debrisPool,
        this.vehicleFx,
        () => this.audio.playGlassBreak(),
        (veh) => this.handleVehicleExploded(veh)
      );

      if (a.occupiedByPlayer || b.occupiedByPlayer) {
        const dmg = intensity > 0.75 ? Math.round(intensity * 7) : 0;
        this.onHeavyImpact(mx, mz, intensity, dmg);
        const other = a.occupiedByPlayer ? b : a;
        if (other.role === 'police') {
          this.aiMgr.addWantedStar(Math.max(2, this.aiMgr.wantedLevel), (lvl) => {
            this.audio.playWantedAlert();
            this.showToast(`Wanted Level ${lvl} Stars!`);
          });
        } else if (other.role === 'traffic' && intensity > 0.55) {
          this.aiMgr.addWantedStar(1, (lvl) => {
            this.audio.playWantedAlert();
            this.showToast(`Wanted Level ${lvl} Star!`);
          });
        }
      }
    });

    this.aiMgr.updatePedestrians(
      dt,
      this.elapsedSec,
      this.player.x,
      this.player.z,
      activeVehicle !== null,
      activeVehicle,
      this.world.colliders,
      (px, pz) => {
        this.particles.spawnBurst(px, 0.9, pz, 0xfef08a, 7, 5, 0.9);
        this.audio.playImpact(0.7);
        this.player.cash += 40;
        this.aiMgr.addWantedStar(Math.min(3, this.aiMgr.wantedLevel + 1), (lvl) => {
          this.audio.playWantedAlert();
          this.showToast(`Wanted Level ${lvl} Star${lvl > 1 ? 's' : ''}!`);
        });
      }
    );

    this.lastWantedEvade = this.aiMgr.updatePolice(
      dt,
      this.player.x,
      this.player.z,
      activeVehicle !== null,
      this.vehicleMgr,
      this.world.colliders,
      (dmg) => {
        this.player.applyDamage(dmg);
        this.audio.playImpact(1.0);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
      },
      () => {
        this.player.cash += 100;
        this.audio.playMissionComplete();
        this.showToast('Police Lost! Escape Bonus +$100');
      },
      this.worldId
    );

    // Missions & Pickups
    this.lastMissionSummary = this.missionMgr.update(
      dt,
      this.elapsedSec,
      this.player.x,
      this.player.z,
      activeVehicle,
      this.vehicleMgr,
      this.world.colliders,
      {
        onCash: (amt) => {
          this.player.cash += amt;
          this.audio.playPickup();
          this.particles.spawnBurst(this.player.x, 1.2, this.player.z, 0x22c55e, 10, 4.5, 1.0);
          this.showToast(`Picked up Cash Briefcase +$${amt}`);
        },
        onHeal: (amt) => {
          this.player.heal(amt);
          this.audio.playPickup();
          this.particles.spawnBurst(this.player.x, 1.2, this.player.z, 0xef4444, 10, 4.5, 1.0);
          this.showToast(`Medkit Collected +${amt} Health`);
        },
        onMissionComplete: (title, reward) => {
          this.player.cash += reward;
          this.audio.playMissionComplete();
          this.particles.spawnBurst(this.player.x, 1.6, this.player.z, 0xfacc15, 14, 6.5, 1.3);
          this.showToast(`${title} Complete! +$${reward}`);
        },
        onMissionFail: (reason) => {
          this.showToast(reason);
        },
        onCheckpoint: (msg) => {
          this.audio.playPickup();
          this.showToast(msg);
        },
      }
    );

    // Walk-In Building Interior Triggers (Home Rest, Store Counter, Cafe Bar)
    for (let i = 0; i < this.world.interiorTriggers.length; i++) {
      const tr = this.world.interiorTriggers[i];
      if (tr.cooldown > 0) tr.cooldown = Math.max(0, tr.cooldown - dt);
      const ready = tr.cooldown <= 0;
      (tr.ringMesh.material as THREE.MeshBasicMaterial).opacity = ready
        ? 0.65 + Math.sin(this.elapsedSec * 4) * 0.15
        : 0.16;

      if (ready && activeVehicle === null) {
        const dx = this.player.x - tr.x;
        const dz = this.player.z - tr.z;
        if (dx * dx + dz * dz < tr.radius * tr.radius) {
          if (tr.kind === 'home') {
            if (this.player.health < 100 || this.aiMgr.wantedLevel > 0) {
              this.player.heal(100);
              this.aiMgr.resetWanted(this.vehicleMgr);
              this.audio.playMissionComplete();
              this.particles.spawnBurst(this.player.x, 1.3, this.player.z, 0x38bdf8, 12, 4.5, 1.0);
              this.showToast("Rested at Marco's House — Full HP & Wanted Cleared!");
              tr.cooldown = 8;
            } else {
              this.showToast("Marco's House — Safe & Rested.");
              tr.cooldown = 6;
            }
          } else if (tr.kind === 'store') {
            this.player.heal(50);
            this.player.cash += 85;
            this.audio.playPickup();
            this.particles.spawnBurst(this.player.x, 1.3, this.player.z, 0x22c55e, 10, 4.5, 1.0);
            this.showToast('24/7 Mart Counter: +$85 Cash & +50 HP!');
            tr.cooldown = 22;
          } else if (tr.kind === 'cafe') {
            this.player.heal(35);
            this.player.cash += 50;
            this.audio.playPickup();
            this.particles.spawnBurst(this.player.x, 1.3, this.player.z, 0xf59e0b, 10, 4.5, 1.0);
            this.showToast('Breeze Cafe Espresso: +$50 Tip & +35 HP!');
            tr.cooldown = 20;
          }
        }
      }
    }

    // Solara Auto Repair Bay Drive-In Restoration
    if (this.repairCooldown > 0) this.repairCooldown = Math.max(0, this.repairCooldown - dt);
    for (let i = 0; i < this.world.repairZones.length; i++) {
      const rz = this.world.repairZones[i];
      (rz.padMesh.material as THREE.MeshBasicMaterial).opacity =
        0.42 + Math.sin(this.elapsedSec * 3.5) * 0.14;
      if (activeVehicle && this.repairCooldown <= 0) {
        const dx = activeVehicle.x - rz.x;
        const dz = activeVehicle.z - rz.z;
        if (dx * dx + dz * dz < rz.radius * rz.radius) {
          const needsRepair =
            activeVehicle.health < activeVehicle.maxHealth - 1 ||
            activeVehicle.damage.scratchLevel > 0.05 ||
            activeVehicle.damage.dirtLevel > 0.05;
          if (needsRepair) {
            this.vehicleMgr.repairVehicle(activeVehicle);
            this.audio.playRepair();
            this.particles.spawnBurst(activeVehicle.x, 1.4, activeVehicle.z, 0x10b981, 14, 5.5, 1.2);
            this.showToast('Solara Auto Repair: Restored to Showroom Condition!');
            this.repairCooldown = 4.0;
          }
        }
      }
    }

    // Vehicle damage kinematics, debris, smoke/fire & lights
    this.vehicleMgr.updateEffectsAndKinematics(
      dt,
      this.camPos.x,
      this.camPos.z,
      this.vehicleFx,
      (veh) => {
        this.vehicleMgr.applyImpact(
          veh,
          0.9,
          veh.x,
          veh.z,
          undefined,
          this.debrisPool,
          this.vehicleFx,
          () => this.audio.playGlassBreak(),
          (ev) => this.handleVehicleExploded(ev),
          true
        );
        this.audio.playImpact(1.0);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
      }
    );
    this.debrisPool.update(dt);
    this.vehicleFx.update(dt);

    // Day/night, vehicle lights, particles & audio
    this.lastDayInfo = this.world.updateDayNight(
      this.elapsedSec,
      this.player.x,
      this.player.z
    );
    this.vehicleMgr.updateLightsAndVisuals(
      this.lastDayInfo.isNight,
      this.elapsedSec,
      this.aiMgr.wantedLevel
    );
    this.particles.update(dt);

    const speedNorm = activeVehicle
      ? Math.abs(activeVehicle.speed) / VEHICLE_SPECS[activeVehicle.type].maxSpeed
      : 0;
    const engineTelemetry: VehicleEngineTelemetry | null = activeVehicle
      ? {
          type: activeVehicle.type,
          speedNorm,
          rpm: activeVehicle.rpm,
          throttle: activeVehicle.throttle,
          gear: activeVehicle.gear,
          engineRunning: activeVehicle.engineRunning,
          engineDamage: activeVehicle.damage.engineDamage,
          stalled: activeVehicle.damage.stalled,
          disabled: activeVehicle.disabled || activeVehicle.damage.isUpsideDown,
          drifting: activeVehicle.isDrifting,
        }
      : null;
    this.engineAudio.update(engineTelemetry, this.elapsedSec, dt);
    this.audio.updateContinuous(
      true,
      activeVehicle !== null,
      speedNorm,
      activeVehicle?.isDrifting ?? false,
      this.aiMgr.wantedLevel > 0,
      this.elapsedSec,
      engineTelemetry,
      dt,
      true
    );

    // Check Game Over
    if (this.player.health <= 0) {
      this.phase = 'gameover';
      this.gameOverReason =
        this.aiMgr.wantedLevel > 0 ? 'Busted by Solara PD' : 'Critically Injured';
      this.engineAudio.shutdown(0.05);
      this.audio.updateContinuous(false, false, 0, false, false, 0, null, 0.05, true);
      this.emitHud();
      return;
    }

    const insideZone = activeVehicle ? null : this.getCurrentWalkInZone();
    this.updateCamera(dt, inp, activeVehicle, insideZone !== null);
    this.drawMinimap();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private handleVehicleExploded(v: VehicleEntity): void {
    this.audio.playExplosion();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);
    this.hitstopTimer = 0.05;
    if (v.occupiedByPlayer) {
      this.player.applyDamage(28);
      this.exitVehicle(v);
      this.showToast('Vehicle wrecked! Bailed out safely.');
    }
  }

  private onHeavyImpact(x: number, z: number, intensity: number, playerDmg: number): void {
    this.audio.playImpact(intensity);
    this.particles.spawnBurst(x, 0.85, z, 0xfbbf24, 9, 6.0, 1.0);
    this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(0.6, intensity * 0.45));
    if (intensity > 0.85) {
      this.hitstopTimer = 0.04;
    }
    if (playerDmg > 0) {
      this.player.applyDamage(playerDmg);
    }
  }

  private getCurrentWalkInZone(): WalkInZone | null {
    const px = this.player.x;
    const pz = this.player.z;
    for (let i = 0; i < this.world.walkInZones.length; i++) {
      const z = this.world.walkInZones[i];
      if (px >= z.minX && px <= z.maxX && pz >= z.minZ && pz <= z.maxZ) {
        return z;
      }
    }
    return null;
  }

  private enterVehicle(idx: number): void {
    const v = this.vehicleMgr.vehicles[idx];
    if (!v) return;
    if (v.role === 'police' && !v.occupiedByPlayer) {
      this.aiMgr.addWantedStar(2, (lvl) => {
        this.audio.playWantedAlert();
        this.showToast(`Police Cruiser Stolen! Wanted Level ${lvl}`);
      });
    } else if (v.role === 'traffic') {
      this.aiMgr.addWantedStar(1, (lvl) => {
        this.audio.playWantedAlert();
        this.showToast(`Vehicle Hijacked! Wanted Level ${lvl}`);
      });
    }
    v.role = 'parked';
    v.occupiedByPlayer = true;
    v.engineRunning = !v.disabled && !v.damage.isUpsideDown && !v.damage.stalled;
    void this.engineAudio.preloadVehicle(v.type);
    this.player.inVehicleIndex = idx;
    this.vehicleMgr.detachNpcRider(v);

    const isTwoWheeler = !!VEHICLE_SPECS[v.type].isTwoWheeler;
    this.player.setHelmetEquipped(v.type === 'motorcycle');
    this.player.rig.bodyGroup.scale.set(1, 1, 1);

    if (isTwoWheeler) {
      v.rig.chassisGroup.add(this.player.rig.group);
      this.player.rig.group.position.set(0, 0, 0);
      this.player.rig.group.rotation.set(0, 0, 0);
      this.player.rig.shadow.visible = false;
      this.player.rig.group.visible = true;
      updateCharacterAnimation(this.player.rig, this.player.animMem, {
        state: v.type === 'motorcycle' ? 'ride_moto' : 'ride_bike',
        dt: 0.05,
        elapsed: this.elapsedSec,
        speed: v.speed,
        steerAngle: v.steerAngle,
      });
    } else {
      this.player.rig.group.visible = false;
    }
    this.audio.playDoor();
  }

  private exitVehicle(v: VehicleEntity): void {
    v.occupiedByPlayer = false;
    v.braking = false;
    v.isDrifting = false;
    v.throttle = 0;
    v.engineRunning = false;
    this.engineAudio.shutdown(0.016);
    this.player.inVehicleIndex = -1;
    this.cockpitCamActive = false;
    this.cockpitLookYaw = 0;
    this.cockpitLookPitch = 0;
    this.player.setHelmetEquipped(false);

    // Detach back to world scene if mounted on bicycle/motorcycle
    if (this.player.rig.group.parent !== this.scene) {
      this.scene.add(this.player.rig.group);
    }
    this.player.rig.shadow.visible = true;
    resetCharacterPose(this.player.rig);

    // Place player beside left side
    const leftX = v.x - Math.cos(v.yaw) * 1.9;
    const leftZ = v.z + Math.sin(v.yaw) * 1.9;
    this.player.x = leftX;
    this.player.z = leftZ;
    resolveCircleBuildings(this.player, 0.5, this.world.colliders, _push);
    clampToWorldBounds(this.player, 0.5);
    this.player.y = groundHeightAt(this.player.x, this.player.z);
    this.player.speed = 0;
    this.player.rig.group.visible = true;
    this.player.syncMesh();
    this.audio.playDoor();
  }

  private updateCamera(
    dt: number,
    _inp: unknown,
    vehicle: VehicleEntity | null = null,
    insideBuilding = false
  ): void {
    const speedRatio = vehicle
      ? Math.min(1, Math.abs(vehicle.speed) / VEHICLE_SPECS[vehicle.type].maxSpeed)
      : 0;

    // First-person cockpit camera when toggled inside supported performance vehicles
    if (this.cockpitCamActive && vehicle?.rig.firstPersonAnchor) {
      if (this.camera.near !== 0.12) {
        this.camera.near = 0.12;
        this.camera.updateProjectionMatrix();
      }
      const targetFpFov = 68 + speedRatio * 10;
      if (Math.abs(this.camera.fov - targetFpFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFpFov, 7, dt);
        this.camera.updateProjectionMatrix();
      }

      vehicle.rig.firstPersonAnchor.getWorldPosition(_fpAnchorPos);

      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeIntensity > 0.005) {
        shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.45;
        shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.45;
        this.shakeIntensity *= Math.exp(-10 * dt);
      } else {
        this.shakeIntensity = 0;
      }

      this.camera.position.set(_fpAnchorPos.x + shakeX, _fpAnchorPos.y + shakeY, _fpAnchorPos.z);
      const lookYaw = vehicle.yaw + this.cockpitLookYaw;
      this.camera.lookAt(
        _fpAnchorPos.x + Math.sin(lookYaw) * 16,
        _fpAnchorPos.y - this.cockpitLookPitch * 8 - 0.55,
        _fpAnchorPos.z + Math.cos(lookYaw) * 16
      );
      return;
    }

    if (this.camera.near !== 0.3) {
      this.camera.near = 0.3;
      this.camera.updateProjectionMatrix();
    }

    const targetX = this.player.x;
    const targetY = this.player.y + (vehicle ? 1.55 : 1.7);
    const targetZ = this.player.z;

    const isTwoWheeler = vehicle ? !!VEHICLE_SPECS[vehicle.type].isTwoWheeler : false;
    const dist = insideBuilding
      ? 3.35
      : vehicle
      ? (isTwoWheeler ? 5.6 : 8.2) + speedRatio * 2.0
      : 5.8;

    const effectivePitch = insideBuilding ? Math.min(this.camPitch, 0.22) : this.camPitch;

    // Dynamic FOV widening at high speed
    const targetFov = vehicle ? 62 + speedRatio * 12 : 60;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    const horizDist = Math.cos(effectivePitch) * dist;
    const vertDist = Math.sin(effectivePitch) * dist;

    let desiredCamX = targetX + Math.sin(this.camYaw) * horizDist;
    let desiredCamY = targetY + vertDist;
    let desiredCamZ = targetZ + Math.cos(this.camYaw) * horizDist;

    // Camera collision against city buildings
    const hitT = intersectSegmentBuildings(
      targetX,
      targetY,
      targetZ,
      desiredCamX,
      desiredCamY,
      desiredCamZ,
      this.world.colliders
    );
    if (hitT < 1.0) {
      const safeT = Math.max(0.28, hitT - 0.08);
      desiredCamX = targetX + (desiredCamX - targetX) * safeT;
      desiredCamY = targetY + (desiredCamY - targetY) * safeT;
      desiredCamZ = targetZ + (desiredCamZ - targetZ) * safeT;
    }

    this.camPos.x = THREE.MathUtils.damp(this.camPos.x, desiredCamX, 12, dt);
    this.camPos.y = THREE.MathUtils.damp(this.camPos.y, desiredCamY, 12, dt);
    this.camPos.z = THREE.MathUtils.damp(this.camPos.z, desiredCamZ, 12, dt);

    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, targetX, 16, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, targetY, 16, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, targetZ, 16, dt);

    // Apply decaying camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.005) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-10 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.camPos.x + shakeX,
      Math.max(1.1, this.camPos.y + shakeY),
      this.camPos.z
    );
    this.camera.lookAt(this.camLook);
  }

  private drawMinimap(): void {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size * 0.5;
    const scale = 0.55; // pixels per meter -> shows ~240m diameter radar

    ctx.clearRect(0, 0, size, size);

    // Deep slate radar background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    const px = this.player.x;
    const pz = this.player.z;

    ctx.save();
    ctx.translate(half, half);

    if (this.worldId === 'mutungo') {
      ctx.fillStyle = '#3b281d';
      ctx.fillRect(-half, -half, size, size);

      // Vegetation green patches
      ctx.fillStyle = '#2c4c27';
      for (let i = 0; i < MUTUNGO_VEG_PATCHES.length; i++) {
        const vp = MUTUNGO_VEG_PATCHES[i];
        const vx = (vp.x - px) * scale;
        const vy = (vp.z - pz) * scale;
        const vr = vp.radius * scale;
        if (Math.abs(vx) - vr > half || Math.abs(vy) - vr > half) continue;
        ctx.beginPath();
        ctx.arc(vx, vy, vr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Winding Mutungo road polylines
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let r = 0; r < MUTUNGO_ROADS.length; r++) {
        const road = MUTUNGO_ROADS[r];
        ctx.strokeStyle = road.surface === 'tarmac_worn' ? '#64748b' : '#b86f46';
        ctx.lineWidth = Math.max(2.6, road.width * scale);
        ctx.beginPath();
        for (let p = 0; p < road.points.length; p++) {
          const rx = (road.points[p][0] - px) * scale;
          const ry = (road.points[p][1] - pz) * scale;
          if (p === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        }
        ctx.stroke();
      }

      // Compound walls outline
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i < MUTUNGO_COMPOUNDS.length; i++) {
        const comp = MUTUNGO_COMPOUNDS[i];
        const cx = (comp.x - px) * scale;
        const cy = (comp.z - pz) * scale;
        if (Math.abs(cx) > half + 20 || Math.abs(cy) > half + 20) continue;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-comp.yaw);
        ctx.strokeRect(-comp.w * 0.5 * scale, -comp.d * 0.5 * scale, comp.w * scale, comp.d * scale);
        ctx.restore();
      }

      // Closely-packed residential buildings (rotated footprints!)
      for (let i = 0; i < MUTUNGO_BUILDINGS.length; i++) {
        const b = MUTUNGO_BUILDINGS[i];
        const bx = (b.x - px) * scale;
        const by = (b.z - pz) * scale;
        if (Math.abs(bx) > half + 14 || Math.abs(by) > half + 14) continue;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-b.yaw);
        ctx.fillStyle =
          b.kind === 'unfinished'
            ? '#94a3b8'
            : b.roofTone === 'terracotta' || b.roofTone === 'rust'
            ? '#8c432b'
            : '#64748b';
        ctx.fillRect(-b.w * 0.5 * scale, -b.d * 0.5 * scale, b.w * scale, b.d * scale);
        ctx.restore();
      }

      // Landmarks (Zizas Bar, TJ Dream of Fitness, Dan's Place, Kudin Agric, Ssenyonjo, St Anthony)
      for (let i = 0; i < MUTUNGO_LANDMARKS.length; i++) {
        const lm = MUTUNGO_LANDMARKS[i];
        const lx = (lm.x - px) * scale;
        const ly = (lm.z - pz) * scale;
        if (Math.abs(lx) > half || Math.abs(ly) > half) continue;
        ctx.fillStyle = lm.color;
        ctx.fillRect(lx - 3.5, ly - 3.5, 7, 7);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 3.5, ly - 3.5, 7, 7);
      }
    } else {
      // Draw ocean south of Z = 168
      const oceanTop = (168 - pz) * scale;
      if (oceanTop < half) {
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(-half, oceanTop, size, half - oceanTop + 10);
      }

      // Draw 8x8 city blocks
      for (let bx = 0; bx < BLOCK_COORDS.length; bx++) {
        for (let bz = 0; bz < BLOCK_COORDS.length; bz++) {
          const sx = (BLOCK_COORDS[bx] - BLOCK_SIZE * 0.5 - px) * scale;
          const sy = (BLOCK_COORDS[bz] - BLOCK_SIZE * 0.5 - pz) * scale;
          const bw = BLOCK_SIZE * scale;
          if (sx + bw < -half || sx > half || sy + bw < -half || sy > half) continue;
          const isPark = (bx === 3 && bz === 3) || (bx === 4 && bz === 3);
          ctx.fillStyle = isPark ? '#166534' : '#334155';
          ctx.fillRect(sx, sy, bw, bw);
        }
      }

      // Walk-in building landmarks on radar
      for (let i = 0; i < this.world.walkInZones.length; i++) {
        const z = this.world.walkInZones[i];
        const zx = ((z.minX + z.maxX) * 0.5 - px) * scale;
        const zy = ((z.minZ + z.maxZ) * 0.5 - pz) * scale;
        if (Math.abs(zx) > half || Math.abs(zy) > half) continue;
        ctx.fillStyle = z.color;
        ctx.fillRect(zx - 4, zy - 4, 8, 8);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(zx - 4, zy - 4, 8, 8);
      }
    }

    // Repair bay marker on radar
    for (let i = 0; i < this.world.repairZones.length; i++) {
      const rz = this.world.repairZones[i];
      const rx = (rz.x - px) * scale;
      const ry = (rz.z - pz) * scale;
      if (Math.abs(rx) > half || Math.abs(ry) > half) continue;
      ctx.fillStyle = '#10b981';
      ctx.fillRect(rx - 4.5, ry - 4.5, 9, 9);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx - 4.5, ry - 4.5, 9, 9);
    }

    // Nearby vehicles & police
    const entities: MinimapEntity[] = this.minimapData.entities;
    entities.length = 0;
    for (let i = 0; i < this.vehicleMgr.vehicles.length; i++) {
      const v = this.vehicleMgr.vehicles[i];
      if (v.occupiedByPlayer) continue;
      const vx = (v.x - px) * scale;
      const vy = (v.z - pz) * scale;
      if (Math.abs(vx) > half || Math.abs(vy) > half) continue;
      ctx.fillStyle =
        v.role === 'police'
          ? '#3b82f6'
          : v.role === 'missionTarget'
          ? '#ef4444'
          : '#94a3b8';
      ctx.fillRect(vx - 2, vy - 2, 4, 4);
    }

    // Mission Waypoint Marker (clamped to radar edge if far away)
    if (this.missionMgr.markerX !== null && this.missionMgr.markerZ !== null) {
      let mx = (this.missionMgr.markerX - px) * scale;
      let my = (this.missionMgr.markerZ - pz) * scale;
      const dist = Math.hypot(mx, my);
      const edgeR = half - 8;
      if (dist > edgeR) {
        mx = (mx / dist) * edgeR;
        my = (my / dist) * edgeR;
      }
      ctx.beginPath();
      ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = this.missionMgr.markerColor;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // Player chevron in center
    ctx.save();
    ctx.rotate(-this.player.yaw + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fillStyle = '#fb923c';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private emitHud(): void {
    const activeVehicle =
      this.player.inVehicleIndex >= 0
        ? this.vehicleMgr.vehicles[this.player.inVehicleIndex] ?? null
        : null;
    const nearIdx =
      activeVehicle === null
        ? this.vehicleMgr.findNearestEnterable(this.player.x, this.player.z)
        : -1;
    const nearVeh = nearIdx >= 0 ? this.vehicleMgr.vehicles[nearIdx] : null;

    const insideZone = activeVehicle === null ? this.getCurrentWalkInZone() : null;

    let vehicleWarning: string | null = null;
    if (activeVehicle) {
      const ds = activeVehicle.damage;
      if (ds.isUpsideDown) vehicleWarning = 'FLIPPED — PRESS F TO EXIT';
      else if (ds.stalled) vehicleWarning = 'ENGINE STALLED';
      else if (ds.engineDamage > 0.68) vehicleWarning = 'CRITICAL ENGINE';
      else if (ds.wheels.some((w) => w.flat || w.detached)) vehicleWarning = 'TIRE DAMAGED';
    }

    this.onHudUpdate({
      phase: this.phase,
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      cash: this.player.cash,
      wantedLevel: this.aiMgr.wantedLevel,
      wantedEvading: this.lastWantedEvade.evading,
      wantedEvadeProgress: this.lastWantedEvade.evadeProgress,
      inVehicle: activeVehicle !== null,
      vehicleType: activeVehicle ? activeVehicle.type : null,
      vehicleName: activeVehicle ? VEHICLE_SPECS[activeVehicle.type].label : '',
      speedKmh: activeVehicle ? Math.round(Math.abs(activeVehicle.speed) * 3.6) : 0,
      vehicleCondition: activeVehicle
        ? getConditionStage(activeVehicle.health, activeVehicle.maxHealth, activeVehicle.damage)
        : null,
      vehicleHealthPct: activeVehicle
        ? Math.max(0, Math.round((activeVehicle.health / activeVehicle.maxHealth) * 100))
        : 100,
      vehicleWarning,
      nearVehicle: nearVeh !== null,
      nearVehicleName: nearVeh ? VEHICLE_SPECS[nearVeh.type].label : '',
      interiorName: insideZone ? insideZone.name : null,
      timeOfDayLabel: this.lastDayInfo.timeLabel,
      isNight: this.lastDayInfo.isNight,
      mission: this.lastMissionSummary,
      missionsCompleted: this.missionMgr.missionsCompleted,
      peakWanted: this.aiMgr.peakWanted,
      gameOverReason: this.gameOverReason,
      toastText: this.toastText,
      muted: this.audio.isMuted(),
      hasCockpitCam: !!activeVehicle?.rig.firstPersonAnchor,
      cockpitCamActive: this.cockpitCamActive && !!activeVehicle?.rig.firstPersonAnchor,
      worldId: this.worldId,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    for (const id of this.orientationTimers) {
      window.clearTimeout(id);
    }
    this.orientationTimers.length = 0;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    screen.orientation?.removeEventListener?.('change', this.handleOrientationChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.input.detach();
    this.audio.dispose();
    this.particles.dispose(this.scene);
    this.debrisPool.dispose();
    this.vehicleFx.dispose();
    this.player.dispose(this.scene);
    this.vehicleMgr.clearAll();
    this.aiMgr.clearPedestrians();
    this.world.dispose();
    this.textures.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
