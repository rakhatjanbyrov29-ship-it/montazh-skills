import * as THREE from "three";

// Общие материалы (создаются один раз). Цвета взяты с фотографий стадиона.
export const MAT = {
  gold: new THREE.MeshStandardMaterial({ color: "#c4a24c", metalness: 0.55, roughness: 0.38 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: "#16202a",
    metalness: 0.85,
    roughness: 0.07,
    envMapIntensity: 1.3,
    emissive: new THREE.Color("#ffb763"),
    emissiveIntensity: 0,
  }),
  concrete: new THREE.MeshStandardMaterial({ color: "#a4a9ae", roughness: 0.9 }),
  darkWall: new THREE.MeshStandardMaterial({ color: "#2b2f35", roughness: 0.7 }),
  steel: new THREE.MeshStandardMaterial({ color: "#d9dde0", metalness: 0.5, roughness: 0.45 }),
  white: new THREE.MeshStandardMaterial({ color: "#f5f6f7", roughness: 0.4 }),
  lampHead: new THREE.MeshStandardMaterial({ color: "#3a3f45", emissive: new THREE.Color("#fff7e6"), emissiveIntensity: 0.4, toneMapped: false }),
  paving: new THREE.MeshStandardMaterial({ color: "#b4ada2", roughness: 0.95 }),
  asphalt: new THREE.MeshStandardMaterial({ color: "#4a4b4e", roughness: 0.95 }),
  lawn: new THREE.MeshStandardMaterial({ color: "#5d8a3a", roughness: 1 }),
  surround: new THREE.MeshStandardMaterial({ color: "#2f7d2c", roughness: 1 }),
};
