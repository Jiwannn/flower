import * as THREE from 'three';

export interface AnimatedFlower {
  /** Root group placed in the bouquet */
  root: THREE.Group;
  /** Flower head group (sways subtly & responds to bloom) */
  head: THREE.Group;
  /** Species label shown when tapped */
  species: string;
  /** Index into ANNIVERSARY_CONFIG.flowerNotes */
  noteIndex: number;
  /** Smoothly updates petal openness from 0 (bud) to 1 (full bloom) */
  setBloom: (progress: number) => void;
  /** Base rotation for wind sway */
  baseRotation: THREE.Euler;
  /** Phase offset so every flower sways naturally */
  swayPhase: number;
  /** Dispose flower-specific materials/geometries */
  dispose: () => void;
}

export interface PetalRig {
  pivot: THREE.Group;
  closedPitch: number;
  openPitch: number;
  closedScale: number;
  openScale: number;
}

/**
 * Shared leaf mesh builder for roses, peonies, and lilies.
 */
export function createBotanicalLeafMesh(
  length: number,
  width: number,
  material: THREE.Material,
  castShadow = true,
  taperSilhouette = false
): THREE.Mesh {
  const segX = 4;
  const segY = 7;
  const geo = new THREE.PlaneGeometry(width, length, segX, segY);
  // Shift so base is at y=0 and tip at y=length
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const y = pos.getY(i);
    const v = y / length;
    const u = rawX / (width * 0.5);

    const x = taperSilhouette
      ? rawX * Math.max(0.08, Math.sin(Math.pow(v, 0.72) * Math.PI))
      : rawX;

    // Gentle longitudinal arch + V-fold along midrib
    const archZ = -Math.pow(v, 1.7) * length * 0.24;
    const foldZ = Math.abs(u) * width * 0.08 * Math.sin(v * Math.PI);
    pos.setXYZ(i, x, y, archZ + foldZ);
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  return mesh;
}

/**
 * Creates a smooth curved stem with optional thorns/leaves along a CatmullRomCurve3.
 */
export function createCurvedStem(
  points: THREE.Vector3[],
  radiusBottom: number,
  radiusTop: number,
  material: THREE.Material,
  tubularSegments = 26,
  radialSegments = 8,
  castShadow = true
): { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radiusBottom, radialSegments, false);

  // Taper stem gently from base to neck
  const pos = geo.attributes.position;
  const ringCount = radialSegments + 1;
  for (let tIdx = 0; tIdx <= tubularSegments; tIdx++) {
    const t = tIdx / tubularSegments;
    const center = curve.getPointAt(t);
    const scale = THREE.MathUtils.lerp(1, radiusTop / radiusBottom, t);
    for (let rIdx = 0; rIdx < ringCount; rIdx++) {
      const idx = tIdx * ringCount + rIdx;
      const vx = pos.getX(idx);
      const vy = pos.getY(idx);
      const vz = pos.getZ(idx);
      pos.setXYZ(
        idx,
        center.x + (vx - center.x) * scale,
        center.y + (vy - center.y) * scale,
        center.z + (vz - center.z) * scale
      );
    }
  }
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  return { mesh, curve };
}
