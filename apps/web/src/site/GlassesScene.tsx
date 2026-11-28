// The 3D half of the home "glasses" tour. Lazy-loaded (three + fiber stay out of the main bundle).
// Everything is modelled in code: generic camera glasses, a drawn drywall panel, a fingertip, and the
// use-case panels painted from the same SVG vignettes the phone list shows.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { BEYOND, N_ALL, STATIONS } from './glasses-data';

export type TourStore = { s: number };
export type SceneMode = 'tour' | 'idle' | 'still';

const at = (key: string) => STATIONS.findIndex((st) => st.key === key);
const I = {
  wear: at('wear'),
  devices: at('devices'),
  look: at('look'),
  say: at('say'),
  draft: at('draft'),
  cloud: at('cloud'),
  trades: at('trades'),
  beyond: at(BEYOND[0].key),
};

const C = {
  graphite: '#1F1C19',
  frame: '#24211e',
  tape: '#6CB2EC',
  tapeInk: '#1A57AD',
  primer: '#F6F3EE',
};

/* ---------- math helpers ---------- */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 before a, rises to 1 by b, holds, falls to 0 between c and d. */
const band = (v: number, a: number, b: number, c: number, d: number) => smooth(a, b, v) * (1 - smooth(c, d, v));
/** Station value with holds: moves only in the middle of each step. */
const settle = (s: number) => {
  const i = Math.floor(s);
  return i + smooth(0.22, 0.78, s - i);
};

/* Glasses poses per station: [x as a fraction of half the view width, y, z, rx, ry, rz, scale]. */
type Pose = [number, number, number, number, number, number, number];
const PRE: Pose = [1.75, 0.6, -0.6, 0.25, -2.1, 0.35, 1.2];
function poseFor(i: number): Pose {
  if (i < 0) return PRE;
  if (i === I.wear) return [0.1, 0.0, 0.3, 0.16, -0.68, 0.02, 0.86];
  if (i === I.devices) return [0.24, 0.5, 0.1, 0.18, -0.3, 0.02, 0.64];
  if (i === I.look) return [0.18, 0.12, 0.55, 0.06, 0.72, 0, 0.62];
  if (i === I.say) return [0.16, 0.2, 0.55, 0.04, 0.56, -0.03, 0.62];
  if (i === I.draft) return [-0.02, 0.22, 0.2, 0.12, -0.28, 0.02, 0.62];
  if (i === I.cloud) return [-0.04, 0.02, 0.2, 0.2, -0.42, -0.02, 0.62];
  if (i === I.trades) return [0.06, 0.55, 0, 0.26, 0.26, 0, 0.64];
  const k = Math.min(i, N_ALL - 1) - I.beyond;
  return [0.2, 0.98, 0.5, 0.42, k % 2 ? 0.3 : -0.24, k % 2 ? -0.04 : 0.04, 0.5];
}
const PANEL_TILT = -0.62;
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

/* ---------- geometry ---------- */
/** Squircle-ish lens outline, a little wider at the brow. */
function lensPoints(a: number, b: number, n = 64, cy = 0): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const e = 2 / 4.2;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    let x = a * Math.sign(c) * Math.pow(Math.abs(c), e);
    const y = b * Math.sign(s) * Math.pow(Math.abs(s), s > 0 ? e : 0.78);
    x *= 1 + 0.07 * (y / b);
    pts.push(new THREE.Vector2(x, y + cy));
  }
  return pts;
}

const LENS_A = 0.58;
const LENS_B = 0.4;
const RIM = 0.058;
const LENS_X = 0.7;
const DEPTH = 0.09;
const HALF_W = LENS_X + LENS_A + RIM + 0.06;

function useGlassesGeometry() {
  return useMemo(() => {
    const outer = new THREE.Shape(lensPoints(LENS_A + RIM, LENS_B + RIM + 0.012, 72, 0.016));
    const hole = new THREE.Path(lensPoints(LENS_A, LENS_B, 72).reverse());
    outer.holes.push(hole);
    const rim = new THREE.ExtrudeGeometry(outer, {
      depth: DEPTH,
      bevelEnabled: true,
      bevelSize: 0.018,
      bevelThickness: 0.02,
      bevelSegments: 4,
      curveSegments: 12,
    });
    rim.translate(0, 0, -DEPTH / 2);
    rim.computeVertexNormals();

    const lensShape = new THREE.Shape(lensPoints(LENS_A + 0.004, LENS_B + 0.004, 72));
    const lens = new THREE.ShapeGeometry(lensShape, 12);
    const pos = lens.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) / LENS_A;
      const y = pos.getY(i) / LENS_B;
      pos.setZ(i, 0.03 - 0.05 * (x * x + y * y * 0.5));
    }
    lens.computeVertexNormals();

    const bridge = new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.16, 0.2, 0.01), new THREE.Vector3(0, 0.3, 0.03), new THREE.Vector3(0.16, 0.2, 0.01)),
      24,
      0.042,
      12,
    );

    // Temple: side profile, then extruded for thickness. Straight, then bends down behind the ear.
    const N = 40;
    const top: THREE.Vector2[] = [];
    const bot: THREE.Vector2[] = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const len = 2.45;
      let x = u * len;
      let y = -0.02 * u;
      if (u > 0.72) {
        const k = (u - 0.72) / 0.28;
        x = 0.72 * len + Math.sin(k * 1.1) * 0.62;
        y = -0.0144 - (1 - Math.cos(k * 1.1)) * 0.62;
      }
      const h = 0.07 - 0.035 * u;
      // Normal of the centreline (approximate with neighbours later); use vertical offset rotated by slope.
      const k2 = u > 0.72 ? ((u - 0.72) / 0.28) * 1.1 : 0;
      const nx = -Math.sin(k2);
      const ny = Math.cos(k2);
      top.push(new THREE.Vector2(x + nx * h, y + ny * h));
      bot.push(new THREE.Vector2(x - nx * h, y - ny * h));
    }
    const templeShape = new THREE.Shape([...top, ...bot.reverse()]);
    const temple = new THREE.ExtrudeGeometry(templeShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelSize: 0.014,
      bevelThickness: 0.014,
      bevelSegments: 3,
      curveSegments: 8,
    });
    temple.translate(0, 0, -0.02);
    const endPiece = new RoundedBoxGeometry(0.16, 0.22, 0.34, 4, 0.05);
    const pod = new RoundedBoxGeometry(0.075, 0.17, 0.95, 4, 0.034);
    return { rim, lens, bridge, temple, endPiece, pod };
  }, []);
}

/* ---------- canvas textures ---------- */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function rnd(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Primed drywall with an outlet and a hairline crack above it (graphite, never red: the cloud has not checked it). */
function wallTexture() {
  return canvasTex(512, 640, (g) => {
    g.fillStyle = '#F1ECE5';
    g.fillRect(0, 0, 512, 640);
    const r = rnd(7);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(95,90,85,${0.03 + r() * 0.05})`;
      g.fillRect(r() * 512, r() * 640, 1.4, 1.4);
    }
    // taped joint
    g.fillStyle = 'rgba(213,208,202,0.35)';
    g.fillRect(118, 0, 26, 640);
    g.strokeStyle = '#D5D0CA';
    g.lineWidth = 4;
    g.strokeRect(2, 2, 508, 636);
    // skirting
    g.fillStyle = '#FDFBF9';
    g.fillRect(0, 590, 512, 50);
    g.strokeStyle = '#D5D0CA';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 590);
    g.lineTo(512, 590);
    g.stroke();
    // outlet
    g.fillStyle = 'rgba(31,28,25,0.08)';
    g.fillRect(262, 446, 84, 120);
    g.fillStyle = '#FDFBF9';
    g.strokeStyle = '#8E8780';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(256, 440, 84, 120, 8);
    g.fill();
    g.stroke();
    g.fillStyle = '#5F5A55';
    for (const y of [470, 516]) {
      g.fillRect(282, y, 6, 16);
      g.fillRect(308, y, 6, 16);
      g.beginPath();
      g.arc(298, y + 26, 3, 0, Math.PI * 2);
      g.fill();
    }
    // hairline crack
    g.strokeStyle = '#3d3934';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const crack = [
      [210, 250],
      [236, 268],
      [244, 290],
      [270, 302],
      [281, 330],
      [300, 344],
      [306, 372],
      [322, 392],
      [318, 420],
    ];
    g.lineWidth = 2.6;
    g.beginPath();
    crack.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(270, 302);
    g.lineTo(296, 296);
    g.lineTo(312, 304);
    g.moveTo(300, 344);
    g.lineTo(284, 362);
    g.stroke();
  });
}

/** Blue painter's tape with torn ends and a graphite check: the Snagproof mark. */
function tapeTexture() {
  return canvasTex(256, 96, (g) => {
    g.clearRect(0, 0, 256, 96);
    g.fillStyle = '#6CB2EC';
    g.beginPath();
    const teeth = [8, 2, 9, 1, 8, 3, 9, 2, 8];
    g.moveTo(14, 4);
    g.lineTo(242, 4);
    teeth.forEach((d, i) => g.lineTo(242 + d - 4, 4 + ((i + 1) * 88) / teeth.length));
    g.lineTo(14, 92);
    teeth.forEach((d, i) => g.lineTo(14 - d + 4, 92 - ((i + 1) * 88) / teeth.length));
    g.closePath();
    g.fill();
    g.strokeStyle = '#1F1C19';
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(96, 50);
    g.lineTo(118, 70);
    g.lineTo(158, 26);
    g.stroke();
  });
}

function svgTexture(svg: string, onLoad: () => void) {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 672;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#FDFBF9';
    g.fillRect(0, 0, c.width, c.height);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const img = new Image();
  img.onload = () => {
    g?.drawImage(img, 0, 0, c.width, c.height);
    if (g) {
      g.strokeStyle = '#1F1C19';
      g.lineWidth = 6;
      g.strokeRect(3, 3, c.width - 6, c.height - 6);
    }
    t.needsUpdate = true;
    onLoad();
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return t;
}

/* ---------- the glasses ---------- */
function Glasses({ lensRef, waveRef, ringRef }: { lensRef: RefObject<THREE.Mesh | null>; waveRef: RefObject<THREE.InstancedMesh | null>; ringRef: RefObject<THREE.MeshStandardMaterial | null> }) {
  const geo = useGlassesGeometry();
  const tape = useMemo(tapeTexture, []);
  const frameMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: C.frame,
        roughness: 0.34,
        metalness: 0.05,
        clearcoat: 0.55,
        clearcoatRoughness: 0.2,
        envMapIntensity: 0.75,
      }),
    [],
  );
  const lensMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#33414d',
        roughness: 0.02,
        metalness: 0.2,
        transparent: true,
        opacity: 0.17,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        envMapIntensity: 2.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b9b4ad', metalness: 1, roughness: 0.25 }), []);
  const glassBlack = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#0b0a09', roughness: 0.05, clearcoat: 1, envMapIntensity: 2 }), []);
  const hingeY = 0.2;
  const endX = HALF_W - 0.02;

  return (
    <group>
      {/* front */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * LENS_X, 0, 0]}>
          <mesh geometry={geo.rim} material={frameMat} castShadow />
          <mesh geometry={geo.lens} material={lensMat} renderOrder={2} />
        </group>
      ))}
      <mesh geometry={geo.bridge} material={frameMat} />
      {/* nose pads */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.17, -0.12, -0.08]} rotation={[0.3, side * 0.5, 0]} material={lensMat}>
          <sphereGeometry args={[0.04, 16, 12]} />
        </mesh>
      ))}
      {/* end pieces */}
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={geo.endPiece} position={[side * endX, hingeY, -0.1]} material={frameMat} />
      ))}
      {/* camera on the wearer's left hinge, ring light around it */}
      <group position={[endX, hingeY + 0.01, 0.075]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={metal}>
          <cylinderGeometry args={[0.052, 0.052, 0.012, 32]} />
        </mesh>
        <mesh ref={lensRef} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.006]} material={glassBlack}>
          <cylinderGeometry args={[0.036, 0.04, 0.012, 32]} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <circleGeometry args={[0.012, 20]} />
          <meshStandardMaterial color="#26384a" roughness={0.1} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.004]}>
          <torusGeometry args={[0.066, 0.008, 12, 48]} />
          <meshStandardMaterial ref={ringRef} color={C.tape} emissive={C.tape} emissiveIntensity={0.9} />
        </mesh>
      </group>
      {/* small mic port on the other end piece */}
      <mesh position={[-endX, hingeY + 0.06, 0.075]} rotation={[Math.PI / 2, 0, 0]} material={glassBlack}>
        <cylinderGeometry args={[0.012, 0.012, 0.01, 16]} />
      </mesh>
      {/* hinges + temples */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (endX + 0.035), hingeY, -0.24]} rotation={[0, side * 0.06, 0]}>
          <mesh material={metal} position={[side * -0.02, 0, -0.02]}>
            <cylinderGeometry args={[0.022, 0.022, 0.16, 16]} />
          </mesh>
          <group rotation={[0, Math.PI / 2, 0]}>
            <mesh geometry={geo.temple} material={frameMat} />
          </group>
          {side === 1 ? (
            <>
              {/* thicker pod on the camera side, with the tape mark */}
              <mesh geometry={geo.pod} position={[0.004, -0.004, -0.55]} material={frameMat} />
              <mesh position={[0.046, 0, -0.5]} rotation={[0, Math.PI / 2, -0.04]}>
                <planeGeometry args={[0.38, 0.14]} />
                <meshStandardMaterial map={tape} transparent roughness={0.85} alphaTest={0.02} />
              </mesh>
            </>
          ) : null}
        </group>
      ))}
      {/* voice waveform ribbon above the camera-side rim */}
      <instancedMesh ref={waveRef} args={[undefined, undefined, WAVE_N]} position={[LENS_X - 0.1, 0.78, 0.05]}>
        <boxGeometry args={[0.024, 1, 0.024]} />
        <meshStandardMaterial color={C.tapeInk} emissive={C.tapeInk} emissiveIntensity={0.3} roughness={0.5} />
      </instancedMesh>
    </group>
  );
}
const WAVE_N = 26;

/* ---------- studio reflections: a few soft light panels baked once into an environment map ---------- */
const PANELS: { pos: [number, number, number]; rot: [number, number, number]; size: [number, number]; i: number; color?: string; ring?: boolean }[] = [
  { pos: [0, 5, -1], rot: [Math.PI / 2, 0, 0], size: [10, 3], i: 3 },
  { pos: [-5, 1, 1], rot: [0, Math.PI / 2, 0], size: [3, 8], i: 2.4 },
  { pos: [5, 1, 1], rot: [0, -Math.PI / 2, 0], size: [3, 8], i: 2 },
  { pos: [0, -1, 6], rot: [0, 0, 0], size: [8, 1.5], i: 1.2 },
  { pos: [3, 2.5, 5], rot: [-0.4, 0.5, 0.6], size: [5, 1.2], i: 2.2 },
  { pos: [-3, 3, -4], rot: [0, 0, 0], size: [2, 2], i: 2, color: C.tape, ring: true },
];
function StudioEnv() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#0d0c0b');
    const disposables: { dispose: () => void }[] = [];
    for (const p of PANELS) {
      const geo = p.ring ? new THREE.RingGeometry(0.5, 1, 48) : new THREE.PlaneGeometry(1, 1);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color ?? '#ffffff').multiplyScalar(p.i), side: THREE.DoubleSide, toneMapped: false });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...p.pos);
      m.rotation.set(...p.rot);
      m.scale.set(p.size[0], p.size[1], 1);
      env.add(m);
      disposables.push(geo, mat);
    }
    const pmrem = new THREE.PMREMGenerator(gl);
    const rt = pmrem.fromScene(env, 0.02);
    scene.environment = rt.texture;
    invalidate();
    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
      disposables.forEach((d) => d.dispose());
    };
  }, [gl, scene, invalidate]);
  return null;
}

/* ---------- the rest of the set ---------- */
function Rig({ store, mode }: { store: TourStore; mode: SceneMode }) {
  const { viewport, invalidate } = useThree();
  const vp = viewport;
  const glasses = useRef<THREE.Group>(null);
  const lensRef = useRef<THREE.Mesh>(null);
  const waveRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.MeshStandardMaterial>(null);
  const wall = useRef<THREE.Group>(null);
  const wallMat = useRef<THREE.MeshBasicMaterial>(null);
  const finger = useRef<THREE.Group>(null);
  const dot = useRef<THREE.Group>(null);
  const strip = useRef<THREE.Group>(null);
  const smoothed = useRef(store.s);

  const wallTex = useMemo(wallTexture, []);
  const panelTex = useMemo(() => BEYOND.map((b) => svgTexture(b.art, () => invalidate())), [invalidate]);
  useEffect(() => () => [wallTex, ...panelTex].forEach((t) => t.dispose()), [wallTex, panelTex]);
  const panelMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  // Light cone from the camera lens onto a target rectangle.
  const cone = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 3), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 3, 2, 1, 4, 3]);
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
    const fill = new THREE.MeshBasicMaterial({ color: C.tape, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const edge = new THREE.LineBasicMaterial({ color: C.tapeInk, transparent: true, opacity: 0, depthWrite: false });
    return { g, l, fill, edge };
  }, []);

  const wave = useMemo(() => new THREE.Object3D(), []);
  const Y = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const hw = vp.width / 2;
    const aspect = vp.width / vp.height;
    const u = Math.min(1, vp.width / 6.05, vp.height / 3.5) * clamp(0.82 + (aspect - 1.25) * 0.55, 0.82, 1);
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 5.5);
    smoothed.current += (store.s - smoothed.current) * (mode === 'tour' ? k : 1);
    const s = mode === 'tour' ? Math.min(N_ALL - 1, smoothed.current) : 0;
    const g = glasses.current;
    if (!g) return;

    // ----- glasses pose -----
    if (mode === 'tour') {
      const i = Math.floor(s);
      const f = smooth(0.22, 0.78, s - i);
      const a = poseFor(i);
      const b = poseFor(i + 1);
      const p = a.map((v, j) => v + (b[j] - v) * f) as Pose;
      const bob = Math.sin(t * 1.1) * 0.025;
      g.position.set(p[0] * hw, (p[1] + bob) * u, p[2]);
      g.rotation.set(p[3] + Math.sin(t * 0.7) * 0.015, p[4] + Math.sin(t * 0.5) * 0.03, p[5]);
      g.scale.setScalar(p[6] * u);
    } else {
      const sc = Math.min((vp.width * 0.6) / (HALF_W * 2), (vp.height * 0.55) / 1.0);
      g.position.set(0, 0.05, 0);
      const spin = mode === 'idle' ? t * 0.35 : 0;
      g.rotation.set(0.12, -0.5 + Math.sin(spin) * 0.6, 0);
      g.scale.setScalar(sc);
    }
    g.updateMatrixWorld(true);

    // ring light breathes a little
    if (ringRef.current) ringRef.current.emissiveIntensity = 0.85 + Math.sin(t * 2.4) * 0.25;

    const tour = mode === 'tour';
    // ----- wall (look + say) -----
    const wallW = tour ? band(s, I.look - 0.75, I.look - 0.25, I.say + 0.45, I.say + 0.8) : 0;
    if (wall.current) {
      wall.current.visible = wallW > 0.002;
      wall.current.position.set(0.74 * hw + (1 - wallW) * 1.2, 0.05 * u, -1.1);
      wall.current.rotation.set(0, -0.5, 0);
      wall.current.scale.setScalar(u);
      wall.current.updateMatrixWorld(true);
      if (wallMat.current) wallMat.current.opacity = wallW;
    }

    // ----- beyond strip -----
    const sb = settle(s) - I.beyond;
    const beyondW = tour ? smooth(I.beyond - 0.9, I.beyond - 0.35, s) : 0;
    const SP = 3.0;
    if (strip.current) {
      strip.current.visible = beyondW > 0.002;
      strip.current.position.set(0.2 * hw - sb * SP * u, -0.66 * u, 0.25);
      strip.current.scale.setScalar(u);
      strip.current.updateMatrixWorld(true);
      panelMats.current.forEach((m, j) => {
        if (m) m.opacity = clamp(1.1 - Math.abs(j - sb) * 1.5) * beyondW;
      });
    }

    // ----- cone -----
    const near = 1 - clamp(Math.abs(s - Math.round(s)) * 2.4);
    let coneW = 0;
    const corners: THREE.Vector3[] = [];
    if (tour && wall.current && wallW > 0.01 && s < I.say + 0.6) {
      const sweep = smooth(I.look - 0.35, I.look + 0.15, s);
      const cx = -0.55 + (0.23 + 0.55) * sweep;
      const cy = 0.7 + (0.06 - 0.7) * sweep;
      const hwR = 0.42;
      const hhR = 0.32;
      for (const [dx, dy] of [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ])
        corners.push(wall.current.localToWorld(new THREE.Vector3(cx + dx * hwR, cy + dy * hhR, 0.01)));
      coneW = wallW * smooth(I.look - 0.5, I.look - 0.1, s);
    } else if (tour && strip.current && beyondW > 0.01) {
      const j = Math.round(clamp(sb, 0, BEYOND.length - 1));
      const local = new THREE.Vector3(j * SP, 0, 0);
      for (const [dx, dy] of [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        const v = new THREE.Vector3(dx * 1.05, dy * 0.73, 0.02);
        // panels are tilted inside the strip; follow that tilt
        v.applyEuler(new THREE.Euler(PANEL_TILT, 0, 0)).add(local);
        corners.push(strip.current.localToWorld(v));
      }
      coneW = beyondW * near * 0.85;
    }
    if (coneW > 0.001 && lensRef.current && corners.length === 4) {
      lensRef.current.getWorldPosition(tmpA);
      const pa = cone.g.attributes.position as THREE.BufferAttribute;
      pa.setXYZ(0, tmpA.x, tmpA.y, tmpA.z);
      corners.forEach((c, j) => pa.setXYZ(j + 1, c.x, c.y, c.z));
      pa.needsUpdate = true;
      cone.g.computeBoundingSphere();
      const la = cone.l.attributes.position as THREE.BufferAttribute;
      corners.forEach((c, j) => {
        la.setXYZ(j * 2, tmpA.x, tmpA.y, tmpA.z);
        la.setXYZ(j * 2 + 1, c.x, c.y, c.z);
        const n = corners[(j + 1) % 4];
        la.setXYZ(8 + j * 2, c.x, c.y, c.z);
        la.setXYZ(8 + j * 2 + 1, n.x, n.y, n.z);
      });
      la.needsUpdate = true;
      cone.l.computeBoundingSphere();
    }
    cone.fill.opacity = 0.16 * coneW;
    cone.edge.opacity = 0.55 * coneW;

    // ----- finger + pointed-here dot -----
    const fingerW = tour ? band(s, I.say - 0.5, I.say - 0.1, I.say + 0.3, I.say + 0.6) : 0;
    if (finger.current && dot.current && wall.current) {
      finger.current.visible = fingerW > 0.002;
      dot.current.visible = fingerW > 0.5;
      const P = wall.current.localToWorld(tmpB.set(0.23, 0.04, 0.03));
      const dir = new THREE.Vector3(0.5, -0.75, 0.55).normalize();
      const tip = P.clone().addScaledVector(dir, 0.14 * u + (1 - fingerW) * 2.4);
      finger.current.position.copy(tip);
      finger.current.quaternion.setFromUnitVectors(Y, dir);
      finger.current.scale.setScalar(u);
      dot.current.position.copy(P);
      dot.current.quaternion.copy(wall.current.quaternion);
      const pulse = 1 + Math.sin(t * 4) * 0.12;
      dot.current.scale.setScalar(u * pulse);
    }

    // ----- waveform -----
    const waveW = tour ? band(s, I.say - 0.4, I.say - 0.1, I.say + 0.3, I.say + 0.55) : 0;
    const wm = waveRef.current;
    if (wm) {
      wm.visible = waveW > 0.002;
      for (let j = 0; j < WAVE_N; j++) {
        const x = (j - (WAVE_N - 1) / 2) * 0.045;
        const env = Math.sin((j / (WAVE_N - 1)) * Math.PI);
        const h = 0.02 + waveW * env * (0.1 + 0.16 * Math.abs(Math.sin(t * 7 + j * 0.9) * Math.cos(t * 3.1 + j * 0.37)));
        wave.position.set(x, 0, 0);
        wave.scale.set(1, h / 1, 1);
        wave.updateMatrix();
        wm.setMatrixAt(j, wave.matrix);
      }
      wm.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <group ref={glasses}>
        <Glasses lensRef={lensRef} waveRef={waveRef} ringRef={ringRef} />
      </group>

      <group ref={wall} visible={false}>
        <mesh>
          <planeGeometry args={[2.0, 2.5]} />
          <meshBasicMaterial ref={wallMat} map={wallTex} toneMapped={false} transparent opacity={0} />
        </mesh>
      </group>

      <group ref={finger} visible={false}>
        <mesh position={[0, 0.42, 0]}>
          <capsuleGeometry args={[0.085, 0.72, 8, 20]} />
          <meshStandardMaterial color="#d6bca2" roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.06, 0.05]} rotation={[0.35, 0, 0]} scale={[1, 1.3, 0.35]}>
          <sphereGeometry args={[0.055, 16, 12]} />
          <meshStandardMaterial color="#efe0d0" roughness={0.3} />
        </mesh>
      </group>
      <group ref={dot} visible={false}>
        <mesh>
          <ringGeometry args={[0.055, 0.075, 32]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.001]}>
          <circleGeometry args={[0.05, 32]} />
          <meshBasicMaterial color={C.tapeInk} />
        </mesh>
      </group>

      <mesh geometry={cone.g} material={cone.fill} renderOrder={3} frustumCulled={false} />
      <lineSegments geometry={cone.l} material={cone.edge} renderOrder={4} frustumCulled={false} />

      <group ref={strip} visible={false}>
        {BEYOND.map((b, j) => (
          <mesh key={b.key} position={[j * 3.0, 0, 0]} rotation={[PANEL_TILT, 0, 0]}>
            <planeGeometry args={[2.4, 1.68]} />
            <meshBasicMaterial
              ref={(m) => {
                panelMats.current[j] = m;
              }}
              map={panelTex[j]}
              toneMapped={false}
              transparent
              opacity={0}
            />
          </mesh>
        ))}
      </group>

    </>
  );
}

export default function GlassesScene({ store, mode, running }: { store: TourStore; mode: SceneMode; running: boolean }) {
  return (
    <Canvas
      className="gl-canvas"
      dpr={[1, 2]}
      frameloop={mode === 'still' ? 'demand' : running ? 'always' : 'never'}
      camera={{ position: [0, 0, 6], fov: 35, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 5, 4]} intensity={1.7} />
      <directionalLight position={[-4, 2, -3]} intensity={0.7} color="#d9eaff" />
      <StudioEnv />
      <Rig store={store} mode={mode} />
    </Canvas>
  );
}
