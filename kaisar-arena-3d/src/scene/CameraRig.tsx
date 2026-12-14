import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";

// Анимация идёт по реальному времени даже на медленных устройствах
gsap.ticker.lagSmoothing(0);
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import { store, type AppState } from "../lib/store";
import type { Seat } from "../data/types";
import { SHELL, type SectorLayout, type StadiumLayout } from "./layout";

type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const OVERVIEW = { pos: v3(175, 120, 205), target: v3(0, 4, 0) };
/** Безопасный объём над полем внутри проёма крыши */
const SAFE = { x: 56, z: 36, roof: 24 };
const SKY_Y = 95;

interface Pose { pos: V; target: V; ladder: V[] }

function sectorPose(s: SectorLayout): Pose {
  const pos = s.frontCenter.clone().addScaledVector(s.d, -46);
  pos.y = 25;
  pos.x = THREE.MathUtils.clamp(pos.x, -SAFE.x + 4, SAFE.x - 4);
  pos.z = THREE.MathUtils.clamp(pos.z, -SAFE.z + 4, SAFE.z - 4);
  return { pos, target: s.center.clone(), ladder: [pos, pos.clone().setY(SKY_Y)] };
}

function seatPose(seat: Seat, s: SectorLayout): Pose {
  const eye = v3(...seat.eye);
  // взгляд: вперёд-перпендикулярно трибуне, с наклоном к центру поля
  const straight = eye.clone().addScaledVector(s.d, -38).setY(0);
  const target = straight.lerp(v3(0, 0, 0), 0.45);
  target.y = 0.5;
  const front = s.frontCenter.clone().addScaledVector(s.d, -5);
  front.addScaledVector(s.t, (eye.clone().sub(s.frontCenter).dot(s.t)) * 0.8);
  front.y = s.geom.firstRowHeight + 3;
  const sp = sectorPose(s);
  return { pos: eye, target, ladder: [eye, front, ...sp.ladder] };
}

/** На узком (вертикальном) экране общий вид отодвигается, чтобы стадион помещался целиком */
let ASPECT = 1.6;
const overviewPos = () => OVERVIEW.pos.clone().multiplyScalar(THREE.MathUtils.clamp(0.95 / ASPECT, 1, 2.1));

function overviewPose(pos = overviewPos(), target = OVERVIEW.target): Pose {
  return { pos, target, ladder: [pos, pos.clone().setY(Math.max(pos.y, SKY_Y))] };
}

function poseFor(st: Pick<AppState, "mode" | "sectorId" | "seatId">, layout: StadiumLayout, live?: { pos: V; target: V }): Pose {
  const s = st.sectorId ? layout.byId.get(st.sectorId) : undefined;
  if (st.mode === "seat" && st.seatId && s) {
    const seat = layout.seatById.get(st.seatId);
    if (seat) return seatPose(seat, s);
  }
  if (st.mode !== "overview" && s) return sectorPose(s);
  return live ? overviewPose(live.pos, live.target) : overviewPose();
}

/** Маршрут без прохода сквозь геометрию: «лестница» вверх из точки A, затем вниз в точку B. */
function route(a: Pose, b: Pose, from: V): V[] {
  const la = [from, ...a.ladder.slice(1)];
  const lb = b.ladder;
  let ia = la.length - 1, ib = lb.length - 1;
  while (ia > 0 && ib > 0 && la[ia].distanceTo(lb[ib]) < 0.5 && la[ia - 1].distanceTo(lb[ib - 1]) < 0.5) {
    ia--;
    ib--;
  }
  const pts = [...la.slice(0, ia + 1)];
  if (la[ia].distanceTo(lb[ib]) < 0.5) ib--;
  for (let k = ib; k >= 0; k--) pts.push(lb[k]);
  // убрать дубли
  return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 0.3);
}

export function CameraRig({ layout }: { layout: StadiumLayout }) {
  const controls = useRef<OrbitImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const flight = useRef<{ curve: THREE.CatmullRomCurve3; t0: V; t1: V; p: { u: number } } | null>(null);
  const current = useRef<Pose>(overviewPose());
  const look = useRef(new THREE.Vector3());
  const tween = useRef<gsap.core.Tween | null>(null);

  const configure = (mode: AppState["mode"], pose: Pose, s?: SectorLayout) => {
    const c = controls.current;
    if (!c) return;
    c.minAzimuthAngle = -Infinity;
    c.maxAzimuthAngle = Infinity;
    c.enablePan = false;
    c.enableZoom = true;
    c.rotateSpeed = 0.6;
    c.zoomSpeed = 0.9;
    if (mode === "overview") {
      c.target.copy(pose.target);
      c.minDistance = 125;
      c.maxDistance = 720;
      c.minPolarAngle = 0.12;
      c.maxPolarAngle = 1.42;
    } else if (mode === "sector" && s) {
      c.target.copy(pose.target);
      c.minDistance = 10;
      c.maxDistance = 70;
      c.minPolarAngle = 0.35;
      c.maxPolarAngle = 1.5;
      const az = Math.atan2(-s.d.x, -s.d.z);
      c.minAzimuthAngle = az - 0.85;
      c.maxAzimuthAngle = az + 0.85;
    } else if (mode === "seat" && s) {
      // осмотр с места: камера стоит, крутится только взгляд
      const dir = pose.target.clone().sub(pose.pos).normalize();
      c.target.copy(pose.pos).addScaledVector(dir, 0.01);
      c.minDistance = c.maxDistance = 0.01;
      c.enableZoom = false;
      c.rotateSpeed = -0.35;
      c.minPolarAngle = 0.7;
      c.maxPolarAngle = 2.25;
      // здесь смещение «камера − цель» направлено от поля, т.е. вдоль d
      const az = Math.atan2(s.d.x, s.d.z);
      c.minAzimuthAngle = az - 1.5;
      c.maxAzimuthAngle = az + 1.5;
    }
    c.update();
  };

  const fly = (to: Pose, onDone: () => void, fromPos?: V, fromTarget?: V) => {
    const pts = route(current.current, to, fromPos ?? camera.position.clone());
    if (pts.length < 2) pts.push(to.pos.clone());
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
    const len = curve.getLength();
    const t0 = fromTarget ?? (controls.current ? controls.current.target.clone() : OVERVIEW.target.clone());
    const p = { u: 0 };
    flight.current = { curve, t0, t1: to.target.clone(), p };
    store.set({ flying: true });
    if (controls.current) controls.current.enabled = false;
    tween.current?.kill();
    tween.current = gsap.to(p, {
      u: 1,
      duration: THREE.MathUtils.clamp(len / 85, 1.3, 3.8),
      ease: "power2.inOut",
      onComplete: () => {
        flight.current = null;
        camera.position.copy(to.pos);
        current.current = to;
        if (controls.current) controls.current.enabled = true;
        onDone();
        store.set({ flying: false });
      },
    });
  };

  // реакция на смену режима/сектора/места
  useEffect(() => {
    let prev = store.get();
    const run = () => {
      const st = store.get();
      if (st.mode === prev.mode && st.sectorId === prev.sectorId && st.seatId === prev.seatId) {
        prev = st;
        return;
      }
      prev = st;
      const s = st.sectorId ? layout.byId.get(st.sectorId) : undefined;
      const to = poseFor(st, layout);
      fly(to, () => configure(st.mode, to, s));
    };
    return store.subscribe(run);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // кинематографичный пролёт при загрузке
  const ready = useRef(false);
  useEffect(() => {
    return store.subscribe(() => {
      if (store.get().ready && !ready.current) {
        ready.current = true;
        ASPECT = camera.aspect;
        const to = overviewPose();
        // Облёт: начинаем высоко за стадионом, по спирали опускаемся к фасаду и поднимаемся в общий вид
        const thF = Math.atan2(to.pos.z, to.pos.x), rF = Math.hypot(to.pos.x, to.pos.z), hF = to.pos.y;
        const pts: V[] = [];
        const K = 10;
        for (let k = 0; k <= K; k++) {
          const u = k / K;
          const th = thF + Math.PI * 1.3 * (1 - u);
          const r = rF * (2.3 - 1.55 * Math.sin(Math.min(u / 0.62, 1) * Math.PI * 0.5)) + rF * 0.25 * Math.max(0, (u - 0.62) / 0.38) ** 1.5;
          const h = hF * (2.6 - 2.2 * Math.sin(Math.min(u / 0.62, 1) * Math.PI * 0.5)) + hF * 0.6 * Math.max(0, (u - 0.62) / 0.38) ** 1.2;
          pts.push(v3(Math.cos(th) * r, Math.max(h, 34), Math.sin(th) * r));
        }
        pts[K] = to.pos.clone();
        camera.position.copy(pts[0]);
        current.current = overviewPose(pts[0], OVERVIEW.target);
        const p = { u: 0 };
        const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
        flight.current = { curve, t0: v3(0, 8, 0), t1: OVERVIEW.target.clone(), p };
        if (controls.current) controls.current.enabled = false;
        store.set({ flying: true });
        tween.current?.kill();
        // касание или колесо мыши во время облёта — ускорить его
        const hurry = () => tween.current?.timeScale(3.5);
        window.addEventListener("pointerdown", hurry, { once: true });
        window.addEventListener("wheel", hurry, { once: true });
        tween.current = gsap.to(p, {
          u: 1,
          duration: 8.5,
          ease: "sine.inOut",
          onComplete: () => {
            flight.current = null;
            current.current = to;
            if (controls.current) controls.current.enabled = true;
            configure("overview", to);
            store.set({ flying: false });
          },
        });
      }
    });
  }); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (import.meta.env.DEV || location.search.includes("debug")) Object.assign(window as unknown as Record<string, unknown>, { __kaisarCam: { camera, controls }, __kaisarGL: gl });
  }, [camera, gl]);

  useFrame(() => {
    ASPECT = camera.aspect;
    const f = flight.current;
    if (f) {
      f.curve.getPointAt(f.p.u, camera.position);
      look.current.lerpVectors(f.t0, f.t1, f.p.u);
      camera.lookAt(look.current);
      if (controls.current) controls.current.target.copy(look.current);
      return;
    }
    // ограничители: камера не заходит в трибуны и под крышу
    const st = store.get();
    const p = camera.position;
    if (st.mode === "sector" && p.y < SAFE.roof) {
      p.x = THREE.MathUtils.clamp(p.x, -SAFE.x, SAFE.x);
      p.z = THREE.MathUtils.clamp(p.z, -SAFE.z, SAFE.z);
    }
    if (st.mode === "overview" && p.y < SAFE.roof + 4) {
      const k = (p.x / (SHELL.a + 12)) ** 2 + (p.z / (SHELL.b + 12)) ** 2;
      if (k < 1) {
        const y = p.y;
        p.multiplyScalar(1 / Math.sqrt(k)).setY(y);
      }
    }
    if (st.mode === "overview") current.current = overviewPose(p.clone(), controls.current?.target.clone() ?? OVERVIEW.target);
    else if (st.mode === "sector" && current.current.ladder.length === 2) {
      current.current = { ...current.current, ladder: [p.clone(), p.clone().setY(SKY_Y)] };
    }
  });

  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} target={OVERVIEW.target.toArray()} />;
}
