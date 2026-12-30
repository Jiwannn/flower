import * as THREE from 'three';
import { createCurvedStem, type AnimatedFlower } from './types';

/**
 * Builds a delicate Baby's Breath (Gypsophila) spray with branching twiglets
 * and tiny pearlescent blossoms for authentic florist volume.
 */
export function buildBabysBreathSpray(
  stemPoints: THREE.Vector3[],
  scale: number,
  seed: number
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#476b41', roughness: 0.65 });
  const floretMat = new THREE.MeshPhysicalMaterial({
    color: '#fffdf9',
    roughness: 0.35,
    sheen: 0.8,
    sheenColor: new THREE.Color('#ffeef2'),
    emissive: '#3a2a2d',
    emissiveIntensity: 0.14,
  });
  disposables.push(stemMat, floretMat);

  const { mesh: stemMesh, curve } = createCurvedStem(stemPoints, 0.012 * scale, 0.007 * scale, stemMat);
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  const floretGeo = new THREE.IcosahedronGeometry(0.022 * scale, 1);
  disposables.push(floretGeo);

  for (let b = 0; b < 9; b++) {
    const ang = b * 2.3999 + seed;
    const r = (0.08 + (b % 3) * 0.055) * scale;
    const h = (0.06 + (b / 9) * 0.14) * scale;
    const end = new THREE.Vector3(Math.cos(ang) * r, h, Math.sin(ang) * r);

    const twigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(end.x * 0.45, end.y * 0.6, end.z * 0.45),
      end,
    ]);
    const twigGeo = new THREE.TubeGeometry(twigCurve, 6, 0.0045 * scale, 4, false);
    disposables.push(twigGeo);
    head.add(new THREE.Mesh(twigGeo, stemMat));

    // Cluster of 3 tiny florets per twiglet
    for (let f = 0; f < 3; f++) {
      const floret = new THREE.Mesh(floretGeo, floretMat);
      const subAng = ang + f * 2.1;
      const offset = f === 0 ? 0 : 0.028 * scale;
      floret.position.set(
        end.x + Math.cos(subAng) * offset,
        end.y + (f === 0 ? 0.012 : -0.006) * scale,
        end.z + Math.sin(subAng) * offset
      );
      floret.scale.setScalar(f === 0 ? 1.05 : 0.78);
      head.add(floret);
    }
  }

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
 * Builds a silver-dollar Eucalyptus foliage stem to frame the bouquet.
 */
export function buildEucalyptusStem(
  stemPoints: THREE.Vector3[],
  scale: number,
  seed: number
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#475c4c', roughness: 0.65 });
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: '#638574',
    roughness: 0.52,
    sheen: 0.6,
    sheenColor: new THREE.Color('#b6d3c6'),
    side: THREE.DoubleSide,
  });
  disposables.push(stemMat, leafMat);

  const { mesh: stemMesh, curve } = createCurvedStem(stemPoints, 0.014 * scale, 0.008 * scale, stemMat);
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const leafGeo = new THREE.CircleGeometry(0.068 * scale, 14);
  leafGeo.scale(1.0, 0.88, 1.0);
  disposables.push(leafGeo);

  for (let i = 0; i < 8; i++) {
    const t = 0.72 + (i / 8) * 0.25;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = i % 2 === 0 ? 1 : -1;

    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.copy(pt);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    leaf.rotation.order = 'YXZ';
    leaf.rotation.set(0.55, seed + i * 0.9, side * 0.85);
    leaf.translateX(side * 0.055 * scale);
    leaf.quaternion.premultiply(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent)
    );
    root.add(leaf);
  }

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
 * Builds a fragrant violet Lavender flower spike to add vertical texture.
 */
export function buildLavenderStem(
  stemPoints: THREE.Vector3[],
  scale: number,
  seed: number
): AnimatedFlower {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const stemMat = new THREE.MeshStandardMaterial({ color: '#4d6a50', roughness: 0.65 });
  const budMatDeep = new THREE.MeshPhysicalMaterial({
    color: '#5b339c',
    roughness: 0.48,
    sheen: 0.85,
    sheenColor: new THREE.Color('#c8adff'),
  });
  const budMatLight = new THREE.MeshPhysicalMaterial({
    color: '#9e7ce0',
    roughness: 0.44,
    sheen: 0.9,
    sheenColor: new THREE.Color('#ede2ff'),
  });
  disposables.push(stemMat, budMatDeep, budMatLight);

  const { mesh: stemMesh, curve } = createCurvedStem(stemPoints, 0.011 * scale, 0.006 * scale, stemMat);
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  const spikeGeo = new THREE.CylinderGeometry(0.004 * scale, 0.007 * scale, 0.24 * scale, 6);
  spikeGeo.translate(0, 0.12 * scale, 0);
  const budGeo = new THREE.SphereGeometry(0.016 * scale, 6, 5);
  budGeo.scale(0.85, 1.35, 0.85);
  disposables.push(spikeGeo, budGeo);

  head.add(new THREE.Mesh(spikeGeo, stemMat));

  for (let tier = 0; tier < 14; tier++) {
    const t = tier / 13;
    const y = (0.02 + t * 0.21) * scale;
    const whorlRadius = (0.02 - t * 0.008) * scale;
    const budsInTier = tier > 10 ? 3 : 4;
    for (let b = 0; b < budsInTier; b++) {
      const ang = (b / budsInTier) * Math.PI * 2 + tier * 0.7 + seed;
      const bud = new THREE.Mesh(budGeo, tier > 7 ? budMatLight : budMatDeep);
      bud.position.set(Math.cos(ang) * whorlRadius, y, Math.sin(ang) * whorlRadius);
      bud.rotation.set(0.45 * Math.sin(ang), ang, -0.45 * Math.cos(ang));
      bud.scale.setScalar(1 - t * 0.35);
      head.add(bud);
    }
  }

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
