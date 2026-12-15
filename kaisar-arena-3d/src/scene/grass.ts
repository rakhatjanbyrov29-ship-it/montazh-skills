/**
 * Газон: шейдер поверх PBR-материала.
 * - Разметка поля считается математически (расстояние до линий) — чёткая на любом расстоянии.
 * - Полосы покоса меняют яркость в зависимости от направления взгляда, как на настоящем поле.
 * - Крупная неоднородность цвета, износ у ворот и в центре, мелкая фактура травинок.
 * - Вблизи — «ворс»: несколько слоёв над газоном, в которых видны отдельные травинки.
 */
import * as THREE from "three";
import { FIELD } from "./layout";

const canvas = (n: number) => {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
};
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Мелкая фактура: травинки сверху. R — высота травинки (для ворса), G — оттенок. */
function bladeTexture() {
  const N = 512;
  const [c, g] = canvas(N);
  g.fillStyle = "rgb(20,110,0)";
  g.fillRect(0, 0, N, N);
  const r = rng(31);
  for (let i = 0; i < 26000; i++) {
    const x = r() * N, y = r() * N;
    const a = r() * Math.PI * 2;
    const len = 2 + r() * 7;
    const h = Math.round(60 + r() * 195);
    const tone = Math.round(60 + r() * 160);
    g.strokeStyle = `rgb(${h},${tone},0)`;
    g.lineWidth = 0.8 + r() * 1.3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Крупный шум для пятнистости газона (бесшовный). */
function macroTexture() {
  const N = 256;
  const [c, g] = canvas(N);
  g.fillStyle = "#808080";
  g.fillRect(0, 0, N, N);
  const r = rng(12);
  for (const [size, alpha] of [
    [60, 0.08],
    [26, 0.1],
    [9, 0.12],
  ] as const) {
    for (let i = 0; i < (N * N) / (size * size) * 3; i++) {
      const v = r() < 0.5 ? 0 : 255;
      const x = r() * N, y = r() * N, rad = size * (0.4 + r() * 0.6);
      for (const ox of [-N, 0, N])
        for (const oy of [-N, 0, N]) {
          const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
          grd.addColorStop(0, `rgba(${v},${v},${v},${alpha})`);
          grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
          g.fillStyle = grd;
          g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
        }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const GLSL = /* glsl */ `
uniform sampler2D uBlade;
uniform sampler2D uMacro;
uniform vec3 uCam;
varying vec3 vGP;
const float L = ${FIELD.length.toFixed(1)};
const float W = ${FIELD.width.toFixed(1)};
float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float markDist(vec2 p) {
  float d = abs(sdBox(p, vec2(L * 0.5, W * 0.5)));
  if (abs(p.y) < W * 0.5) d = min(d, abs(p.x));
  d = min(d, abs(length(p) - 9.15));
  d = min(d, max(length(p) - 0.15, 0.0));
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1.0 : 1.0;
    d = min(d, abs(sdBox(p - vec2(s * (L * 0.5 - 8.25), 0.0), vec2(8.25, 20.16))));
    d = min(d, abs(sdBox(p - vec2(s * (L * 0.5 - 2.75), 0.0), vec2(2.75, 9.16))));
    vec2 ps = vec2(s * (L * 0.5 - 11.0), 0.0);
    d = min(d, max(length(p - ps) - 0.15, 0.0));
    if (abs(p.x) < L * 0.5 - 16.5) d = min(d, abs(length(p - ps) - 9.15));
    for (int j = 0; j < 2; j++) {
      vec2 c = vec2(s * L * 0.5, (j == 0 ? -1.0 : 1.0) * W * 0.5);
      vec2 q = p - c;
      if (q.x * s <= 0.0 && q.y * c.y <= 0.0) d = min(d, abs(length(q) - 1.0));
    }
  }
  return d;
}
// альбедо газона в точке p (метры от центра поля), lineMask — разметка
vec3 grassColor(vec2 p, vec3 toCam, out float lineMask, out float micro) {
  float stripeW = L / 20.0;
  float idx = floor((p.x + L * 0.5) / stripeW);
  float lean = mod(idx, 2.0) < 0.5 ? 1.0 : -1.0;
  // яркость полосы зависит от того, смотрим ли мы «по шерсти» или «против»
  float view = dot(normalize(toCam.xz + 1e-4), vec2(1.0, 0.0));
  float stripe = 1.0 + lean * (0.12 + 0.08 * view);
  float cross = 1.0 + 0.025 * (mod(floor((p.y + W * 0.5) / (W / 12.0)), 2.0) < 0.5 ? 1.0 : -1.0);
  vec3 dark = vec3(0.032, 0.14, 0.018);
  vec3 lite = vec3(0.062, 0.235, 0.03);
  float m1 = texture2D(uMacro, p * 0.021).r;
  float m2 = texture2D(uMacro, p * 0.083 + 0.37).r;
  float macro = (m1 - 0.5) * 1.2 + (m2 - 0.5) * 0.6;
  vec3 col = mix(dark, lite, clamp(0.5 + macro, 0.0, 1.0));
  // износ у ворот, в центре и у бровки
  float wear = 0.0;
  wear += 0.55 * exp(-pow(length((p - vec2(-L * 0.5 + 4.0, 0.0)) / vec2(5.0, 7.0)), 2.0));
  wear += 0.55 * exp(-pow(length((p - vec2(L * 0.5 - 4.0, 0.0)) / vec2(5.0, 7.0)), 2.0));
  wear += 0.25 * exp(-pow(length(p / vec2(6.0, 6.0)), 2.0));
  wear *= clamp(0.6 + m2, 0.0, 1.0);
  col = mix(col, vec3(0.15, 0.14, 0.055), clamp(wear, 0.0, 0.6));
  // мелкая фактура травинок: две шкалы, уходит вдали (без муара)
  vec4 b1 = texture2D(uBlade, p * 2.7);
  vec4 b2 = texture2D(uBlade, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.83 + 0.5);
  float fw = clamp(length(fwidth(p * 2.7)) * 1.6, 0.0, 1.0);
  micro = mix(mix(b1.g, b2.g, 0.35), 0.5, fw);
  col *= stripe * cross * (0.8 + 0.42 * micro);
  // разметка
  float d = markDist(p);
  float aa = max(fwidth(d) * 0.8, 0.004);
  lineMask = 1.0 - smoothstep(0.06 - aa, 0.06 + aa, d);
  vec3 paint = vec3(0.8, 0.82, 0.78) * (0.9 + 0.12 * micro);
  col = mix(col, paint, lineMask * 0.95);
  return col;
}
`;

export interface GrassSystem {
  base: THREE.MeshPhysicalMaterial;
  shell: THREE.MeshStandardMaterial;
  uniforms: { uBlade: { value: THREE.Texture }; uMacro: { value: THREE.Texture }; uCam: { value: THREE.Vector3 } };
}

export function makeGrass(): GrassSystem {
  const uniforms = { uBlade: { value: bladeTexture() }, uMacro: { value: macroTexture() }, uCam: { value: new THREE.Vector3() } };

  const vtx = (shader: THREE.WebGLProgramParametersWithUniforms, shellPass: boolean) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vGP;${shellPass ? "\nvarying float vLayer;\nuniform float uLayers;" : ""}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        ${shellPass ? "vLayer = (float(gl_InstanceID) + 1.0) / uLayers;" : ""}
        {
          vec4 gp = modelMatrix * ${shellPass ? "instanceMatrix * " : ""}vec4(transformed, 1.0);
          vGP = gp.xyz;
        }`,
      );
  };

  const base = new THREE.MeshPhysicalMaterial({ roughness: 0.93, metalness: 0, sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color("#3f7a2a"), envMapIntensity: 0.6 });
  base.onBeforeCompile = (shader) => {
    vtx(shader, false);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${GLSL}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float kLine, kMicro;
        vec3 kCol = grassColor(vec2(vGP.x, vGP.z), uCam - vGP, kLine, kMicro);
        diffuseColor.rgb = kCol;`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          // микрорельеф травинок из фактуры (без отдельной карты нормалей)
          vec2 q = vec2(vGP.x, vGP.z) * 2.7;
          float e = 1.0 / 512.0;
          float h0 = texture2D(uBlade, q).r, hx = texture2D(uBlade, q + vec2(e, 0.0)).r, hy = texture2D(uBlade, q + vec2(0.0, e)).r;
          float fade = 1.0 - clamp(length(fwidth(q)) * 1.5, 0.0, 1.0);
          vec3 bump = normalize(vec3((h0 - hx) * 2.2 * fade, (h0 - hy) * 2.2 * fade, 1.0));
          normal = normalize(normal + (viewMatrix * vec4(bump.x, 0.0, bump.y, 0.0)).xyz);
        }`,
      )
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.7, kLine);`);
  };
  base.customProgramCacheKey = () => "kaisar-grass-base";

  // ворс: слои с отбрасыванием пикселей, где травинка ниже слоя
  const shell = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.6 });
  shell.onBeforeCompile = (shader) => {
    shader.uniforms.uLayers = { value: 8 };
    (shell.userData as { shader?: unknown }).shader = shader;
    vtx(shader, true);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vLayer;\n${GLSL}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 gp = vec2(vGP.x, vGP.z);
        // ворс только на газоне и рядом с камерой
        if (abs(gp.x) > L * 0.5 + 5.0 || abs(gp.y) > W * 0.5 + 4.0) discard;
        float camD = length(uCam - vGP);
        float h = texture2D(uBlade, gp * 2.7).r;
        float thr = vLayer + smoothstep(16.0, 26.0, camD);
        if (h < thr) discard;
        float kLine, kMicro;
        vec3 kCol = grassColor(gp, uCam - vGP, kLine, kMicro);
        diffuseColor.rgb = kCol * mix(0.55, 1.08, vLayer);`,
      );
  };
  shell.customProgramCacheKey = () => "kaisar-grass-shell";
  return { base, shell, uniforms };
}
