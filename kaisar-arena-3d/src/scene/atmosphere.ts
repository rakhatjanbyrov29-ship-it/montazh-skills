/**
 * Атмосфера: купол с облаками (шейдер, плывут медленно) и объёмные лучи прожекторов.
 */
import * as THREE from "three";

export const CLOUDS = {
  uniforms: {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.3).normalize() },
    uLit: { value: new THREE.Color("#ffffff") },
    uShade: { value: new THREE.Color("#a9b6c6") },
    uOpacity: { value: 0.9 },
    uCover: { value: 0.5 },
  },
};

export function cloudMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: CLOUDS.uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity, uCover;
      uniform vec3 uSunDir, uLit, uShade;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 6; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.0) discard;
        // проекция на «потолок» облаков: у горизонта облака сжимаются, как в реальном небе
        vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.0015);
        float n = fbm(uv);
        float detail = fbm(uv * 3.1 + 7.0);
        float shape = smoothstep(uCover, uCover + 0.22, n * 0.8 + detail * 0.28);
        if (shape < 0.003) discard;
        // освещение: тонкие края светлее, плотные середины темнее, кайма у солнца
        float thick = smoothstep(uCover, uCover + 0.5, n);
        float sun = pow(max(dot(d, uSunDir), 0.0), 6.0);
        vec3 col = mix(uLit, uShade, thick * 0.75);
        col += uLit * sun * (1.0 - thick) * 0.9;
        float horizon = smoothstep(0.0, 0.16, d.y);
        gl_FragColor = vec4(col, shape * uOpacity * horizon);
      }`,
  });
}

/** Лучи прожекторов: мягкие конусы с аддитивным смешиванием, видны в вечерней и ночной дымке. */
export const BEAMS = { uniforms: { uI: { value: 0 } } };

export function beamGeometry() {
  const g = new THREE.ConeGeometry(1, 1, 24, 1, true);
  g.translate(0, -0.5, 0);
  g.rotateX(-Math.PI / 2); // вершина в нуле, основание на +z
  return g;
}

export function beamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: BEAMS.uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vN, vV;
      void main() {
        vAlong = 1.0 - uv.y;
        mat4 m = modelMatrix * instanceMatrix;
        vec4 wp = m * vec4(position, 1.0);
        vN = normalize(mat3(m) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uI;
      varying float vAlong;
      varying vec3 vN, vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float fall = pow(1.0 - vAlong, 1.4) * smoothstep(0.0, 0.06, vAlong);
        // лучи видны только снаружи и сверху: изнутри чаши десятки конусов складываются в пелену
        float outside = smoothstep(90.0, 170.0, length(cameraPosition));
        float a = uI * edge * fall * outside;
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * a, 1.0);
      }`,
  });
}
