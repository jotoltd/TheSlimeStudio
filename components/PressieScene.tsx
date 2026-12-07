"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";

export type PressieSceneHandle = {
  // Plays the lid-pop unwrap animation; resolves when it finishes.
  unwrap: (index: number) => Promise<void>;
  // Confetti (win) or dust poof (lose) at the present's position.
  celebrate: (index: number, won: boolean) => void;
};

type Props = {
  interactive: boolean;
  dimmed: boolean;
  activeIndex: number | null;
  onPick: (index: number) => void;
};

const COUNT = 14;
const COLORS = [0xd64545, 0x2e8b57, 0xd4a017, 0x4a7fc1, 0x8e44ad, 0xe67e22, 0xc2185b, 0x00838f];
const RIBBON = 0xfff6e0;

// Deterministic scatter so the pile looks handmade but stable.
const rand = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
const LAYOUT = Array.from({ length: COUNT }, (_, i) => ({
  x: rand(i + 1) * 5.2 - 2.6,
  z: rand(i + 40) * 3.4 - 1.7,
  depth: (i * 37) % 10 / 10, // 0 back … 1 front — used for y-sort-ish placement
  rot: ((i * 47) % 60) - 30,
  s: 0.85 + ((i * 13) % 30) / 100,
  c: COLORS[i % COLORS.length],
}));

type PresentRig = {
  group: THREE.Group;
  lid: THREE.Mesh;
  body: THREE.Mesh;
  baseY: number;
  baseRotY: number;
  phase: number;
  index: number;
};

type Burst = {
  points: THREE.Points;
  vel: Float32Array;
  life: number;
  maxLife: number;
};

function shade(hex: number, amt: number) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color(0xffffff), amt);
  return c;
}

function buildPresent(color: number, layout: (typeof LAYOUT)[number]): { rig: PresentRig; meshes: THREE.Mesh[] } {
  const g = new THREE.Group();
  const s = layout.s;
  const meshes: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05 });
  const lidMat = new THREE.MeshStandardMaterial({ color: shade(color, 0.25), roughness: 0.55, metalness: 0.05, transparent: true });
  const ribMat = new THREE.MeshStandardMaterial({ color: RIBBON, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.95), bodyMat);
  body.position.y = 0.36;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  meshes.push(body);

  // Ribbon strips proud of the body faces.
  const ribV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.99), ribMat);
  ribV.position.y = 0.37;
  ribV.castShadow = true;
  const ribH = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.74, 0.16), ribMat);
  ribH.position.y = 0.37;
  ribH.castShadow = true;
  g.add(ribV, ribH);
  meshes.push(ribV, ribH);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 1.08), lidMat);
  lid.position.y = 0.84;
  lid.castShadow = true;
  g.add(lid);
  meshes.push(lid);

  // Bow: two angled cones + knot.
  const bowMat = new THREE.MeshStandardMaterial({ color: RIBBON, roughness: 0.6 });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), bowMat);
  knot.position.y = 1.0;
  knot.castShadow = true;
  const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 8), bowMat);
  wingL.position.set(-0.09, 1.02, 0);
  wingL.rotation.z = 0.7;
  const wingR = wingL.clone();
  wingR.position.x = 0.09;
  wingR.rotation.z = -0.7;
  g.add(knot, wingL, wingR);
  meshes.push(knot, wingL, wingR);

  // Slight sink into the "snow" for presents behind.
  const baseY = -layout.depth * 0.12;
  g.position.set(layout.x, baseY, layout.z);
  g.rotation.y = (layout.rot * Math.PI) / 180;
  g.scale.setScalar(s);

  return {
    rig: {
      group: g,
      lid,
      body,
      baseY,
      baseRotY: g.rotation.y,
      phase: layout.x * 1.7 + layout.z * 2.3,
      index: LAYOUT.indexOf(layout),
    },
    meshes,
  };
}

const PressieScene = forwardRef<PressieSceneHandle, Props>(function PressieScene(
  { interactive, dimmed, activeIndex, onPick },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const interactiveRef = useRef(interactive);
  const dimmedRef = useRef(dimmed);
  const busyRef = useRef(false);
  const onPickRef = useRef(onPick);
  interactiveRef.current = interactive;
  dimmedRef.current = dimmed;
  onPickRef.current = onPick;

  const apiRef = useRef<{
    unwrap: (i: number) => Promise<void>;
    celebrate: (i: number, won: boolean) => void;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    unwrap: (i) => apiRef.current?.unwrap(i) ?? Promise.resolve(),
    celebrate: (i, won) => apiRef.current?.celebrate(i, won),
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(0, 3.1, 8.2);
    camera.lookAt(0, 0.4, 0);

    // Lighting — warm studio look.
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x33415c, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -6; key.shadow.camera.right = 6;
    key.shadow.camera.top = 6; key.shadow.camera.bottom = -6;
    key.shadow.camera.updateProjectionMatrix();
    scene.add(key);
    const rim = new THREE.PointLight(0xffb3d9, 12, 20);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // Invisible shadow-catcher so presents sit on something.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.ShadowMaterial({ opacity: 0.22 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.62;
    ground.receiveShadow = true;
    scene.add(ground);

    // Presents.
    const rigs: PresentRig[] = [];
    const pickables: THREE.Object3D[] = [];
    LAYOUT.forEach((l, i) => {
      const { rig, meshes } = buildPresent(l.c, l);
      rig.index = i;
      rig.group.userData.index = i;
      scene.add(rig.group);
      rigs.push(rig);
      pickables.push(...meshes);
    });

    // Falling snow.
    const SNOW = 260;
    const snowGeo = new THREE.BufferGeometry();
    const snowPos = new Float32Array(SNOW * 3);
    const snowVel = new Float32Array(SNOW);
    for (let i = 0; i < SNOW; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 16;
      snowPos[i * 3 + 1] = Math.random() * 8;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
      snowVel[i] = 0.4 + Math.random() * 0.8;
    }
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
    const snow = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.85 })
    );
    scene.add(snow);

    // Bursts pool.
    const bursts: Burst[] = [];

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0, downY = 0;

    function castAt(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (!hits.length) return;
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && obj.userData.index === undefined) obj = obj.parent;
      const idx = obj?.userData.index;
      if (typeof idx === "number" && interactiveRef.current && !dimmedRef.current && !busyRef.current) {
        onPickRef.current(idx);
      }
    }

    const onPointerDown = (e: PointerEvent) => { downX = e.clientX; downY = e.clientY; };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
      castAt(e.clientX, e.clientY);
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // Gentle parallax.
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      gsap.to(camera.position, { x: nx * 0.5, y: 3.1 - ny * 0.35, duration: 0.8, ease: "power2.out" });
    };
    window.addEventListener("pointermove", onMove);

    function resize() {
      const parent = renderer.domElement.parentElement;
      const w = parent?.clientWidth || 0, h = parent?.clientHeight || 0;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // Idle sway.
      for (const r of rigs) {
        r.group.rotation.y = r.baseRotY + Math.sin(t * 0.6 + r.phase) * 0.22;
        r.group.position.y = r.baseY + Math.sin(t * 1.4 + r.phase) * 0.035;
      }

      // Snow fall.
      const pos = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < SNOW; i++) {
        let y = pos.getY(i) - snowVel[i] * dt;
        if (y < -0.6) {
          y = 8;
          pos.setX(i, (Math.random() - 0.5) * 16);
        }
        pos.setY(i, y);
      }
      pos.needsUpdate = true;

      // Bursts.
      for (let bi = bursts.length - 1; bi >= 0; bi--) {
        const b = bursts[bi];
        b.life += dt;
        const arr = (b.points.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
        for (let i = 0; i < b.vel.length / 3; i++) {
          b.vel[i * 3 + 1] -= 5.5 * dt;
          arr[i * 3] += b.vel[i * 3] * dt;
          arr[i * 3 + 1] += b.vel[i * 3 + 1] * dt;
          arr[i * 3 + 2] += b.vel[i * 3 + 2] * dt;
        }
        (b.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        const mat = b.points.material as THREE.PointsMaterial;
        mat.opacity = Math.max(0, 1 - b.life / b.maxLife);
        if (b.life >= b.maxLife) {
          scene.remove(b.points);
          b.points.geometry.dispose();
          mat.dispose();
          bursts.splice(bi, 1);
        }
      }

      renderer.render(scene, camera);
    };
    tick();

    // --- API ---
    apiRef.current = {
      unwrap(index) {
        const rig = rigs[index];
        if (!rig) return Promise.resolve();
        busyRef.current = true;
        return new Promise<void>((resolve) => {
          const lid = rig.lid;
          const tl = gsap.timeline({
            onComplete: () => { busyRef.current = false; resolve(); },
          });
          tl.to(rig.group.position, { y: rig.baseY + 0.55, duration: 0.16, ease: "power2.out" })
            .to(rig.group.rotation, { z: 0.28, duration: 0.16, ease: "power2.out" }, "<")
            .to(rig.group.position, { y: rig.baseY, duration: 0.22, ease: "bounce.out" })
            .to(rig.group.rotation, { z: 0, duration: 0.22 }, "<")
            .to(lid.position, { y: 2.4, x: 0.5, rotation: 1.4, opacity: 0, duration: 0.9, ease: "power2.out" }, "-=0.05")
            .to(rig.body.scale, { y: 0.88, duration: 0.25, yoyo: true, repeat: 1, ease: "power2.inOut" }, "-=0.5");
        });
      },
      celebrate(index, won) {
        const rig = rigs[index];
        if (!rig) return;
        const N = won ? 130 : 60;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(N * 3);
        const vel = new Float32Array(N * 3);
        const origin = new THREE.Vector3();
        rig.lid.getWorldPosition(origin);
        origin.y = Math.max(origin.y, rig.group.position.y + 0.9);
        for (let i = 0; i < N; i++) {
          positions[i * 3] = origin.x;
          positions[i * 3 + 1] = origin.y;
          positions[i * 3 + 2] = origin.z;
          const a = Math.random() * Math.PI * 2;
          const sp = won ? 1.6 + Math.random() * 2.6 : 0.7 + Math.random() * 1.1;
          vel[i * 3] = Math.cos(a) * sp;
          vel[i * 3 + 1] = 1.8 + Math.random() * (won ? 3.2 : 1.4);
          vel[i * 3 + 2] = Math.sin(a) * sp;
        }
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const palette = won
          ? [0xffd54f, 0xff2d78, 0x64d8ec, 0xabf7dc, 0xffffff]
          : [0xb9b9c9, 0x8a8a9e, 0xd9d9e6];
        const cols = new Float32Array(N * 3);
        const c = new THREE.Color();
        for (let i = 0; i < N; i++) {
          c.setHex(palette[i % palette.length]);
          cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
        }
        geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
        const mat = new THREE.PointsMaterial({
          size: won ? 0.11 : 0.09,
          vertexColors: true,
          transparent: true,
          opacity: 1,
          depthWrite: false,
        });
        const points = new THREE.Points(geo, mat);
        scene.add(points);
        bursts.push({ points, vel, life: 0, maxLife: won ? 1.6 : 1.1 });

        // Body pop + a flash of gold light on a win.
        gsap.fromTo(
          rig.body.scale,
          { x: 1, y: 0.88, z: 1 },
          { x: won ? 1.15 : 0.95, y: won ? 1.15 : 0.8, z: won ? 1.15 : 0.95, duration: 0.3, yoyo: true, repeat: 1, ease: "power2.out" }
        );
        if (won) {
          const flash = new THREE.PointLight(0xffd54f, 60, 8);
          flash.position.copy(origin);
          scene.add(flash);
          gsap.to(flash, { intensity: 0, duration: 0.9, onComplete: () => { scene.remove(flash); } });
        }
      },
    };

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      gsap.killTweensOf(camera.position);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else if (mat) mat.dispose();
      });
      renderer.dispose();
      container.removeChild(renderer.domElement);
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    // DOM fallback — same look, no WebGL.
    return (
      <div className="relative h-[340px] md:h-[400px] rounded-[28px] bg-gradient-to-b from-emerald-50 to-red-50 border-4 border-dashed border-red-200/70 overflow-hidden">
        {LAYOUT.map((l, i) => (
          <button
            key={i}
            onClick={() => onPick(i)}
            disabled={!interactive || dimmed}
            className={`absolute w-14 h-14 md:w-16 md:h-16 rounded-2xl shadow-lg ${interactive && !dimmed ? "hover:scale-110 cursor-pointer" : "opacity-40 saturate-50 cursor-default"} ${activeIndex === i ? "animate-bounce" : ""}`}
            style={{
              left: `${((l.x + 2.6) / 5.2) * 80 + 8}%`,
              top: `${50 + l.z * 18}%`,
              transform: `rotate(${l.rot}deg) scale(${l.s})`,
              background: `linear-gradient(180deg, #${l.c.toString(16).padStart(6, "0")} 0%, #${l.c.toString(16).padStart(6, "0")}cc 30%, #${l.c.toString(16).padStart(6, "0")} 100%)`,
            }}
          >
            <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-white/85 rounded" />
            <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] bg-white/85 rounded" />
            <span className="absolute -top-2.5 text-lg leading-none">🎀</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[340px] md:h-[420px] rounded-[28px] overflow-hidden border-4 border-dashed border-red-200/70 bg-gradient-to-b from-emerald-50 to-red-50 transition-opacity duration-500"
      style={{ opacity: dimmed ? 0.55 : 1 }}
    />
  );
});

export default PressieScene;
