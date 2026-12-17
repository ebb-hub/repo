import * as THREE from 'three';
import { brass, canvasTexture, glowMat, mat, rng } from './deco';

/**
 * The lightning rail at full speed. The train holds still under the squad while the world rushes
 * past: the plains scroll, conductor stones flash by under the coaches, trees and standing stones
 * whip past on either side, and the bound air elemental crackles in its ring at the head of the train.
 */

const SPEED = 26; // metres a second
const RUN = 260; // length of the strip that scenery loops through

const lacquer = () => mat('r-lacquer', () => new THREE.MeshStandardMaterial({ color: 0x4a1616, roughness: 0.4, metalness: 0.25 }));
const ironDark = () => mat('r-iron', () => new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.55, metalness: 0.7 }));

function plainsTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#1c2a1a';
    g.fillRect(0, 0, 256, 256);
    const r = rng(41);
    for (let i = 0; i < 900; i++) {
      const v = 20 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${v},${v + 14 + Math.floor(r() * 10)},${v - 4})`;
      g.fillRect(r() * 256, r() * 256, 2 + r() * 10, 1 + r() * 3);
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(70,58,40,0.35)';
      g.beginPath();
      g.ellipse(r() * 256, r() * 256, 10 + r() * 30, 4 + r() * 10, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function bedTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 64, (g) => {
    g.fillStyle = '#2a2622';
    g.fillRect(0, 0, 128, 64);
    const r = rng(9);
    for (let i = 0; i < 500; i++) {
      const v = 40 + Math.floor(r() * 40);
      g.fillStyle = `rgb(${v},${v - 4},${v - 8})`;
      g.fillRect(r() * 128, r() * 64, 1 + r() * 2, 1 + r() * 2);
    }
  });
}

interface Mover {
  mesh: THREE.InstancedMesh;
  xs: number[];
  place(i: number, x: number, m: THREE.Matrix4): void;
}

export function lightningRail(gridW: number, gridH: number, walk: (x: number, y: number) => boolean): { group: THREE.Group; update(dt: number): void } {
  const group = new THREE.Group();
  const mid = Math.floor(gridH / 2);
  const cx = gridW / 2;
  const r = rng(77);
  const groundY = -5.6;

  // The train: one coach body under each car of walkable roof, with lit windows down both sides.
  const cars: [number, number][] = [];
  let start = -1;
  for (let x = 0; x <= gridW; x++) {
    const solid = x < gridW && [mid - 3, mid + 3, mid].some((y) => walk(x, y));
    if (solid && start < 0) start = x;
    if (!solid && start >= 0) {
      cars.push([start, x - 1]);
      start = -1;
    }
  }
  const zTop = mid - 3.5;
  const zBot = mid + 3.5;
  const winMat = glowMat(0xffc878, 1.1);
  for (const [a, b] of cars) {
    const len = b - a + 1;
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, 2.3, zBot - zTop), lacquer());
    body.position.set((a + b) / 2, -1.45, mid);
    body.castShadow = body.receiveShadow = true;
    group.add(body);
    for (const z of [zTop - 0.01, zBot + 0.01]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.04), brass());
      band.position.set((a + b) / 2, -0.4, z);
      group.add(band);
      for (let x = a; x <= b; x++) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.03), winMat);
        w.position.set(x, -1.1, z);
        group.add(w);
      }
    }
    // The undercarriage floats on the conductor field: a dark keel with a blue glow beneath.
    const keel = new THREE.Mesh(new THREE.BoxGeometry(len - 0.4, 0.5, 3), ironDark());
    keel.position.set((a + b) / 2, -2.85, mid);
    group.add(keel);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.6, 2.6).rotateX(Math.PI / 2), glowMat(0x5fc8ff, 1.6));
    field.position.set((a + b) / 2, -3.12, mid);
    group.add(field);
  }
  // Couplings between cars.
  for (let i = 0; i < cars.length - 1; i++) {
    const x = (cars[i][1] + cars[i + 1][0]) / 2;
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.5), ironDark());
    c.position.set(x, -2.4, mid);
    group.add(c);
  }

  // The head of the train, beyond the map's leading edge: a prow wrapped in the elemental's ring.
  const headX = gridW + 2.6;
  const prow = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.6, zBot - zTop - 0.6), lacquer());
  prow.position.set(headX, -1.4, mid);
  group.add(prow);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 3.2, 3.2, 4, 1).rotateZ(-Math.PI / 2).rotateX(Math.PI / 4), brass());
  nose.position.set(headX + 3.6, -1.4, mid);
  nose.scale.set(1, 0.7, 1);
  group.add(nose);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 8, 48).rotateY(Math.PI / 2), glowMat(0x8fe0ff, 3));
  ring.position.set(headX + 0.4, -0.4, mid);
  group.add(ring);
  const ringLight = new THREE.PointLight(0x8fd8ff, 28, 26, 1.6);
  ringLight.position.copy(ring.position).add(new THREE.Vector3(-1, 1.5, 0));
  group.add(ringLight);
  // Crackling arcs around the ring, re-drawn every few frames.
  const ARCS = 10;
  const SEG = 8;
  const arcPos = new Float32Array(ARCS * SEG * 2 * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
  const arcs = new THREE.LineSegments(arcGeo, new THREE.LineBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  arcs.frustumCulled = false;
  group.add(arcs);
  const redrawArcs = () => {
    let k = 0;
    for (let a = 0; a < ARCS; a++) {
      const t0 = Math.random() * Math.PI * 2;
      const span = 0.4 + Math.random() * 0.8;
      let px = ring.position.x, py = 0, pz = 0;
      for (let sgm = 0; sgm <= SEG; sgm++) {
        const t = t0 + (span * sgm) / SEG;
        const rad = 4.8 + (Math.random() - 0.5) * 0.9;
        const x = ring.position.x + (Math.random() - 0.5) * 0.8;
        const y = ring.position.y + Math.sin(t) * rad;
        const z = mid + Math.cos(t) * rad;
        if (sgm > 0) {
          arcPos.set([px, py, pz, x, y, z], k);
          k += 6;
        }
        px = x;
        py = y;
        pz = z;
      }
    }
    arcGeo.attributes.position.needsUpdate = true;
  };
  redrawArcs();

  // The plains below, scrolling under a still train.
  const plains = plainsTexture();
  plains.wrapS = plains.wrapT = THREE.RepeatWrapping;
  plains.repeat.set(RUN / 24, 260 / 24);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(RUN, 260).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: plains, roughness: 0.95 }));
  ground.position.set(cx, groundY, mid);
  ground.receiveShadow = true;
  group.add(ground);
  const bed = bedTexture();
  bed.wrapS = bed.wrapT = THREE.RepeatWrapping;
  bed.repeat.set(RUN / 4, 1);
  const track = new THREE.Mesh(new THREE.PlaneGeometry(RUN, 5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: bed, roughness: 0.9 }));
  track.position.set(cx, groundY + 0.02, mid);
  group.add(track);

  // Things that rush past: conductor stones on the track, trees and standing stones beside it.
  const movers: Mover[] = [];
  const mover = (geo: THREE.BufferGeometry, m: THREE.Material, count: number, place: Mover['place']) => {
    const mesh = new THREE.InstancedMesh(geo, m, count);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const xs = Array.from({ length: count }, () => cx - RUN / 2 + r() * RUN);
    movers.push({ mesh, xs, place });
    group.add(mesh);
  };
  const stoneSpacing = 3.2;
  const stones = Math.floor(RUN / stoneSpacing);
  mover(new THREE.OctahedronGeometry(0.45).scale(1, 0.55, 1.4), glowMat(0x6fd0ff, 2.4), stones, (_i, x, m) => m.makeTranslation(x, groundY + 0.3, mid));
  movers[0].xs = movers[0].xs.map((_, i) => cx - RUN / 2 + i * stoneSpacing);
  const side = () => (r() < 0.5 ? -1 : 1) * (9 + r() * 60);
  const treeZ = Array.from({ length: 120 }, side);
  const treeS = treeZ.map(() => 0.7 + r() * 1.1);
  mover(new THREE.ConeGeometry(1.1, 4, 7).translate(0, 2, 0), mat('r-tree', () => new THREE.MeshStandardMaterial({ color: 0x1a3020, roughness: 0.9 })), 120, (i, x, m) =>
    m.compose(new THREE.Vector3(x, groundY, mid + treeZ[i]), new THREE.Quaternion(), new THREE.Vector3(treeS[i], treeS[i], treeS[i])),
  );
  const rockZ = Array.from({ length: 40 }, side);
  mover(new THREE.BoxGeometry(0.8, 2.4, 0.6).translate(0, 1.2, 0), mat('r-menhir', () => new THREE.MeshStandardMaterial({ color: 0x5a5a5e, roughness: 0.85 })), 40, (i, x, m) =>
    m.makeTranslation(x, groundY, mid + rockZ[i]),
  );
  // Wind: streaks of air tearing past the coaches.
  const WIND = 90;
  const windPos = new Float32Array(WIND * 6);
  const windGeo = new THREE.BufferGeometry();
  windGeo.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
  const wind = new THREE.LineSegments(windGeo, new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.22, depthWrite: false }));
  wind.frustumCulled = false;
  group.add(wind);
  const windState = Array.from({ length: WIND }, () => ({ x: cx - 40 + r() * 80, y: -2 + r() * 6, z: mid - 14 + r() * 28, len: 1.5 + r() * 3 }));

  const m = new THREE.Matrix4();
  const draw = () => {
    for (const mv of movers) {
      mv.xs.forEach((x, i) => {
        mv.place(i, x, m);
        mv.mesh.setMatrixAt(i, m);
      });
      mv.mesh.instanceMatrix.needsUpdate = true;
    }
    windState.forEach((w, i) => windPos.set([w.x, w.y, w.z, w.x + w.len, w.y, w.z], i * 6));
    windGeo.attributes.position.needsUpdate = true;
  };
  draw();

  let arcClock = 0;
  return {
    group,
    update(dt) {
      const step = SPEED * Math.min(dt, 0.1);
      plains.offset.x += step / 24;
      bed.offset.x += step / 4;
      const lo = cx - RUN / 2;
      for (const mv of movers) for (let i = 0; i < mv.xs.length; i++) {
        mv.xs[i] -= step;
        if (mv.xs[i] < lo) mv.xs[i] += RUN;
      }
      for (const w of windState) {
        w.x -= step * 1.6;
        if (w.x < cx - 40) w.x += 80;
      }
      draw();
      arcClock += dt;
      if (arcClock > 0.07) {
        arcClock = 0;
        redrawArcs();
        ringLight.intensity = 18 + Math.random() * 22;
      }
    },
  };
}
