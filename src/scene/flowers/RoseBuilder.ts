import * as THREE from 'three';
import { createPetalAlbedoTexture, type BotanicalTextures } from '../textures';
import {
  createBotanicalLeafMesh,
  createCurvedStem,
  type AnimatedFlower,
} from './types';

export interface RosePalette {
  species: string;
  base: string;
  mid: string;
  tip: string;
  rim?: string;
  sheen: string;
  innerTint: string;
  outerTint: string;
  luminous?: boolean;
}

export const ROSE_PALETTES: Record<string, RosePalette> = {
  eternalHeart: {
    species: 'Eternal Heart Rose',
    base: '#4b0518',
    mid: '#c8234c',
    tip: '#ff9ab2',
    rim: '#ffeaf0',
    sheen: '#ffd1dc',
    innerTint: '#d87086',
    outerTint: '#ffffff',
    luminous: true,
  },
  crimson: {
    species: 'Velvet Crimson Rose',
    base: '#2b020c',
    mid: '#8f0d2b',
    tip: '#d63256',
    rim: '#ff708d',
    sheen: '#ff94aa',
    innerTint: '#b8485f',
    outerTint: '#ffffff',
  },
  blush: {
    species: 'Blush Picotee Rose',
    base: '#e59a6e',
    mid: '#f4a8b8',
    tip: '#fce4ea',
    rim: '#df5c7e',
    sheen: '#fff2f5',
    innerTint: '#e8a2b2',
    outerTint: '#ffffff',
  },
  coral: {
    species: 'Sunset Juliet Rose',
    base: '#9c2519',
    mid: '#eb6244',
    tip: '#ffb178',
    rim: '#ffe4ba',
    sheen: '#ffe1cf',
    innerTint: '#d97b5f',
    outerTint: '#ffffff',
  },
  ivory: {
    species: 'Ivory Champagne Rose',
    base: '#b8bf82',
    mid: '#f5e4cb',
    tip: '#fff9f0',
    rim: '#f2b8c6',
    sheen: '#ffffff',
    innerTint: '#e8d7bd',
    outerTint: '#ffffff',
  },
};

/**
 * Creates a rose petal in anchor-outward space (+Z = outward from flower center,
 * -Z = inward toward center):
 * - Broad rounded upper blade tapering to a narrow claw
 * - Side edges wrap inward (-Z) around the center while belly curves outward (+Z)
 * - Upper lip reflex curls gracefully outward (+Z) like a real garden rose
 */
function createRosePetalGeometry(
  width: number,
  height: number,
  cupDepth: number,
  reflexAmount: number,
  ruffleSeed: number,
  lowDetail = false
): THREE.BufferGeometry {
  const segX = lowDetail ? 7 : 9;
  const segY = lowDetail ? 8 : 11;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const v = rawY / height; // 0 = base claw, 1 = top lip
    const u = rawX / (width * 0.5); // -1 .. +1

    // Rounded rose-petal silhouette (narrow claw -> wide cupped upper lobe)
    const widthEnvelope =
      Math.pow(Math.sin(Math.pow(v, 0.52) * Math.PI * 0.94), 0.85) * (0.28 + 0.78 * v);
    const topNotch =
      v > 0.84 ? 1 - Math.exp(-Math.pow(u * 2.5, 2)) * 0.06 * ((v - 0.84) / 0.16) : 1;
    const x = rawX * Math.max(0.14, widthEnvelope);
    const y = rawY * topNotch;

    // Wrap side edges INWARD (-Z) around center while belly curves OUTWARD (+Z)
    const wrapZ = Math.sin(v * Math.PI * 0.88) * cupDepth * (0.55 - 1.45 * u * u);

    // Classic rose upper-lip reflex curling OUTWARD (+Z)
    const reflexFactor = Math.max(0, (v - 0.62) / 0.38);
    const reflexZ = Math.pow(reflexFactor, 2) * reflexAmount * (0.5 + 0.5 * Math.abs(u));

    // Gentle organic edge wave
    const wave =
      Math.sin(u * Math.PI * 2.2 + ruffleSeed) * 0.014 * height * Math.pow(v, 1.5);

    pos.setXYZ(i, x, y, wrapZ + reflexZ + wave);
  }

  geo.computeVertexNormals();
  return geo;
}

export function buildRealisticRose(
  palette: RosePalette,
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

  const makePetalMat = (tintHex: string): THREE.Material =>
    lowDetail
      ? new THREE.MeshStandardMaterial({
          color: new THREE.Color(tintHex),
          map: petalTex,
          roughness: palette.luminous ? 0.34 : 0.44,
          metalness: 0.0,
          emissive: palette.luminous ? new THREE.Color('#661830') : new THREE.Color('#000000'),
          emissiveIntensity: palette.luminous ? 0.28 : 0,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(tintHex),
          map: petalTex,
          bumpMap: textures.petalBump,
          bumpScale: 0.009,
          roughness: palette.luminous ? 0.36 : 0.46,
          metalness: 0.0,
          sheen: 0.94,
          sheenRoughness: 0.5,
          sheenColor: new THREE.Color(palette.sheen),
          clearcoat: palette.luminous ? 0.24 : 0.08,
          clearcoatRoughness: 0.55,
          emissive: palette.luminous ? new THREE.Color('#661830') : new THREE.Color('#000000'),
          emissiveIntensity: palette.luminous ? 0.26 : 0,
          side: THREE.DoubleSide,
        });

  const innerMat = makePetalMat(palette.innerTint);
  const midMat = makePetalMat('#f5ebee');
  const outerMat = makePetalMat(palette.outerTint);
  disposables.push(innerMat, midMat, outerMat);

  const dewGeo = palette.luminous && !lowDetail ? new THREE.SphereGeometry(0.009 * scale, 10, 8) : null;
  const dewMat =
    palette.luminous && !lowDetail
      ? new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.03,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.8,
        transparent: true,
        opacity: 0.82,
      })
    : null;
  if (dewGeo) disposables.push(dewGeo);
  if (dewMat) disposables.push(dewMat);

  const stemMat = new THREE.MeshStandardMaterial({
    color: '#2c4c29',
    roughness: 0.62,
    metalness: 0.02,
  });
  const leafMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        map: textures.leafMap,
        roughness: 0.44,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        map: textures.leafMap,
        bumpMap: textures.leafBump,
        bumpScale: 0.012,
        alphaMap: textures.leafAlpha,
        alphaTest: 0.45,
        roughness: 0.38,
        clearcoat: 0.25,
        clearcoatRoughness: 0.4,
        side: THREE.DoubleSide,
      });
  disposables.push(stemMat, leafMat);

  const { mesh: stemMesh, curve } = createCurvedStem(
    stemPoints,
    0.028 * scale,
    0.021 * scale,
    stemMat,
    lowDetail ? 14 : 28,
    lowDetail ? 6 : 9,
    !lowDetail
  );
  disposables.push(stemMesh.geometry);
  root.add(stemMesh);

  // Compound rose leaves on upper stem above the vase rim
  const leafCount = lowDetail ? 1 : 2;
  for (let l = 0; l < leafCount; l++) {
    const t = 0.74 + l * 0.13;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);

    const leafCluster = new THREE.Group();
    leafCluster.position.copy(pt);
    const azimuth = seed * 2.1 + l * 2.6;
    leafCluster.rotation.order = 'YXZ';
    leafCluster.rotation.set(0.35, azimuth, 0.35);

    const mainLeaf = createBotanicalLeafMesh(0.24 * scale, 0.14 * scale, leafMat, !lowDetail, lowDetail);
    mainLeaf.rotation.x = 0.85;
    disposables.push(mainLeaf.geometry);
    leafCluster.add(mainLeaf);

    if (!lowDetail) {
      for (const side of [-1, 1]) {
        const sideLeaf = createBotanicalLeafMesh(0.16 * scale, 0.095 * scale, leafMat, true);
        sideLeaf.position.set(side * 0.02 * scale, 0.05 * scale, 0);
        sideLeaf.rotation.set(0.95, side * 0.75, side * 0.25);
        disposables.push(sideLeaf.geometry);
        leafCluster.add(sideLeaf);
      }
    }

    leafCluster.quaternion.premultiply(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent)
    );
    root.add(leafCluster);
  }

  // Thorns on upper stem (desktop detail)
  if (!lowDetail) {
    const thornGeo = new THREE.ConeGeometry(0.012 * scale, 0.042 * scale, 6);
    disposables.push(thornGeo);
    for (let th = 0; th < 3; th++) {
      const t = 0.62 + th * 0.13;
      const pt = curve.getPointAt(t);
      const thorn = new THREE.Mesh(thornGeo, stemMat);
      thorn.position.copy(pt);
      thorn.rotation.order = 'YXZ';
      thorn.rotation.set(1.25, seed + th * 2.1, 0);
      thorn.translateY(0.022 * scale);
      root.add(thorn);
    }
  }

  // Flower head at tip of stem
  const head = new THREE.Group();
  const tip = curve.getPointAt(1);
  const tipDir = curve.getTangentAt(1).normalize();
  head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
  root.add(head);

  // Receptacle & 5 green calyx sepals flaring outward beneath the bloom
  const recepGeo = new THREE.SphereGeometry(0.044 * scale, 12, 10);
  recepGeo.scale(1, 0.85, 1);
  disposables.push(recepGeo);
  head.add(new THREE.Mesh(recepGeo, stemMat));

  const sepalGeo = createRosePetalGeometry(0.065 * scale, 0.16 * scale, 0.025 * scale, 0.055 * scale, seed, true);
  const sepalInstanced = new THREE.InstancedMesh(sepalGeo, stemMat, 5);
  disposables.push(sepalGeo);
  {
    const anchorObj = new THREE.Object3D();
    const sepalObj = new THREE.Object3D();
    anchorObj.add(sepalObj);
    for (let s = 0; s < 5; s++) {
      anchorObj.rotation.y = (s / 5) * Math.PI * 2 + seed;
      anchorObj.position.set(0, 0.012 * scale, 0);
      sepalObj.position.set(0, 0, 0.036 * scale);
      sepalObj.rotation.set(1.48, 0, 0);
      anchorObj.updateMatrixWorld(true);
      sepalInstanced.setMatrixAt(s, sepalObj.matrixWorld);
    }
    sepalInstanced.instanceMatrix.needsUpdate = true;
    head.add(sepalInstanced);
  }

  // Tightly spiraled central rosebud cone (gives roses their unmistakable spiral heart)
  const budConeGeo = new THREE.ConeGeometry(0.028 * scale, 0.11 * scale, 12);
  budConeGeo.translate(0, 0.08 * scale, 0);
  disposables.push(budConeGeo);
  head.add(new THREE.Mesh(budConeGeo, innerMat));

  // Concentric whorls of petals batched via InstancedMesh per whorl
  interface InstancedWhorlBatch {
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
  const whorlBatches: InstancedWhorlBatch[] = [];
  const goldenAngle = 2.3999632;

  const whorls = lowDetail
    ? [
        {
          count: 4,
          radius: 0.022 * scale,
          yOffset: 0.03 * scale,
          width: 0.14 * scale,
          height: 0.165 * scale,
          cup: 0.048 * scale,
          reflex: 0.015 * scale,
          closedPitch: 0.08,
          openPitch: 0.28,
          spiralTilt: 0.2,
        },
        {
          count: 5,
          radius: 0.042 * scale,
          yOffset: 0.022 * scale,
          width: 0.205 * scale,
          height: 0.205 * scale,
          cup: 0.062 * scale,
          reflex: 0.048 * scale,
          closedPitch: 0.16,
          openPitch: 0.68,
          spiralTilt: 0.14,
        },
        {
          count: 7,
          radius: 0.066 * scale,
          yOffset: 0.01 * scale,
          width: 0.255 * scale,
          height: 0.22 * scale,
          cup: 0.056 * scale,
          reflex: 0.088 * scale,
          closedPitch: 0.26,
          openPitch: 1.12,
          spiralTilt: 0.08,
        },
      ]
    : [
        {
          count: 4,
          radius: 0.018 * scale,
          yOffset: 0.034 * scale,
          width: 0.115 * scale,
          height: 0.145 * scale,
          cup: 0.042 * scale,
          reflex: 0.008 * scale,
          closedPitch: 0.05,
          openPitch: 0.22,
          spiralTilt: 0.22,
        },
        {
          count: 5,
          radius: 0.03 * scale,
          yOffset: 0.028 * scale,
          width: 0.155 * scale,
          height: 0.175 * scale,
          cup: 0.052 * scale,
          reflex: 0.022 * scale,
          closedPitch: 0.1,
          openPitch: 0.42,
          spiralTilt: 0.18,
        },
        {
          count: 6,
          radius: 0.044 * scale,
          yOffset: 0.022 * scale,
          width: 0.195 * scale,
          height: 0.2 * scale,
          cup: 0.062 * scale,
          reflex: 0.044 * scale,
          closedPitch: 0.16,
          openPitch: 0.66,
          spiralTilt: 0.14,
        },
        {
          count: 7,
          radius: 0.058 * scale,
          yOffset: 0.016 * scale,
          width: 0.225 * scale,
          height: 0.215 * scale,
          cup: 0.062 * scale,
          reflex: 0.068 * scale,
          closedPitch: 0.22,
          openPitch: 0.92,
          spiralTilt: 0.1,
        },
        {
          count: 8,
          radius: 0.072 * scale,
          yOffset: 0.01 * scale,
          width: 0.245 * scale,
          height: 0.22 * scale,
          cup: 0.055 * scale,
          reflex: 0.09 * scale,
          closedPitch: 0.28,
          openPitch: 1.18,
          spiralTilt: 0.08,
        },
      ];

  let idx = 0;
  for (let w = 0; w < whorls.length; w++) {
    const whorl = whorls[w];
    const sharedGeo = createRosePetalGeometry(
      whorl.width,
      whorl.height,
      whorl.cup,
      whorl.reflex,
      seed + w * 1.7,
      lowDetail
    );
    disposables.push(sharedGeo);

    const whorlMat = w <= 1 ? innerMat : w === 2 ? midMat : outerMat;
    const instancedMesh = new THREE.InstancedMesh(sharedGeo, whorlMat, whorl.count);
    instancedMesh.castShadow = false;
    instancedMesh.receiveShadow = true;
    head.add(instancedMesh);

    const batch: InstancedWhorlBatch = { mesh: instancedMesh, items: [] };

    for (let p = 0; p < whorl.count; p++) {
      const azimuth = (p / whorl.count) * Math.PI * 2 + w * goldenAngle + seed;
      const anchor = new THREE.Object3D();
      anchor.rotation.y = azimuth;
      anchor.position.y = whorl.yOffset;

      const pivot = new THREE.Object3D();
      pivot.position.z = whorl.radius;
      pivot.rotation.y = whorl.spiralTilt;
      anchor.add(pivot);

      const petal = new THREE.Object3D();
      petal.rotation.z = Math.sin(idx * 3.1 + seed) * 0.05;
      pivot.add(petal);

      if (dewGeo && dewMat && w >= 2 && p % 2 === 0) {
        const drop = new THREE.Mesh(dewGeo, dewMat);
        drop.position.set(
          Math.sin(idx * 2.1) * whorl.width * 0.18,
          whorl.height * 0.64,
          whorl.cup * 0.38
        );
        drop.scale.set(1, 1.15, 0.7);
        const dropHolder = new THREE.Group();
        dropHolder.rotation.y = azimuth;
        dropHolder.position.y = whorl.yOffset;
        const dropPivot = new THREE.Group();
        dropPivot.position.z = whorl.radius;
        dropPivot.rotation.set(whorl.openPitch, whorl.spiralTilt, 0);
        dropPivot.add(drop);
        dropHolder.add(dropPivot);
        head.add(dropHolder);
      }

      batch.items.push({
        anchor,
        pivot,
        petal,
        closedPitch: whorl.closedPitch,
        openPitch: whorl.openPitch + Math.sin(idx * 1.9) * 0.04,
        closedScale: 0.76,
        openScale: 1.0,
      });
      idx++;
    }
    whorlBatches.push(batch);
  }

  const baseRotation = head.rotation.clone();

  const setBloom = (progress: number) => {
    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    const eased = THREE.MathUtils.smootherstep(clamped, 0, 1);
    for (const batch of whorlBatches) {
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
    swayPhase: seed * 1.37,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };

  root.traverse((obj) => {
    obj.userData.flower = flower;
  });

  return flower;
}
