import * as THREE from 'three';
import { createCurvedStem, type AnimatedFlower } from './types';

/**
 * Builds a delicate Baby's Breath (Gypsophila) spray using InstancedMesh
 * for all florets (single draw call per spray).
 */
export function buildBabysBreathSpray(
  stemPoints: THREE.Vector3[],
  scale: number,
  seed: number,
  lowDetail = false
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#476b41', roughness: 0.65 });
  const floretMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        color: '#fffdf9',
        roughness: 0.38,
        emissive: '#3a2a2d',
        emissiveIntensity: 0.14,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#fffdf9',
        roughness: 0.35,
        sheen: 0.8,
        sheenColor: new THREE.Color('#ffeef2'),
        emissive: '#3a2a2d',
        emissiveIntensity: 0.14,
      });
  disposables.push(stemMat, floretMat);

  const { mesh: stemMesh, curve } = createCurvedStem(
    stemPoints,
    0.012 * scale,
    0.007 * scale,
    stemMat,
    lowDetail ? 16 : 24,
    6,
    !lowDetail
  );
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  const branchCount = lowDetail ? 7 : 9;
  const floretGeo = new THREE.IcosahedronGeometry(0.022 * scale, lowDetail ? 0 : 1);
  const floretInstanced = new THREE.InstancedMesh(floretGeo, floretMat, branchCount * 3);
  disposables.push(floretGeo);

  const dummy = new THREE.Object3D();
  let instanceIdx = 0;

  for (let b = 0; b < branchCount; b++) {
    const ang = b * 2.3999 + seed;
    const r = (0.08 + (b % 3) * 0.055) * scale;
    const h = (0.06 + (b / branchCount) * 0.14) * scale;
    const end = new THREE.Vector3(Math.cos(ang) * r, h, Math.sin(ang) * r);

    const twigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(end.x * 0.45, end.y * 0.6, end.z * 0.45),
      end,
    ]);
    const twigGeo = new THREE.TubeGeometry(twigCurve, 4, 0.0045 * scale, 4, false);
    disposables.push(twigGeo);
    head.add(new THREE.Mesh(twigGeo, stemMat));

    for (let f = 0; f < 3; f++) {
      const subAng = ang + f * 2.1;
      const offset = f === 0 ? 0 : 0.028 * scale;
      dummy.position.set(
        end.x + Math.cos(subAng) * offset,
        end.y + (f === 0 ? 0.012 : -0.006) * scale,
        end.z + Math.sin(subAng) * offset
      );
      dummy.scale.setScalar(f === 0 ? 1.05 : 0.78);
      dummy.updateMatrix();
      floretInstanced.setMatrixAt(instanceIdx++, dummy.matrix);
    }
  }
  floretInstanced.instanceMatrix.needsUpdate = true;
  head.add(floretInstanced);

  const baseRotation = head.rotation.clone();

  const setBloom = (progress: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(progress, 0, 1), 2);
    head.scale.setScalar(THREE.MathUtils.lerp(0.35, 1.0, eased));
  };
  setBloom(1);

  return {
    root,
    head,
    species: "Baby's Breath",
    noteIndex: -1,
    setBloom,
    baseRotation,
    swayPhase: seed * 2.03,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds a silver-dollar Eucalyptus foliage stem using InstancedMesh for leaves.
 */
export function buildEucalyptusStem(
  stemPoints: THREE.Vector3[],
  scale: number,
  seed: number,
  lowDetail = false
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#475c4c', roughness: 0.65 });
  const leafMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        color: '#638574',
        roughness: 0.52,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#638574',
        roughness: 0.52,
        sheen: 0.6,
        sheenColor: new THREE.Color('#b6d3c6'),
        side: THREE.DoubleSide,
      });
  disposables.push(stemMat, leafMat);

  const { mesh: stemMesh, curve } = createCurvedStem(
    stemPoints,
    0.014 * scale,
    0.008 * scale,
    stemMat,
    lowDetail ? 16 : 24,
    6,
    !lowDetail
  );
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const leafCount = 8;
  const leafGeo = new THREE.CircleGeometry(0.068 * scale, lowDetail ? 10 : 14);
  leafGeo.scale(1.0, 0.88, 1.0);
  const leafInstanced = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  disposables.push(leafGeo);

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const qAlign = new THREE.Quaternion();

  for (let i = 0; i < leafCount; i++) {
    const t = 0.72 + (i / leafCount) * 0.25;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = i % 2 === 0 ? 1 : -1;

    dummy.position.copy(pt);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(0.55, seed + i * 0.9, side * 0.85);
    dummy.translateX(side * 0.055 * scale);
    qAlign.setFromUnitVectors(up, tangent);
    dummy.quaternion.premultiply(qAlign);
    dummy.updateMatrix();
    leafInstanced.setMatrixAt(i, dummy.matrix);
  }
  leafInstanced.instanceMatrix.needsUpdate = true;
  root.add(leafInstanced);

  const head = new THREE.Group();
  head.position.copy(curve.getPointAt(1));
  root.add(head);

  return {
    root,
    head,
    species: 'Silver Dollar Eucalyptus',
    noteIndex: -1,
    setBloom: () => {},
    baseRotation: head.rotation.clone(),
    swayPhase: seed * 1.45,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds a fragrant violet Lavender flower spike using InstancedMesh for all buds.
 */
export function buildLavenderStem(
  stemPoints: THREE.Vector3[],
  scale: number,
  seed: number,
  lowDetail = false
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#4d6a50', roughness: 0.65 });
  const budMatDeep = lowDetail
    ? new THREE.MeshStandardMaterial({ color: '#5b339c', roughness: 0.48 })
    : new THREE.MeshPhysicalMaterial({
        color: '#5b339c',
        roughness: 0.48,
        sheen: 0.85,
        sheenColor: new THREE.Color('#c8adff'),
      });
  const budMatLight = lowDetail
    ? new THREE.MeshStandardMaterial({ color: '#9e7ce0', roughness: 0.44 })
    : new THREE.MeshPhysicalMaterial({
        color: '#9e7ce0',
        roughness: 0.44,
        sheen: 0.9,
        sheenColor: new THREE.Color('#ede2ff'),
      });
  disposables.push(stemMat, budMatDeep, budMatLight);

  const { mesh: stemMesh, curve } = createCurvedStem(
    stemPoints,
    0.011 * scale,
    0.006 * scale,
    stemMat,
    lowDetail ? 16 : 24,
    6,
    !lowDetail
  );
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  const spikeGeo = new THREE.CylinderGeometry(0.004 * scale, 0.007 * scale, 0.24 * scale, 5);
  spikeGeo.translate(0, 0.12 * scale, 0);
  const budGeo = new THREE.SphereGeometry(0.016 * scale, 5, 4);
  budGeo.scale(0.85, 1.35, 0.85);
  disposables.push(spikeGeo, budGeo);

  head.add(new THREE.Mesh(spikeGeo, stemMat));

  const dummy = new THREE.Object3D();
  const deepMatrices: THREE.Matrix4[] = [];
  const lightMatrices: THREE.Matrix4[] = [];

  for (let tier = 0; tier < 12; tier++) {
    const t = tier / 11;
    const y = (0.02 + t * 0.21) * scale;
    const whorlRadius = (0.02 - t * 0.008) * scale;
    const budsInTier = tier > 8 ? 3 : 4;
    for (let b = 0; b < budsInTier; b++) {
      const ang = (b / budsInTier) * Math.PI * 2 + tier * 0.7 + seed;
      dummy.position.set(Math.cos(ang) * whorlRadius, y, Math.sin(ang) * whorlRadius);
      dummy.rotation.set(0.45 * Math.sin(ang), ang, -0.45 * Math.cos(ang));
      dummy.scale.setScalar(1 - t * 0.35);
      dummy.updateMatrix();
      if (tier > 6) {
        lightMatrices.push(dummy.matrix.clone());
      } else {
        deepMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const deepInstanced = new THREE.InstancedMesh(budGeo, budMatDeep, deepMatrices.length);
  deepMatrices.forEach((m, i) => deepInstanced.setMatrixAt(i, m));
  deepInstanced.instanceMatrix.needsUpdate = true;

  const lightInstanced = new THREE.InstancedMesh(budGeo, budMatLight, lightMatrices.length);
  lightMatrices.forEach((m, i) => lightInstanced.setMatrixAt(i, m));
  lightInstanced.instanceMatrix.needsUpdate = true;

  head.add(deepInstanced, lightInstanced);

  const baseRotation = head.rotation.clone();
  const setBloom = (progress: number) => {
    const eased = 1 - Math.pow(1 - THREE.MathUtils.clamp(progress, 0, 1), 2);
    head.scale.setScalar(THREE.MathUtils.lerp(0.5, 1.0, eased));
  };
  setBloom(1);

  return {
    root,
    head,
    species: 'French Lavender',
    noteIndex: -1,
    setBloom,
    baseRotation,
    swayPhase: seed * 1.77,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
