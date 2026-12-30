import * as THREE from 'three';
import { createPetalAlbedoTexture, type BotanicalTextures } from '../textures';
import {
  createBotanicalLeafMesh,
  createCurvedStem,
  type AnimatedFlower,
  type PetalRig,
} from './types';

export interface LilyPalette {
  species: string;
  base: string;
  mid: string;
  tip: string;
  rim?: string;
  stripe?: string;
  speckle?: string;
  sheen: string;
}

export const LILY_PALETTES: Record<string, LilyPalette> = {
  stargazer: {
    species: 'Stargazer Lily',
    base: '#b8dc6f',
    mid: '#d12c68',
    tip: '#f6a8c4',
    rim: '#fff9fb',
    stripe: '#9e0f42',
    speckle: '#4d061e',
    sheen: '#ffdbe8',
  },
  casablanca: {
    species: 'Casablanca White Lily',
    base: '#b9d46a',
    mid: '#f4f1df',
    tip: '#ffffff',
    rim: '#ffffff',
    stripe: '#e8e2b5',
    sheen: '#ffffff',
  },
  tigerLily: {
    species: 'Golden Sunset Lily',
    base: '#9c2c0e',
    mid: '#f0712c',
    tip: '#ffbe55',
    rim: '#ffe8a8',
    stripe: '#d4441a',
    speckle: '#3b0c04',
    sheen: '#ffe5bd',
  },
};

/**
 * Creates a pointed lily tepal in anchor-outward space (+Z = outward).
 * Features a raised central midrib ridge, wavy outer margins, and a
 * graceful outward/backward recurve (+Z) at the pointed tip.
 */
function createLilyTepalGeometry(
  width: number,
  length: number,
  archBack: number,
  lowDetail = false
): THREE.BufferGeometry {
  const segX = lowDetail ? 6 : 9;
  const segY = lowDetail ? 10 : 14;
  const geo = new THREE.PlaneGeometry(width, length, segX, segY);
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const v = rawY / length;
    const u = rawX / (width * 0.5);

    const widthEnv = Math.sin(Math.pow(v, 0.65) * Math.PI) * (1 - Math.pow(v, 5) * 0.35);
    const x = rawX * Math.max(0.06, widthEnv);

    // Subtle longitudinal crease & graceful outward trumpet recurve (+Z)
    const midribFold = (0.45 - Math.abs(u)) * 0.026 * length * Math.sin(v * Math.PI);
    const archZ = Math.pow(v, 2.0) * archBack;
    const marginWave = Math.sin(v * Math.PI * 5) * 0.009 * length * Math.abs(u);

    pos.setXYZ(i, x, rawY, midribFold + archZ + marginWave);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildLilyFlower(
  palette: LilyPalette,
  textures: BotanicalTextures,
  stemPoints: THREE.Vector3[],
  scale: number,
  noteIndex: number,
  seed: number,
  lowDetail = false
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const tex = createPetalAlbedoTexture({
    baseColor: palette.base,
    midColor: palette.mid,
    tipColor: palette.tip,
    rimColor: palette.rim,
    stripeColor: palette.stripe,
    speckleColor: palette.speckle,
  });
  disposables.push(tex);

  const tepalMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        map: tex,
        bumpMap: textures.petalBump,
        bumpScale: 0.01,
        roughness: 0.36,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        map: tex,
        bumpMap: textures.petalBump,
        bumpScale: 0.01,
        roughness: 0.36,
        sheen: 0.75,
        sheenColor: new THREE.Color(palette.sheen),
        clearcoat: 0.22,
        clearcoatRoughness: 0.38,
        side: THREE.DoubleSide,
      });

  const stemMat = new THREE.MeshStandardMaterial({ color: '#396131', roughness: 0.55 });
  const leafMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        map: textures.leafMap,
        alphaMap: textures.leafAlpha,
        alphaTest: 0.45,
        roughness: 0.38,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        map: textures.leafMap,
        bumpMap: textures.leafBump,
        bumpScale: 0.01,
        alphaMap: textures.leafAlpha,
        alphaTest: 0.45,
        roughness: 0.34,
        clearcoat: 0.28,
        side: THREE.DoubleSide,
      });
  const filamentMat = new THREE.MeshStandardMaterial({ color: '#e6edd0', roughness: 0.45 });
  const antherMat = new THREE.MeshStandardMaterial({ color: '#a84414', roughness: 0.68 });
  disposables.push(tepalMat, stemMat, leafMat, filamentMat, antherMat);

  const { mesh: stemMesh, curve } = createCurvedStem(
    stemPoints,
    0.025 * scale,
    0.019 * scale,
    stemMat,
    lowDetail ? 18 : 28,
    lowDetail ? 7 : 9,
    !lowDetail
  );
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  for (let l = 0; l < 3; l++) {
    const t = 0.7 + l * 0.1;
    const pt = curve.getPointAt(t);
    const leaf = createBotanicalLeafMesh(0.27 * scale, 0.08 * scale, leafMat, !lowDetail);
    leaf.position.copy(pt);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.set(0.92, seed + l * 2.1, 0.12);
    disposables.push(leaf.geometry);
    root.add(leaf);
  }

  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  // Central pistil + trilobed stigma
  const pistilGeo = new THREE.CylinderGeometry(0.008 * scale, 0.011 * scale, 0.24 * scale, 8);
  pistilGeo.translate(0, 0.12 * scale, 0);
  const stigmaGeo = new THREE.SphereGeometry(0.02 * scale, 8, 8);
  disposables.push(pistilGeo, stigmaGeo);

  head.add(new THREE.Mesh(pistilGeo, stemMat));
  const stigma = new THREE.Mesh(stigmaGeo, stemMat);
  stigma.position.y = 0.24 * scale;
  head.add(stigma);

  // 6 long curved stamens with dark pollen-coated anthers
  const antherGeo = new THREE.CapsuleGeometry(0.011 * scale, 0.042 * scale, 4, 8);
  disposables.push(antherGeo);

  for (let st = 0; st < 6; st++) {
    const ang = (st / 6) * Math.PI * 2 + seed;
    const filCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01 * scale, 0),
      new THREE.Vector3(Math.cos(ang) * 0.036 * scale, 0.12 * scale, Math.sin(ang) * 0.036 * scale),
      new THREE.Vector3(Math.cos(ang) * 0.092 * scale, 0.215 * scale, Math.sin(ang) * 0.092 * scale),
    ]);
    const filGeo = new THREE.TubeGeometry(filCurve, 10, 0.004 * scale, 5, false);
    disposables.push(filGeo);
    head.add(new THREE.Mesh(filGeo, filamentMat));

    const anther = new THREE.Mesh(antherGeo, antherMat);
    anther.position.set(Math.cos(ang) * 0.092 * scale, 0.22 * scale, Math.sin(ang) * 0.092 * scale);
    anther.rotation.set(0.4, ang, Math.PI * 0.45);
    head.add(anther);
  }

  // 6-pointed star lily tepals (3 wider inner + 3 slightly narrower outer) opening OUTWARD (+Z)
  const innerGeo = createLilyTepalGeometry(0.155 * scale, 0.34 * scale, 0.11 * scale, lowDetail);
  const outerGeo = createLilyTepalGeometry(0.132 * scale, 0.33 * scale, 0.125 * scale, lowDetail);
  disposables.push(innerGeo, outerGeo);

  const petalRigs: PetalRig[] = [];
  for (let t = 0; t < 6; t++) {
    const isInner = t % 2 === 0;
    const ang = (t / 6) * Math.PI * 2 + seed;
    const anchor = new THREE.Group();
    anchor.rotation.y = ang;

    const pivot = new THREE.Group();
    pivot.position.z = (isInner ? 0.018 : 0.024) * scale;
    anchor.add(pivot);

    const mesh = new THREE.Mesh(isInner ? innerGeo : outerGeo, tepalMat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    pivot.add(mesh);

    head.add(anchor);
    petalRigs.push({
      pivot,
      closedPitch: isInner ? 0.12 : 0.16,
      openPitch: isInner ? 0.88 : 1.04,
      closedScale: 0.78,
      openScale: 1.0,
    });
  }

  const baseRotation = head.rotation.clone();

  const setBloom = (progress: number) => {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    const eased = THREE.MathUtils.smootherstep(clamped, 0, 1);
    for (const rig of petalRigs) {
      rig.pivot.rotation.x = THREE.MathUtils.lerp(rig.closedPitch, rig.openPitch, eased);
      rig.pivot.scale.setScalar(THREE.MathUtils.lerp(rig.closedScale, rig.openScale, eased));
    }
  };

  setBloom(1);

  const flower: AnimatedFlower = {
    root,
    head,
    species: palette.species,
    noteIndex,
    setBloom,
    baseRotation,
    swayPhase: seed * 1.19,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };

  root.traverse((obj) => {
    obj.userData.flower = flower;
  });

  return flower;
}
