import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEHICLE_SPECS } from './constants';
import { VehicleType } from './types';

// ============================================================================
// OPTIONAL EXTERNAL GLB / GLTF VEHICLE ASSET LOADER (PROCEDURAL FALLBACK)
// ============================================================================

export interface LoadedVehicleTemplate {
  scene: THREE.Group;
  bounds: THREE.Box3;
}

/**
 * Supports registering properly licensed GLB/GLTF vehicle models at runtime
 * without bundling unhosted or invented asset paths. Procedural vehicle rigs
 * act as the immediate zero-404 fallback whenever no external asset is registered.
 */
export class VehicleAssetRegistry {
  private loader = new GLTFLoader();
  private registeredUrls = new Map<VehicleType, string>();
  private cache = new Map<VehicleType, LoadedVehicleTemplate>();
  private inFlight = new Map<VehicleType, Promise<LoadedVehicleTemplate | null>>();
  private failedTypes = new Set<VehicleType>();

  public registerAssetUrl(type: VehicleType, url: string): void {
    this.registeredUrls.set(type, url);
    this.failedTypes.delete(type);
    this.cache.delete(type);
  }

  public getAssetUrl(type: VehicleType): string | null {
    return this.registeredUrls.get(type) ?? null;
  }

  public getCachedTemplate(type: VehicleType): LoadedVehicleTemplate | null {
    return this.cache.get(type) ?? null;
  }

  public async preloadAsset(type: VehicleType): Promise<LoadedVehicleTemplate | null> {
    const url = this.registeredUrls.get(type);
    if (!url || this.failedTypes.has(type)) return null;

    const existing = this.cache.get(type);
    if (existing) return existing;

    const pending = this.inFlight.get(type);
    if (pending) return pending;

    const promise = new Promise<LoadedVehicleTemplate | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          const rawBox = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          rawBox.getSize(size);
          rawBox.getCenter(center);

          const spec = VEHICLE_SPECS[type];
          const sx = size.x > 0.01 ? spec.width / size.x : 1;
          const sz = size.z > 0.01 ? spec.length / size.z : 1;
          const uniformScale = Math.min(sx, sz);

          root.scale.setScalar(uniformScale);
          root.position.set(
            -center.x * uniformScale,
            -rawBox.min.y * uniformScale,
            -center.z * uniformScale
          );

          const wrapper = new THREE.Group();
          wrapper.add(root);
          const normalizedBox = new THREE.Box3().setFromObject(wrapper);
          const tpl: LoadedVehicleTemplate = { scene: wrapper, bounds: normalizedBox };
          this.cache.set(type, tpl);
          this.inFlight.delete(type);
          resolve(tpl);
        },
        undefined,
        () => {
          this.failedTypes.add(type);
          this.inFlight.delete(type);
          resolve(null);
        }
      );
    });

    this.inFlight.set(type, promise);
    return promise;
  }

  public cloneTemplateScene(type: VehicleType): THREE.Group | null {
    const tpl = this.cache.get(type);
    return tpl ? tpl.scene.clone(true) : null;
  }

  public dispose(): void {
    this.cache.clear();
    this.inFlight.clear();
    this.failedTypes.clear();
    this.registeredUrls.clear();
  }
}

export const vehicleAssetRegistry = new VehicleAssetRegistry();
