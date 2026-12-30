import * as THREE from 'three';
import { createPetalAlbedoTexture, type BotanicalTextures } from '../textures';
import {
  createBotanicalLeafMesh,
  createCurvedStem,
  type AnimatedFlower,
} from './types';

export interface PeonyPalette {
  species: string;
  base: string;
  mid: string;
  tip: string;
  rim?: string;
  sheen: string;
  innerTint: string;
  outerTint: string;
}

export const PEONY_PALETTES: Record<string, PeonyPalette> = {
  blushPink: {
    species: 'Sarah Bernhardt Peony',
    base: '#9b2951',
    mid: '#eb88a7',
    tip: '#fadce6',
    rim: '#fff7f9',
    sheen: '#fff6f8',
    innerTint: '#e39cb2',
    outerTint: '#ffffff',
  },
  peach: {
    species: 'Peach Ranunculus',
    base: '#ad3524',
    mid: '#f08660',
    tip: '#ffd2b3',
    rim: '#fff0e0',
    sheen: '#fff4eb',
    innerTint: '#eb9d81',
    outerTint: '#ffffff',
  },
  berry: {
    species: 'Raspberry Peony',
    base: '#40051c',
    mid: '#9e1948',
    tip: '#e05884',
    rim: '#ffc2d6',
    sheen: '#ffb3ca',
    innerTint: '#c45276',
    outerTint: '#ffffff',
  },
  coralCharm: {
    species: 'Coral Charm Peony',
    base: '#a62336',
    mid: '#f26b68',
    tip: '#ffb79e',
    rim: '#ffe8d6',
    sheen: '#ffdcd4',
    innerTint: '#e06c6c',
    outerTint: '#ffffff',
  },
};

/**
 * Creates a cupped, ruffled peony petal in anchor-outward space (+Z = outward).
 * Edges wrap inward (-Z) around the peony bowl while the upper margin crinkles softly.
 */
function createPeonyPetalGeometry(
  width: number,
  height: number,
  cupDepth: number,
  crinkleAmp: number,
  seed: number,
  lowDetail = false
): THREE.BufferGeometry {
  const segX = lowDetail ? 7 : 9;
  const segY = lowDetail ? 7 : 10;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const v = rawY / height;
    const u = rawX / (width * 0.5);

    const widthEnv = Math.sin(Math.pow(v, 0.48) * Math.PI * 0.94);
    const x = rawX * Math.max(0.18, widthEnv);

    // Rounded peony bowl cupping: belly outward (+Z), side margins wrap inward (-Z)
    const cupZ = Math.sin(v * Math.PI * 0.85) * cupDepth * (0.55 - 1.35 * u * u);
    const crinkle =
      (Math.sin(u * 9.5 + seed) * 0.6 + Math.cos(u * 15.0 + seed * 1.7) * 0.4) *
      crinkleAmp *
      Math.pow(v, 1.7);

    pos.setXYZ(i, x, rawY, cupZ + crinkle);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildPeonyFlower(
  palette: PeonyPalette,
  textures: BotanicalTextures,
  stemPoints: THREE.Vector3[],
  scale: number,
  noteIndex: number,
  seed: number,
  lowDetail = false
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const petalTex = createPetalAlbedoTexture({
    baseColor: palette.base,
    midColor: palette.mid,
    tipColor: palette.tip,
    rimColor: palette.rim,
    size: 512,
    skipGrain: lowDetail,
  });

  const makePetalMat = (tint: string): THREE.Material =>
    lowDetail
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(tint),
          map: petalTex,
          roughness: 0.48,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(tint),
          map: petalTex,
          bumpMap: textures.petalBump,
          bumpScale: 0.008,
          roughness: 0.5,
          sheen: 0.88,
          sheenRoughness: 0.56,
          sheenColor: new THREE.Color(palette.sheen),
          side: THREE.DoubleSide,
        });

  const innerMat = makePetalMat(palette.innerTint);
  const outerMat = makePetalMat(palette.outerTint);

  const stemMat = new THREE.MeshStandardMaterial({
    color: '#32542d',
    roughness: 0.64,
  });

  const leafMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        map: textures.leafMap,
        roughness: 0.45,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        map: textures.leafMap,
        bumpMap: textures.leafBump,
        bumpScale: 0.01,
        alphaMap: textures.leafAlpha,
        alphaTest: 0.45,
        roughness: 0.44,
        clearcoat: 0.18,
        side: THREE.DoubleSide,
      });
  disposables.push(innerMat, outerMat, stemMat, leafMat);

  const { mesh: stemMesh, curve } = createCurvedStem(
    stemPoints,
    0.026 * scale,
    0.02 * scale,
    stemMat,
    lowDetail ? 14 : 28,
    lowDetail ? 6 : 9,
    !lowDetail
  );
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const leafCount = lowDetail ? 1 : 2;
  for (let l = 0; l < leafCount; l++) {
    const t = 0.74 + l * 0.13;
    const pt = curve.getPointAt(t);
    const leaf = createBotanicalLeafMesh(0.22 * scale, 0.13 * scale, leafMat, !lowDetail, lowDetail);
    leaf.position.copy(pt);
    leaf.rotation.order = 'YXZ';
    leaf.rotation.set(0.95, seed + l * 2.5, 0.25);
    disposables.push(leaf.geometry);
    root.add(leaf);
  }

  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  // Golden stamen boss nestled inside the cupped peony petals
  const centerMat = new THREE.MeshStandardMaterial({
    color: '#f2b844',
    emissive: '#4d2b04',
    emissiveIntensity: 0.32,
    roughness: 0.48,
  });
  const carpelMat = new THREE.MeshStandardMaterial({ color: '#6b8e4e', roughness: 0.55 });
  disposables.push(centerMat, carpelMat);

  const centerGeo = new THREE.SphereGeometry(0.036 * scale, 10, 8);
  disposables.push(centerGeo);
  const centerMesh = new THREE.Mesh(centerGeo, carpelMat);
  centerMesh.position.y = 0.042 * scale;
  head.add(centerMesh);

  const antherCount = lowDetail ? 24 : 32;
  const antherGeo = new THREE.SphereGeometry(0.009 * scale, 5, 4);
  const antherInstanced = new THREE.InstancedMesh(antherGeo, centerMat, antherCount);
  disposables.push(antherGeo);
  const dummy = new THREE.Object3D();
  for (let s = 0; s < antherCount; s++) {
    const ang = s * 2.3999;
    const rad = (0.025 + Math.sqrt(s / antherCount) * 0.042) * scale;
    dummy.position.set(Math.cos(ang) * rad, (0.046 + (s % 3) * 0.009) * scale, Math.sin(ang) * rad);
    dummy.updateMatrix();
    antherInstanced.setMatrixAt(s, dummy.matrix);
  }
  antherInstanced.instanceMatrix.needsUpdate = true;
  head.add(antherInstanced);

  // Lush bowl of cupped ruffled petals batched via InstancedMesh per layer
  interface InstancedLayerBatch {
    mesh: THREE.InstancedMesh;
    items: Array<{
      anchor: THREE.Object3D;
      pivot: THREE.Object3D;
      petal: THREE.Object3D;
      closedPitch: number;
      openPitch: number;
      closedScale: number;
      openScale: number;
    }>;
  }
  const layerBatches: InstancedLayerBatch[] = [];
  const goldenAngle = 2.3999632;

  const layers = lowDetail
    ? [
        { count: 6, radius: 0.048 * scale, y: 0.03 * scale, w: 0.14 * scale, h: 0.155 * scale, cup: 0.044 * scale, crinkle: 0.02 * scale, cP: 0.08, oP: 0.34 },
        { count: 8, radius: 0.07 * scale, y: 0.02 * scale, w: 0.2 * scale, h: 0.195 * scale, cup: 0.058 * scale, crinkle: 0.022 * scale, cP: 0.16, oP: 0.74 },
        { count: 8, radius: 0.09 * scale, y: 0.01 * scale, w: 0.245 * scale, h: 0.215 * scale, cup: 0.052 * scale, crinkle: 0.016 * scale, cP: 0.24, oP: 1.1 },
      ]
    : [
        { count: 9, radius: 0.045 * scale, y: 0.032 * scale, w: 0.115 * scale, h: 0.145 * scale, cup: 0.04 * scale, crinkle: 0.022 * scale, cP: 0.06, oP: 0.28 },
        { count: 11, radius: 0.062 * scale, y: 0.026 * scale, w: 0.155 * scale, h: 0.175 * scale, cup: 0.052 * scale, crinkle: 0.026 * scale, cP: 0.12, oP: 0.54 },
        { count: 10, radius: 0.078 * scale, y: 0.018 * scale, w: 0.2 * scale, h: 0.2 * scale, cup: 0.06 * scale, crinkle: 0.022 * scale, cP: 0.18, oP: 0.84 },
        { count: 8, radius: 0.092 * scale, y: 0.01 * scale, w: 0.23 * scale, h: 0.215 * scale, cup: 0.052 * scale, crinkle: 0.016 * scale, cP: 0.24, oP: 1.12 },
      ];

  let idx = 0;
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    const geo = createPeonyPetalGeometry(
      layer.w,
      layer.h,
      layer.cup,
      layer.crinkle,
      seed + l * 2.1,
      lowDetail
    );
    disposables.push(geo);

    const layerMat = l <= 1 ? innerMat : outerMat;
    const instancedMesh = new THREE.InstancedMesh(geo, layerMat, layer.count);
    instancedMesh.castShadow = false;
    instancedMesh.receiveShadow = true;
    head.add(instancedMesh);

    const batch: InstancedLayerBatch = { mesh: instancedMesh, items: [] };

    for (let p = 0; p < layer.count; p++) {
      const ang = (p / layer.count) * Math.PI * 2 + l * goldenAngle + seed;
      const anchor = new THREE.Object3D();
      anchor.rotation.y = ang;
      anchor.position.y = layer.y;

      const pivot = new THREE.Object3D();
      pivot.position.z = layer.radius;
      pivot.rotation.y = 0.08;
      anchor.add(pivot);

      const petal = new THREE.Object3D();
      petal.rotation.z = Math.sin(idx * 2.7 + seed) * 0.1;
      pivot.add(petal);

      batch.items.push({
        anchor,
        pivot,
        petal,
        closedPitch: layer.cP,
        openPitch: layer.oP + Math.sin(idx * 1.4) * 0.05,
        closedScale: 0.72,
        openScale: 1.0,
      });
      idx++;
    }
    layerBatches.push(batch);
  }

  const baseRotation = head.rotation.clone();

  const setBloom = (progress: number) => {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    const eased = THREE.MathUtils.smootherstep(clamped, 0, 1);
    for (const batch of layerBatches) {
      for (let i = 0; i < batch.items.length; i++) {
        const item = batch.items[i];
        item.pivot.rotation.x = THREE.MathUtils.lerp(item.closedPitch, item.openPitch, eased);
        item.pivot.scale.setScalar(THREE.MathUtils.lerp(item.closedScale, item.openScale, eased));
        item.anchor.updateMatrixWorld(true);
        batch.mesh.setMatrixAt(i, item.petal.matrixWorld);
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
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
    swayPhase: seed * 1.61,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };

  root.traverse((obj) => {
    obj.userData.flower = flower;
  });

  return flower;
}
