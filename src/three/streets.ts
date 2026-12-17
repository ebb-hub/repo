import * as THREE from 'three';
import { canvasTexture, rng } from './deco';

/**
 * The streets at the foot of Sharn's towers: a lamp-lit grid of cobbled avenues with
 * horse-drawn cabs and elemental land carts rolling along them. Seen from far above,
 * so everything is a handful of instanced boxes and one tiled texture.
 */

/** Width of one city block, road included, in tiles. */
export const BLOCK = 16;
const ROAD = 4;

function streetTexture(): { map: THREE.Texture; glow: THREE.Texture } {
  const N = 256;
  const s = N / BLOCK;
  const r = rng(91);
  const draw = (glow: boolean) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = glow ? '#000' : '#16141a';
    g.fillRect(0, 0, N, N);
    if (!glow) {
      // Plaza paving inside the block.
      for (let i = 0; i < 500; i++) {
        g.fillStyle = `rgba(${60 + r() * 30},${55 + r() * 25},${60 + r() * 30},0.5)`;
        g.fillRect(r() * N, r() * N, 2 + r() * 4, 2 + r() * 4);
      }
      // Roads along two edges (the neighbouring block draws the other two).
      g.fillStyle = '#2a2622';
      g.fillRect(0, 0, N, ROAD * s);
      g.fillRect(0, 0, ROAD * s, N);
      for (let i = 0; i < 700; i++) {
        g.fillStyle = `rgba(${70 + r() * 30},${62 + r() * 20},${52 + r() * 20},0.6)`;
        const x = r() * N;
        const y = r() * ROAD * s;
        g.fillRect(x, y, 3, 2);
        g.fillRect(y, x, 2, 3);
      }
      // Kerbs.
      g.fillStyle = '#4a4440';
      g.fillRect(ROAD * s, ROAD * s, N, 3);
      g.fillRect(ROAD * s, ROAD * s, 3, N);
      // Wet sheen down the middle of the road.
      g.fillStyle = 'rgba(140,160,200,0.08)';
      g.fillRect(0, ROAD * s * 0.35, N, ROAD * s * 0.3);
      g.fillRect(ROAD * s * 0.35, 0, ROAD * s * 0.3, N);
    }
    // Street lamps on the kerb, and glowing shopfronts along the block.
    g.fillStyle = glow ? '#ffb066' : '#ffcf8a';
    for (let i = 0; i < 4; i++) {
      const p = ROAD * s + 6 + (i * (N - ROAD * s)) / 4;
      g.beginPath();
      g.arc(p, ROAD * s + 7, 3, 0, Math.PI * 2);
      g.arc(ROAD * s + 7, p, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = glow ? 'rgba(255,170,90,0.55)' : 'rgba(255,200,130,0.5)';
    for (let i = 0; i < 6; i++) {
      const p = ROAD * s + 12 + r() * (N - ROAD * s - 30);
      g.fillRect(p, ROAD * s + 11, 10, 3);
      g.fillRect(ROAD * s + 11, p, 3, 10);
    }
  };
  return { map: canvasTexture(N, N, draw(false)), glow: canvasTexture(N, N, draw(true)) };
}

interface Vehicle {
  /** Runs along x (true) or z (false). */
  alongX: boolean;
  line: number;
  dir: 1 | -1;
  t: number;
  speed: number;
  cart: boolean;
  hot: boolean;
}

/**
 * Lays the street grid at height `y`, centred near `center`, and fills it with traffic.
 * Call `update(dt)` every frame to keep the traffic moving.
 */
export function streets(center: THREE.Vector3, size: number, y: number, count = 60, seed = 7): { group: THREE.Group; update(dt: number): void } {
  const group = new THREE.Group();
  const { map, glow } = streetTexture();
  const reps = size / BLOCK;
  for (const t of [map, glow]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(reps, reps);
  }
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.3 }),
  );
  // Snap the grid to world block lines so towers placed on blocks line up with the roads.
  const ox = Math.round(center.x / BLOCK) * BLOCK;
  const oz = Math.round(center.z / BLOCK) * BLOCK;
  ground.position.set(ox, y, oz);
  group.add(ground);

  const r = rng(seed);
  const half = size / 2;
  const lines = Math.floor(size / BLOCK);
  const vehicles: Vehicle[] = [];
  for (let i = 0; i < count; i++) {
    vehicles.push({
      alongX: r() < 0.5,
      line: Math.floor(r() * lines) - Math.floor(lines / 2),
      dir: r() < 0.5 ? 1 : -1,
      t: (r() - 0.5) * size,
      speed: 3 + r() * 5,
      cart: r() < 0.45,
      hot: r() < 0.5,
    });
  }

  const mat = (color: number, emissive = 0, intensity = 0) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.6, metalness: 0.3 });
  const cabs = vehicles.filter((v) => !v.cart);
  const carts = vehicles.filter((v) => v.cart);
  // Cabs: a black lacquered body plus a horse in front. Carts: a painted body plus a bound-elemental ring.
  const cabBody = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1.1, 1.0).translate(0, 0.75, 0), mat(0x1a1622), cabs.length);
  const horse = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.7, 0.35).translate(1.35, 0.75, 0), mat(0x4a3020), cabs.length);
  const cabLamp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 1.1).translate(0.72, 1.2, 0), mat(0x111111, 0xffc070, 3), cabs.length);
  const cartBody = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 0.8, 1.1).translate(0, 0.6, 0), mat(0x2a3a4a), carts.length);
  // Unlit, so each ring glows in its own colour (fire or air).
  const ring = new THREE.InstancedMesh(new THREE.TorusGeometry(0.55, 0.12, 6, 18), new THREE.MeshBasicMaterial({ color: 0xffffff }), carts.length);
  const fire = new THREE.Color(0xff6a1a);
  const air = new THREE.Color(0x8ad8ff);
  carts.forEach((v, i) => ring.setColorAt(i, v.hot ? fire : air));
  const paints = [0x2a3a4a, 0x5a1e22, 0x1e4a3a, 0x6a5a2a];
  carts.forEach((_, i) => cartBody.setColorAt(i, new THREE.Color(paints[i % paints.length])));
  for (const m of [cabBody, horse, cabLamp, cartBody, ring]) {
    m.frustumCulled = false;
    group.add(m);
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const ringQ = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const place = (v: Vehicle) => {
    // Traffic keeps to the right-hand lane of the road for its direction.
    const lane = BLOCK * v.line + ROAD * (v.dir > 0 ? 0.3 : 0.7);
    if (v.alongX) pos.set(ox + v.t, y, oz + lane);
    else pos.set(ox + lane, y, oz + v.t);
    const yaw = v.alongX ? (v.dir > 0 ? 0 : Math.PI) : v.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    q.setFromAxisAngle(up, yaw);
    return yaw;
  };
  const update = (dt: number) => {
    let ci = 0;
    let ki = 0;
    for (const v of vehicles) {
      v.t += v.dir * v.speed * dt;
      if (v.t > half) v.t -= size;
      if (v.t < -half) v.t += size;
      const yaw = place(v);
      m4.compose(pos, q, one);
      if (v.cart) {
        cartBody.setMatrixAt(ki, m4);
        // The ring stands upright behind the cart, spinning like a wheel of fire or wind.
        ringQ.setFromAxisAngle(up, yaw);
        const back = new THREE.Vector3(-1.25, 0.75, 0).applyQuaternion(q).add(pos);
        m4.compose(back, ringQ, one);
        ring.setMatrixAt(ki, m4);
        ki++;
      } else {
        cabBody.setMatrixAt(ci, m4);
        horse.setMatrixAt(ci, m4);
        cabLamp.setMatrixAt(ci, m4);
        ci++;
      }
    }
    for (const m of [cabBody, horse, cabLamp, cartBody, ring]) m.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, update };
}

/** Centre of the city block that holds world point (x, z), so towers sit between the roads. */
export function blockCentre(x: number, z: number): [number, number] {
  const c = (v: number) => Math.floor(v / BLOCK) * BLOCK + ROAD + (BLOCK - ROAD) / 2;
  return [c(x), c(z)];
}
