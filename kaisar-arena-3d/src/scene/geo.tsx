import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";

// Общие помощники геометрии: балки между точками (инстансинг) и UV в метрах.

const dummy = new THREE.Object3D();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();

export type Beam = [THREE.Vector3, THREE.Vector3];

export const unitBox = new THREE.BoxGeometry(1, 1, 1);
export const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1);

/**
 * Балки: локальная ось Y — вдоль балки, ось Z — к «нормали» (например, наружу от фасада),
 * поэтому плоские профили (полосы фасада) стоят правильно.
 */
export function Beams({ beams, w, h, material, geometry = unitBox, cast = true, normal }: { beams: Beam[]; w: number; h: number; material: THREE.Material; geometry?: THREE.BufferGeometry; cast?: boolean; normal?: (mid: THREE.Vector3) => THREE.Vector3 }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    beams.forEach(([a, b], i) => {
      Y.subVectors(b, a);
      const len = Y.length();
      Y.normalize();
      const mid = dummy.position.addVectors(a, b).multiplyScalar(0.5);
      if (normal) Z.copy(normal(mid));
      else Z.set(Math.abs(Y.y) > 0.9 ? 1 : 0, Math.abs(Y.y) > 0.9 ? 0 : 1, 0);
      Z.addScaledVector(Y, -Z.dot(Y)).normalize();
      X.crossVectors(Y, Z);
      M.makeBasis(X, Y, Z);
      dummy.quaternion.setFromRotationMatrix(M);
      dummy.scale.set(w, len, h);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [beams, w, h, normal]);
  return <instancedMesh ref={ref} args={[geometry, material, beams.length]} castShadow={cast} receiveShadow />;
}

/** Коробка, у которой UV заданы в метрах / tile (текстура не растягивается). */
export function boxUV(w: number, h: number, d: number, tile: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [
    [d, h], [d, h], [w, d], [w, d], [w, h], [w, h],
  ];
  for (let f = 0; f < 6; f++)
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
  return g;
}

/** Инстансы по готовым матрицам. */
export function useInstances(ref: React.RefObject<THREE.InstancedMesh | null>, mats: THREE.Matrix4[], colors?: THREE.Color[]) {
  useLayoutEffect(() => {
    const m = ref.current!;
    mats.forEach((x, i) => m.setMatrixAt(i, x));
    colors?.forEach((c, i) => m.setColorAt(i, c));
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [ref, mats, colors]);
}

export function mat4(p: THREE.Vector3 | [number, number, number], ry = 0, s: [number, number, number] = [1, 1, 1], rx = 0) {
  dummy.position.set(...(Array.isArray(p) ? p : (p.toArray() as [number, number, number])));
  dummy.rotation.set(rx, ry, 0);
  dummy.scale.set(...s);
  dummy.updateMatrix();
  return dummy.matrix.clone();
}
