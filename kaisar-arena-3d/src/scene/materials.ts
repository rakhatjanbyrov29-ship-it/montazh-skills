import * as THREE from "three";
import { claddingPBR, curtainWallTextures, roofPBR, setRepeat, surfacePBR } from "./textures";

// Общие PBR-материалы (создаются один раз). Цвета взяты с фотографий стадиона.
const concrete = setRepeat(surfacePBR("#a9abab", 0.55, 11, 1.6), 1, 1);
const asphalt = surfacePBR("#3d3e40", 0.7, 21, 2.2, 512, 0.12);
const glassTex = curtainWallTextures();
const roof = roofPBR();
const clad = claddingPBR();

export const TEX = { concrete, asphalt, glassTex, roof, clad };

export const MAT = {
  /** Золотистый металл фасада: анодированный алюминий */
  gold: new THREE.MeshPhysicalMaterial({ color: "#c49b4e", metalness: 0.9, roughness: 0.34, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 1.15 }),
  /** Тёмное отражающее остекление с импостами и тёплым светом изнутри ночью */
  glass: new THREE.MeshPhysicalMaterial({
    map: glassTex.map,
    roughnessMap: glassTex.roughnessMap,
    color: "#ffffff",
    metalness: 0.75,
    roughness: 1,
    envMapIntensity: 1.6,
    emissiveMap: glassTex.emissiveMap,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0,
  }),
  /** Простое стекло без импостов (ложи, угловые блоки) */
  glassPlain: new THREE.MeshPhysicalMaterial({ color: "#1a2630", metalness: 0.7, roughness: 0.06, envMapIntensity: 1.5, emissive: new THREE.Color("#ffb763"), emissiveIntensity: 0 }),
  concrete: new THREE.MeshStandardMaterial({ map: concrete.map, normalMap: concrete.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), color: "#b9b9b7", roughness: 0.92 }),
  cladding: new THREE.MeshStandardMaterial({ map: clad.map, normalMap: clad.normalMap, color: "#c2c6c9", roughness: 0.55, metalness: 0.2 }),
  darkWall: new THREE.MeshStandardMaterial({ color: "#2b2f35", roughness: 0.6 }),
  steel: new THREE.MeshStandardMaterial({ color: "#d6dadd", metalness: 0.75, roughness: 0.35 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: "#4a4f55", metalness: 0.7, roughness: 0.45 }),
  white: new THREE.MeshStandardMaterial({ color: "#f3f4f5", roughness: 0.35 }),
  lampHead: new THREE.MeshStandardMaterial({ color: "#2e3238", emissive: new THREE.Color("#fff4dc"), emissiveIntensity: 0.4, toneMapped: false }),
  /** Линзы стадионных прожекторов */
  floodLens: new THREE.MeshStandardMaterial({ color: "#2e3238", emissive: new THREE.Color("#f4f8ff"), emissiveIntensity: 0.6, toneMapped: false }),
  asphalt: new THREE.MeshStandardMaterial({ map: asphalt.map, normalMap: asphalt.normalMap, roughness: 0.93 }),
  surround: new THREE.MeshStandardMaterial({ color: "#2a6a2a", roughness: 0.95 }),
  railGlass: new THREE.MeshPhysicalMaterial({ color: "#cfe6ef", metalness: 0, roughness: 0.05, transparent: true, opacity: 0.28, envMapIntensity: 1.2, depthWrite: false }),
  marking: new THREE.MeshStandardMaterial({ color: "#e9e9e4", roughness: 0.7 }),
  curb: new THREE.MeshStandardMaterial({ color: "#b9b7b1", roughness: 0.85 }),
};
