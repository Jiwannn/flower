import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createBotanicalTextures,
  createKeepsakeTagTexture,
  createWarmStudioEnvironment,
} from './textures';
import { buildRealisticRose, ROSE_PALETTES } from './flowers/RoseBuilder';
import { buildPeonyFlower, PEONY_PALETTES } from './flowers/PeonyBuilder';
import { buildLilyFlower, LILY_PALETTES } from './flowers/LilyTulipBuilder';
import {
  buildBabysBreathSpray,
  buildEucalyptusStem,
  buildLavenderStem,
} from './flowers/FillerBuilder';
import type { AnimatedFlower } from './flowers/types';

export type LightingMood = 'golden' | 'moonlight' | 'morning';
export type LensPreset = '50mm' | '85mm';

export interface BouquetTagInfo {
  recipientName: string;
  tagSubtitle: string;
  dateLabel: string;
}

interface MoodConfig {
  bg: string;
  fog: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  fillColor: string;
  fillIntensity: number;
}

const MOOD_PRESETS: Record<LightingMood, MoodConfig> = {
  golden: {
    bg: '#23131b',
    fog: '#23131b',
    hemiSky: '#ffe3c4',
    hemiGround: '#361b27',
    hemiIntensity: 0.9,
    keyColor: '#ffdfb8',
    keyIntensity: 3.0,
    rimColor: '#ff96ad',
    rimIntensity: 2.1,
    fillColor: '#f7c1cc',
    fillIntensity: 1.2,
  },
  moonlight: {
    bg: '#121122',
    fog: '#121122',
    hemiSky: '#c4d4ff',
    hemiGround: '#1e192e',
    hemiIntensity: 0.72,
    keyColor: '#dde7ff',
    keyIntensity: 2.5,
    rimColor: '#e08ab2',
    rimIntensity: 2.2,
    fillColor: '#8d96cf',
    fillIntensity: 1.05,
  },
  morning: {
    bg: '#24202c',
    fog: '#24202c',
    hemiSky: '#f0f5ff',
    hemiGround: '#3b2e38',
    hemiIntensity: 1.05,
    keyColor: '#fff8f0',
    keyIntensity: 2.7,
    rimColor: '#ffc8d6',
    rimIntensity: 1.75,
    fillColor: '#d4e6ff',
    fillIntensity: 1.25,
  },
};

interface FloatingBlossom {
  group: THREE.Group;
  speedY: number;
  swayFreq: number;
  swayAmp: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  phase: number;
  temporary?: boolean;
}

export class BouquetScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly textures = createBotanicalTextures();
  private readonly envMap: THREE.Texture;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.SpotLight;
  private readonly fillLight: THREE.PointLight;

  private readonly flowers: AnimatedFlower[] = [];
  private readonly heroFlowers: AnimatedFlower[] = [];
  private readonly floatingBlossoms: FloatingBlossom[] = [];
  private readonly extraDisposables: Array<{ dispose: () => void }> = [];
  private sparklePoints: THREE.Points | null = null;
  private bokehPoints: THREE.Points | null = null;
  private starPoints: THREE.Points | null = null;
  private tagGroup: THREE.Group | null = null;

  private miniPetalGeo: THREE.BufferGeometry | null = null;
  private miniCenterGeo: THREE.BufferGeometry | null = null;
  private miniCenterMat: THREE.Material | null = null;
  private blossomPetalMats: THREE.Material[] = [];

  private rafId: number | null = null;
  private readonly clock = new THREE.Clock();
  private elapsedTime = 0;
  private bloomStartTime = -1;
  private bloomDuration = 3.8;
  private currentBloom = 0.08;
  private activeFlowerPulse: { flower: AnimatedFlower; until: number } | null = null;
  private targetFocalLength = 50;
  private targetMood: MoodConfig = MOOD_PRESETS.golden;

  private introAnim: {
    active: boolean;
    startTime: number;
    duration: number;
  } = {
    active: false,
    startTime: 0,
    duration: 4.2,
  };

  private readonly tmpColorA = new THREE.Color();

  private tourIndex = -1;
  private cameraGlide: {
    active: boolean;
    targetCamPos: THREE.Vector3;
    targetLookAt: THREE.Vector3;
  } = {
    active: false,
    targetCamPos: new THREE.Vector3(),
    targetLookAt: new THREE.Vector3(),
  };

  private pointerDownPos = { x: 0, y: 0 };
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private afterRenderCallback: ((canvas: HTMLCanvasElement) => void) | null = null;

  private readonly isMobileDevice: boolean;

  constructor(
    private readonly container: HTMLElement,
    private readonly noteCount: number,
    private readonly tagInfo: BouquetTagInfo,
    private readonly onFlowerSelected: (species: string, noteIndex: number) => void
  ) {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.isMobileDevice =
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches) ||
      width <= 768;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, this.isMobileDevice ? 1.15 : 1.5)
    );
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = !this.isMobileDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(MOOD_PRESETS.golden.bg);
    this.scene.fog = new THREE.FogExp2(MOOD_PRESETS.golden.fog, 0.048);

    this.envMap = createWarmStudioEnvironment(this.renderer);
    this.scene.environment = this.envMap;

    const aspect = width / Math.max(1, height);
    const isPortraitMobile = aspect < 0.85;
    this.targetFocalLength = 50;

    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 60);
    this.camera.filmGauge = 35;
    this.camera.setFocalLength(this.targetFocalLength);
    this.camera.position.set(0.25, isPortraitMobile ? 2.45 : 2.38, isPortraitMobile ? 6.4 : 5.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.22, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.85;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.36;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 9.8;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.52;

    this.hemiLight = new THREE.HemisphereLight(
      MOOD_PRESETS.golden.hemiSky,
      MOOD_PRESETS.golden.hemiGround,
      MOOD_PRESETS.golden.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      MOOD_PRESETS.golden.keyColor,
      MOOD_PRESETS.golden.keyIntensity
    );
    this.keyLight.position.set(2.8, 4.6, 2.9);
    this.keyLight.castShadow = !this.isMobileDevice;
    const shadowSize = 1024;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -2.2;
    this.keyLight.shadow.camera.right = 2.2;
    this.keyLight.shadow.camera.top = 2.8;
    this.keyLight.shadow.camera.bottom = -1.6;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.SpotLight(
      MOOD_PRESETS.golden.rimColor,
      MOOD_PRESETS.golden.rimIntensity,
      12,
      Math.PI / 4,
      0.6
    );
    this.rimLight.position.set(-2.5, 3.8, -2.6);
    this.rimLight.target.position.set(0, 1.4, 0);
    this.scene.add(this.rimLight, this.rimLight.target);

    this.fillLight = new THREE.PointLight(
      MOOD_PRESETS.golden.fillColor,
      this.isMobileDevice ? 0 : MOOD_PRESETS.golden.fillIntensity,
      9
    );
    this.fillLight.position.set(-2.2, 1.8, 2.4);
    if (!this.isMobileDevice) {
      this.scene.add(this.fillLight);
    }

    this.buildTableAndVase();
    this.buildBouquet();
    this.buildAtmosphereAndBokehLens();

    this.applyBloomToAll(this.currentBloom);

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    requestAnimationFrame(() => this.handleResize());
    this.startLoop();
  }

  public setAfterRenderCallback(cb: ((canvas: HTMLCanvasElement) => void) | null): void {
    this.afterRenderCallback = cb;
  }

  public setMood(mood: LightingMood): void {
    this.targetMood = MOOD_PRESETS[mood];
  }

  public setLensPreset(preset: LensPreset): void {
    this.targetFocalLength = preset === '85mm' ? 80 : 50;
  }

  public triggerBloom(): void {
    this.currentBloom = 0.06;
    this.applyBloomToAll(this.currentBloom);
    this.bloomStartTime = this.elapsedTime;

    // Start directly overhead looking down into the flowers, then sweep down to a higher, wider 50mm side view
    this.cameraGlide.active = false;
    this.introAnim.active = true;
    this.introAnim.startTime = this.elapsedTime;
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this.updateIntroCamera(0);
  }

  private updateIntroCamera(progress: number): void {
    const isPortraitMobile = this.camera.aspect < 0.85;
    const e = THREE.MathUtils.smootherstep(THREE.MathUtils.clamp(progress, 0, 1), 0, 1);

    const startAzimuth = 0.08;
    const endAzimuth = 1.12; // ~64 deg side profile view
    const startRadius = 0.25;
    const endRadius = isPortraitMobile ? 6.4 : 5.4;
    const startHeight = isPortraitMobile ? 6.8 : 6.1;
    const endHeight = isPortraitMobile ? 2.45 : 2.38;

    const az = THREE.MathUtils.lerp(startAzimuth, endAzimuth, e);
    const r = THREE.MathUtils.lerp(startRadius, endRadius, Math.pow(e, 0.82));
    const y = THREE.MathUtils.lerp(startHeight, endHeight, e);
    const lookY = THREE.MathUtils.lerp(1.65, 1.22, e);

    this.camera.position.set(Math.sin(az) * r, y, Math.cos(az) * r);
    this.controls.target.set(0, lookY, 0);
    this.camera.lookAt(0, lookY, 0);
  }

  public focusNextFlower(): void {
    if (this.heroFlowers.length === 0) return;
    this.tourIndex = (this.tourIndex + 1) % this.heroFlowers.length;
    const flower = this.heroFlowers[this.tourIndex];

    const worldPos = new THREE.Vector3();
    flower.head.getWorldPosition(worldPos);

    const radialDir = new THREE.Vector3(worldPos.x, 0, worldPos.z);
    if (radialDir.lengthSq() < 0.01) {
      radialDir.set(0.25, 0, 1);
    }
    radialDir.normalize();

    this.cameraGlide.targetLookAt.copy(worldPos);
    this.cameraGlide.targetCamPos
      .copy(worldPos)
      .addScaledVector(radialDir, 1.48)
      .add(new THREE.Vector3(0, 0.65, 0));
    this.cameraGlide.active = true;

    this.activeFlowerPulse = {
      flower,
      until: this.elapsedTime + 0.9,
    };
    this.onFlowerSelected(flower.species, flower.noteIndex);
  }

  public triggerFlowerShower(): void {
    for (let i = 0; i < 18; i++) {
      const blossom = this.createMiniBlossomGroup(i);
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
      const rad = 0.4 + Math.random() * 1.25;
      blossom.position.set(Math.cos(ang) * rad, 2.45 + Math.random() * 1.2, Math.sin(ang) * rad);
      blossom.scale.setScalar(0.85 + Math.random() * 0.55);
      this.scene.add(blossom);

      this.floatingBlossoms.push({
        group: blossom,
        speedY: 0.18 + Math.random() * 0.12,
        swayFreq: 1.2 + Math.random() * 0.9,
        swayAmp: 0.22 + Math.random() * 0.18,
        rotSpeedX: (Math.random() - 0.5) * 1.2,
        rotSpeedY: (Math.random() - 0.5) * 1.6,
        rotSpeedZ: (Math.random() - 0.5) * 1.2,
        phase: Math.random() * Math.PI * 2,
        temporary: true,
      });
    }
  }

  private createMiniBlossomGroup(colorSeed: number): THREE.Group {
    const group = new THREE.Group();
    if (!this.miniPetalGeo || !this.miniCenterGeo || !this.miniCenterMat || this.blossomPetalMats.length === 0) {
      return group;
    }

    const petalMat = this.blossomPetalMats[colorSeed % this.blossomPetalMats.length];
    const center = new THREE.Mesh(this.miniCenterGeo, this.miniCenterMat);
    group.add(center);

    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2;
      const anchor = new THREE.Group();
      anchor.rotation.y = ang;
      const petal = new THREE.Mesh(this.miniPetalGeo, petalMat);
      petal.rotation.x = 1.05;
      petal.position.z = 0.006;
      anchor.add(petal);
      group.add(anchor);
    }

    return group;
  }

  private buildTableAndVase(): void {
    const tableGeo = new THREE.CylinderGeometry(3.2, 3.3, 0.16, 48);
    const tableMat = new THREE.MeshStandardMaterial({
      color: '#25161e',
      roughness: 0.72,
      metalness: 0.08,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.08;
    table.receiveShadow = true;
    this.scene.add(table);
    this.extraDisposables.push(tableGeo, tableMat);

    const ringGeo = new THREE.RingGeometry(0.62, 0.645, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#cfa17a',
      roughness: 0.3,
      metalness: 0.8,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.002;
    this.scene.add(ring);
    this.extraDisposables.push(ringGeo, ringMat);

    // Double-walled blown crystal vase profile (outer wall -> rounded lip -> inner wall -> thick crystal base)
    const vaseOutline = new THREE.SplineCurve([
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.31, 0.0),
      new THREE.Vector2(0.36, 0.12),
      new THREE.Vector2(0.415, 0.4),
      new THREE.Vector2(0.345, 0.72),
      new THREE.Vector2(0.248, 0.94),
      new THREE.Vector2(0.295, 1.055),
      new THREE.Vector2(0.278, 1.068),
      new THREE.Vector2(0.26, 1.052),
      new THREE.Vector2(0.222, 0.94),
      new THREE.Vector2(0.315, 0.72),
      new THREE.Vector2(0.382, 0.4),
      new THREE.Vector2(0.325, 0.15),
      new THREE.Vector2(0.265, 0.085),
      new THREE.Vector2(0.0, 0.085),
    ]);
    const vaseGeo = new THREE.LatheGeometry(
      vaseOutline.getPoints(this.isMobileDevice ? 40 : 72),
      this.isMobileDevice ? 36 : 64
    );
    // Single-pass double-shell crystal glass (back refraction tint + crisp front specular) for silky 60/120fps
    const vaseInnerMat = new THREE.MeshPhysicalMaterial({
      color: '#d9eceb',
      roughness: 0.06,
      metalness: 0.0,
      reflectivity: 0.9,
      envMapIntensity: 1.4,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.BackSide,
    });
    const vaseOuterMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fcfb',
      roughness: 0.02,
      metalness: 0.04,
      ior: 1.52,
      reflectivity: 1.0,
      specularIntensity: 1.0,
      specularColor: new THREE.Color('#ffffff'),
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      envMapIntensity: 2.35,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const vaseInner = new THREE.Mesh(vaseGeo, vaseInnerMat);
    vaseInner.renderOrder = 2;
    const vaseOuter = new THREE.Mesh(vaseGeo, vaseOuterMat);
    vaseOuter.renderOrder = 4;
    this.scene.add(vaseInner, vaseOuter);

    // Solid crystal base puck catching rim highlights
    const baseCrystalGeo = new THREE.CylinderGeometry(0.295, 0.305, 0.075, 48);
    const baseCrystalMat = new THREE.MeshPhysicalMaterial({
      color: '#e6f2f0',
      roughness: 0.04,
      clearcoat: 1.0,
      envMapIntensity: 2.2,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const baseCrystal = new THREE.Mesh(baseCrystalGeo, baseCrystalMat);
    baseCrystal.position.y = 0.042;
    baseCrystal.renderOrder = 3;
    this.scene.add(baseCrystal);

    this.extraDisposables.push(vaseGeo, vaseInnerMat, vaseOuterMat, baseCrystalGeo, baseCrystalMat);

    // Subtle light caustic glow pool on table beneath crystal base
    const causticGeo = new THREE.RingGeometry(0.18, 0.56, 48);
    causticGeo.rotateX(-Math.PI / 2);
    const causticMat = new THREE.MeshBasicMaterial({
      map: this.textures.glowSprite,
      color: '#ffdfbf',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const caustic = new THREE.Mesh(causticGeo, causticMat);
    caustic.position.y = 0.003;
    this.scene.add(caustic);
    this.extraDisposables.push(causticGeo, causticMat);

    // Clear water inside the inner chamber + subtle surface meniscus ring
    const waterOutline = new THREE.SplineCurve([
      new THREE.Vector2(0.0, 0.09),
      new THREE.Vector2(0.26, 0.09),
      new THREE.Vector2(0.32, 0.16),
      new THREE.Vector2(0.376, 0.4),
      new THREE.Vector2(0.322, 0.66),
      new THREE.Vector2(0.0, 0.652),
    ]);
    const waterGeo = new THREE.LatheGeometry(waterOutline.getPoints(32), 48);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#dff2f5',
      roughness: 0.02,
      metalness: 0.0,
      reflectivity: 0.92,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.renderOrder = 1;
    this.scene.add(water);

    const meniscusGeo = new THREE.TorusGeometry(0.322, 0.0065, 10, 48);
    meniscusGeo.rotateX(Math.PI / 2);
    const meniscusMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.04,
      clearcoat: 1.0,
      envMapIntensity: 2.0,
      transparent: true,
      opacity: 0.55,
    });
    const meniscus = new THREE.Mesh(meniscusGeo, meniscusMat);
    meniscus.position.y = 0.66;
    meniscus.renderOrder = 2;
    this.scene.add(meniscus);
    this.extraDisposables.push(waterGeo, waterMat, meniscusGeo, meniscusMat);

    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: '#b83254',
      roughness: 0.38,
      sheen: 1.0,
      sheenColor: new THREE.Color('#ffacc0'),
    });
    const bandGeo = new THREE.TorusGeometry(0.252, 0.024, 12, 40);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, ribbonMat);
    band.position.y = 0.92;
    this.scene.add(band);
    this.extraDisposables.push(ribbonMat, bandGeo);

    const loopGeo = new THREE.TorusGeometry(0.055, 0.014, 8, 20, Math.PI * 1.65);
    for (const dir of [-1, 1]) {
      const loop = new THREE.Mesh(loopGeo, ribbonMat);
      loop.position.set(dir * 0.055, 0.92, 0.265);
      loop.rotation.set(0.25, dir * 0.4, dir * 0.3);
      this.scene.add(loop);
    }
    this.extraDisposables.push(loopGeo);

    const tagTex = createKeepsakeTagTexture(
      this.tagInfo.recipientName,
      this.tagInfo.tagSubtitle,
      this.tagInfo.dateLabel
    );
    const tagGeo = new THREE.BoxGeometry(0.24, 0.15, 0.008);
    const tagFrontMat = new THREE.MeshStandardMaterial({
      map: tagTex,
      roughness: 0.6,
    });
    const tagEdgeMat = new THREE.MeshStandardMaterial({
      color: '#d8b78e',
      roughness: 0.4,
      metalness: 0.4,
    });
    const tagCard = new THREE.Mesh(tagGeo, [
      tagEdgeMat,
      tagEdgeMat,
      tagEdgeMat,
      tagEdgeMat,
      tagFrontMat,
      tagFrontMat,
    ]);
    tagCard.position.set(0, -0.09, 0);

    const cordGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.08, 6);
    const cord = new THREE.Mesh(cordGeo, tagEdgeMat);
    cord.position.set(0, -0.02, 0);

    this.tagGroup = new THREE.Group();
    this.tagGroup.position.set(0.05, 0.89, 0.285);
    this.tagGroup.rotation.set(-0.18, 0.16, 0.1);
    this.tagGroup.add(cord, tagCard);
    this.scene.add(this.tagGroup);

    this.extraDisposables.push(tagTex, tagGeo, tagFrontMat, tagEdgeMat, cordGeo);
  }

  /**
   * Generates smooth Catmull-Rom stem control points guaranteed to pass inside
   * the vase's narrow neck (y=0.94, inner r=0.222) and rim (y=1.06, inner r=0.26)
   * before gracefully arcing outward to each bloom.
   */
  private createBouquetStemPoints(
    angle: number,
    radialNorm: number,
    headRadius: number,
    headHeight: number
  ): THREE.Vector3[] {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Florist spiral: base sits opposite the flower's lean inside the water chamber
    const baseR = 0.03 + radialNorm * 0.14;
    const midR = 0.02 + radialNorm * 0.06;
    const neckR = 0.02 + radialNorm * 0.115; // well inside vase inner neck (0.222)
    const rimR = Math.min(0.185, neckR + headRadius * 0.08); // clears rim (0.26)

    const flareY = Math.min(headHeight - 0.12, 1.24 + (headHeight - 1.24) * 0.35);
    const flareR = THREE.MathUtils.lerp(rimR, headRadius, 0.56);

    return [
      new THREE.Vector3(-cos * baseR, 0.14, -sin * baseR),
      new THREE.Vector3(-cos * midR, 0.56, -sin * midR),
      new THREE.Vector3(cos * neckR, 0.94, sin * neckR),
      new THREE.Vector3(cos * rimR, 1.11, sin * rimR),
      new THREE.Vector3(cos * flareR, flareY, sin * flareR),
      new THREE.Vector3(cos * headRadius, headHeight, sin * headRadius),
    ];
  }

  private buildBouquet(): void {
    const goldenAngle = 2.3999632;

    type BloomKind =
      | { kind: 'rose'; key: keyof typeof ROSE_PALETTES }
      | { kind: 'peony'; key: keyof typeof PEONY_PALETTES }
      | { kind: 'lily'; key: keyof typeof LILY_PALETTES };

    const heroSpecs: BloomKind[] = [
      { kind: 'rose', key: 'eternalHeart' },
      { kind: 'peony', key: 'coralCharm' },
      { kind: 'rose', key: 'blush' },
      { kind: 'lily', key: 'stargazer' },
      { kind: 'rose', key: 'ivory' },
      { kind: 'peony', key: 'peach' },
      { kind: 'rose', key: 'coral' },
      { kind: 'rose', key: 'crimson' },
      { kind: 'lily', key: 'tigerLily' },
      { kind: 'peony', key: 'berry' },
      { kind: 'rose', key: 'blush' },
      { kind: 'rose', key: 'ivory' },
      { kind: 'peony', key: 'blushPink' },
      { kind: 'rose', key: 'crimson' },
      { kind: 'lily', key: 'casablanca' },
      { kind: 'rose', key: 'coral' },
      { kind: 'peony', key: 'coralCharm' },
      { kind: 'rose', key: 'blush' },
      { kind: 'rose', key: 'crimson' },
      { kind: 'lily', key: 'stargazer' },
      { kind: 'peony', key: 'blushPink' },
      { kind: 'rose', key: 'ivory' },
      { kind: 'rose', key: 'coral' },
      { kind: 'peony', key: 'berry' },
      { kind: 'lily', key: 'tigerLily' },
      { kind: 'rose', key: 'crimson' },
    ];

    const lowDetail = this.isMobileDevice;

    // Render all 26 hero blooms on both mobile and PC (InstancedMesh batches keep draw calls low)
    heroSpecs.forEach((spec, idx) => {
      const t = idx / (heroSpecs.length - 1);
      const radialNorm = Math.sqrt(t);
      const angle = idx * goldenAngle;

      const headRadius = idx === 0 ? 0.0 : 0.08 + radialNorm * 0.7;
      const headHeight =
        idx === 0
          ? 1.96
          : 1.84 - Math.pow(radialNorm, 1.45) * 0.48 + (idx % 3) * 0.04;

      const stemPoints = this.createBouquetStemPoints(angle, radialNorm, headRadius, headHeight);

      const scale = idx === 0 ? 1.14 : 0.92 + ((idx * 17) % 5) * 0.045;
      const noteIndex = idx % Math.max(1, this.noteCount);

      let flower: AnimatedFlower;
      if (spec.kind === 'rose') {
        flower = buildRealisticRose(
          ROSE_PALETTES[spec.key],
          this.textures,
          stemPoints,
          scale,
          noteIndex,
          idx + 1,
          lowDetail
        );
      } else if (spec.kind === 'peony') {
        flower = buildPeonyFlower(
          PEONY_PALETTES[spec.key],
          this.textures,
          stemPoints,
          scale * 0.96,
          noteIndex,
          idx + 1,
          lowDetail
        );
      } else {
        flower = buildLilyFlower(
          LILY_PALETTES[spec.key],
          this.textures,
          stemPoints,
          scale * 0.9,
          noteIndex,
          idx + 1,
          lowDetail
        );
      }

      this.flowers.push(flower);
      this.heroFlowers.push(flower);
      this.scene.add(flower.root);
    });

    // Render all 18 filler stems (eucalyptus, baby's breath, lavender) on both mobile and PC
    for (let f = 0; f < 18; f++) {
      const ang = f * goldenAngle + 0.6;
      const kind = f % 3;
      const radius = kind === 0 ? 0.68 + (f % 3) * 0.08 : kind === 1 ? 0.46 + (f % 3) * 0.1 : 0.56 + (f % 2) * 0.12;
      const height = kind === 0 ? 1.48 + (f % 3) * 0.09 : kind === 1 ? 1.7 + (f % 2) * 0.1 : 1.74 + (f % 2) * 0.1;

      const stemPoints = this.createBouquetStemPoints(ang, 0.85, radius, height);

      const filler =
        kind === 0
          ? buildEucalyptusStem(stemPoints, 1.05, f + 30, lowDetail)
          : kind === 1
          ? buildBabysBreathSpray(stemPoints, 1.1, f + 50, lowDetail)
          : buildLavenderStem(stemPoints, 1.08, f + 80, lowDetail);

      this.flowers.push(filler);
      this.scene.add(filler.root);
    }
  }

  private buildAtmosphereAndBokehLens(): void {
    const starCount = this.isMobileDevice ? 80 : 220;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 14 + Math.random() * 6;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = 2.0 + r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.11,
      map: this.textures.glowSprite,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#ffe9d6',
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starPoints);
    this.extraDisposables.push(starGeo, starMat);

    const bokehCount = this.isMobileDevice ? 18 : 48;
    const bokehPos = new Float32Array(bokehCount * 3);
    for (let i = 0; i < bokehCount; i++) {
      const ang = (i / bokehCount) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 5.2 + Math.random() * 4.5;
      bokehPos[i * 3] = Math.cos(ang) * dist;
      bokehPos[i * 3 + 1] = 0.5 + Math.random() * 3.8;
      bokehPos[i * 3 + 2] = Math.sin(ang) * dist;
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
    const bokehMat = new THREE.PointsMaterial({
      size: 0.72,
      map: this.textures.glowSprite,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#ffd1b8',
    });
    this.bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    this.scene.add(this.bokehPoints);
    this.extraDisposables.push(bokehGeo, bokehMat);

    const count = this.isMobileDevice ? 32 : 80;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.7 + Math.random() * 2.1;
      positions[i * 3] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = 0.25 + Math.random() * 2.5;
      positions[i * 3 + 2] = Math.sin(ang) * rad;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.085,
      map: this.textures.glowSprite,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#ffdfbe',
    });

    this.sparklePoints = new THREE.Points(geo, mat);
    this.scene.add(this.sparklePoints);
    this.extraDisposables.push(geo, mat);

    const miniPetal = new THREE.PlaneGeometry(0.038, 0.055, 4, 5);
    miniPetal.translate(0, 0.0275, 0);
    const pPos = miniPetal.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const rawX = pPos.getX(i);
      const rawY = pPos.getY(i);
      const v = rawY / 0.055;
      const widthEnv = Math.sin(Math.pow(v, 0.55) * Math.PI);
      pPos.setX(i, rawX * Math.max(0.2, widthEnv));
      pPos.setZ(i, Math.sin(v * Math.PI) * 0.008);
    }
    miniPetal.computeVertexNormals();
    this.miniPetalGeo = miniPetal;

    this.miniCenterGeo = new THREE.SphereGeometry(0.0095, 6, 5);
    this.miniCenterMat = new THREE.MeshStandardMaterial({
      color: '#f2c15a',
      emissive: '#4d3006',
      emissiveIntensity: 0.35,
      roughness: 0.45,
    });

    const blossomColors = ['#e66482', '#f7b2c4', '#fff0e6', '#eb8878'];
    this.blossomPetalMats = blossomColors.map(
      (c) =>
        new THREE.MeshPhysicalMaterial({
          color: c,
          roughness: 0.44,
          sheen: 0.85,
          sheenColor: new THREE.Color('#ffffff'),
          side: THREE.DoubleSide,
        })
    );
    this.extraDisposables.push(
      miniPetal,
      this.miniCenterGeo,
      this.miniCenterMat,
      ...this.blossomPetalMats
    );

    const blossomCount = this.isMobileDevice ? 6 : 12;
    for (let i = 0; i < blossomCount; i++) {
      const group = this.createMiniBlossomGroup(i);
      const ang = (i / blossomCount) * Math.PI * 2;
      const rad = 0.65 + Math.random() * 1.15;
      group.position.set(Math.cos(ang) * rad, 0.65 + Math.random() * 1.9, Math.sin(ang) * rad);
      this.scene.add(group);
      this.floatingBlossoms.push({
        group,
        speedY: 0.06 + Math.random() * 0.05,
        swayFreq: 0.8 + Math.random() * 0.6,
        swayAmp: 0.14 + Math.random() * 0.1,
        rotSpeedX: (Math.random() - 0.5) * 0.5,
        rotSpeedY: (Math.random() - 0.5) * 0.8,
        rotSpeedZ: (Math.random() - 0.5) * 0.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private applyBloomToAll(progress: number): void {
    for (let i = 0; i < this.flowers.length; i++) {
      const stagger = (i % 7) * 0.055;
      const localProgress = THREE.MathUtils.clamp((progress - stagger) / (1 - stagger * 0.6), 0, 1);
      this.flowers[i].setBloom(localProgress);
    }
  }

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      // Clamped delta time keeps motion silky at 60Hz, 120Hz, and on battery-saver devices
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsedTime += dt;
      const elapsed = this.elapsedTime;

      const lensAlpha = 1 - Math.exp(-5.5 * dt);
      const currentFl = this.camera.getFocalLength();
      if (Math.abs(currentFl - this.targetFocalLength) > 0.04) {
        this.camera.setFocalLength(THREE.MathUtils.lerp(currentFl, this.targetFocalLength, lensAlpha));
      }

      // Smoothly transition atmosphere lighting & background
      const moodAlpha = 1 - Math.exp(-3.5 * dt);
      const m = this.targetMood;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerp(this.tmpColorA.set(m.bg), moodAlpha);
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.lerp(this.tmpColorA.set(m.fog), moodAlpha);
      }
      this.hemiLight.color.lerp(this.tmpColorA.set(m.hemiSky), moodAlpha);
      this.hemiLight.groundColor.lerp(this.tmpColorA.set(m.hemiGround), moodAlpha);
      this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, m.hemiIntensity, moodAlpha);
      this.keyLight.color.lerp(this.tmpColorA.set(m.keyColor), moodAlpha);
      this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, m.keyIntensity, moodAlpha);
      this.rimLight.color.lerp(this.tmpColorA.set(m.rimColor), moodAlpha);
      this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, m.rimIntensity, moodAlpha);
      this.fillLight.color.lerp(this.tmpColorA.set(m.fillColor), moodAlpha);
      this.fillLight.intensity = THREE.MathUtils.lerp(this.fillLight.intensity, m.fillIntensity, moodAlpha);

      if (this.bloomStartTime >= 0) {
        const raw = (elapsed - this.bloomStartTime) / this.bloomDuration;
        if (raw >= 1) {
          this.currentBloom = 1;
          this.applyBloomToAll(1);
          this.bloomStartTime = -1;
        } else {
          this.currentBloom = 0.06 + 0.94 * raw;
          this.applyBloomToAll(this.currentBloom);
        }
      }

      for (const flower of this.flowers) {
        const swayX = Math.sin(elapsed * 0.85 + flower.swayPhase) * 0.02;
        const swayZ = Math.cos(elapsed * 0.72 + flower.swayPhase * 1.3) * 0.02;
        flower.head.rotation.x = flower.baseRotation.x + swayX;
        flower.head.rotation.z = flower.baseRotation.z + swayZ;

        if (this.activeFlowerPulse && this.activeFlowerPulse.flower === flower) {
          const remaining = this.activeFlowerPulse.until - elapsed;
          if (remaining > 0) {
            const pulse = Math.sin((1 - remaining / 0.9) * Math.PI) * 0.14;
            flower.head.scale.setScalar(1 + pulse);
          } else {
            flower.head.scale.setScalar(1);
            this.activeFlowerPulse = null;
          }
        }
      }

      if (this.tagGroup) {
        this.tagGroup.rotation.z = 0.1 + Math.sin(elapsed * 1.1) * 0.04;
      }

      if (this.sparklePoints) {
        this.sparklePoints.rotation.y = elapsed * 0.035;
        this.sparklePoints.position.y = Math.sin(elapsed * 0.6) * 0.05;
      }
      if (this.bokehPoints) {
        this.bokehPoints.rotation.y = -elapsed * 0.014;
      }
      if (this.starPoints) {
        this.starPoints.rotation.y = -elapsed * 0.005;
      }

      for (let i = this.floatingBlossoms.length - 1; i >= 0; i--) {
        const b = this.floatingBlossoms[i];
        b.group.position.y -= b.speedY * dt;
        b.group.position.x += Math.sin(elapsed * b.swayFreq + b.phase) * b.swayAmp * dt;
        b.group.rotation.x += b.rotSpeedX * dt;
        b.group.rotation.y += b.rotSpeedY * dt;
        b.group.rotation.z += b.rotSpeedZ * dt;
        if (b.group.position.y < 0.04) {
          if (b.temporary) {
            this.scene.remove(b.group);
            this.floatingBlossoms.splice(i, 1);
          } else {
            b.group.position.y = 2.55 + Math.random() * 0.35;
          }
        }
      }

      if (this.introAnim.active) {
        const t = (elapsed - this.introAnim.startTime) / this.introAnim.duration;
        if (t >= 1) {
          this.updateIntroCamera(1);
          this.introAnim.active = false;
          this.controls.enabled = true;
          this.controls.autoRotate = true;
          this.controls.update();
        } else {
          this.updateIntroCamera(t);
        }
      } else {
        if (this.cameraGlide.active) {
          const glideAlpha = 1 - Math.exp(-3.8 * dt);
          this.camera.position.lerp(this.cameraGlide.targetCamPos, glideAlpha);
          this.controls.target.lerp(this.cameraGlide.targetLookAt, glideAlpha * 1.15);
          if (
            this.camera.position.distanceTo(this.cameraGlide.targetCamPos) < 0.02 &&
            this.controls.target.distanceTo(this.cameraGlide.targetLookAt) < 0.015
          ) {
            this.cameraGlide.active = false;
          }
        }
        this.controls.update();
      }

      this.renderer.render(this.scene, this.camera);
      if (this.afterRenderCallback) {
        this.afterRenderCallback(this.renderer.domElement);
      }
    };

    tick();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.cameraGlide.active = false;
    if (this.introAnim.active) {
      this.introAnim.active = false;
      this.controls.enabled = true;
      this.controls.autoRotate = true;
      this.controls.update();
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);

    for (const hit of hits) {
      const flower = hit.object.userData.flower as AnimatedFlower | undefined;
      if (flower && flower.noteIndex >= 0) {
        if (this.activeFlowerPulse && this.activeFlowerPulse.flower !== flower) {
          this.activeFlowerPulse.flower.head.scale.setScalar(1);
        }
        this.activeFlowerPulse = {
          flower,
          until: this.elapsedTime + 0.9,
        };
        this.onFlowerSelected(flower.species, flower.noteIndex);
        return;
      }
    }
  };

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);

    this.controls.dispose();
    for (const f of this.flowers) f.dispose();
    for (const d of this.extraDisposables) d.dispose();
    this.textures.dispose();
    this.envMap.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
