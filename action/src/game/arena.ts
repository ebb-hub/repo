import * as THREE from 'three';
import {
  PALETTE, airTraffic, airship, brass, canvasTexture, darkBrass, freeze, glowMat, lamp, nightSky, pillar, planter, rng, searchlight, skyline, stoneLight,
} from '../../../src/three/deco';

/**
 * The Cogsworth Terrace: a round rooftop plaza high in Sharn's Upper Central, at night in the rain.
 * A sunburst of brass is inlaid in the floor, pillars give cover, a ziggurat shrine holds a glowing
 * dragonshard, and the city's towers, air traffic and a moored elemental airship fill the sky.
 */
export const ARENA_RADIUS = 14;

export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface Arena {
  group: THREE.Group;
  circles: Circle[];
  /** Meshes the camera should not pass through. */
  blockers: THREE.Object3D[];
  update(dt: number, camPos: THREE.Vector3): void;
}

function floorMaterial(): THREE.MeshStandardMaterial {
  // Polished black marble with brass sunburst rays and concentric rings, drawn once to a canvas.
  const tex = canvasTexture(2048, 2048, (g) => {
    const c = 1024;
    g.fillStyle = '#10141f';
    g.fillRect(0, 0, 2048, 2048);
    // Marble tiles in rings.
    for (let r = 120; r < 1024; r += 110) {
      const n = Math.floor((r * Math.PI * 2) / 120);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        g.beginPath();
        g.arc(c, c, r + 110, a0, a1);
        g.arc(c, c, r, a1, a0, true);
        g.closePath();
        const l = 14 + ((i * 7 + r) % 9);
        g.fillStyle = `rgb(${l},${l + 4},${l + 14})`;
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.6)';
        g.lineWidth = 3;
        g.stroke();
      }
    }
    // Sunburst rays.
    g.strokeStyle = '#b8892f';
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.lineWidth = i % 2 ? 4 : 10;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * 150, c + Math.sin(a) * 150);
      g.lineTo(c + Math.cos(a) * (i % 2 ? 700 : 980), c + Math.sin(a) * (i % 2 ? 700 : 980));
      g.stroke();
    }
    for (const [r, w] of [[150, 14], [170, 4], [480, 10], [500, 3], [720, 6], [980, 18], [1000, 5]]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    }
    // Teal enamel medallion at the centre.
    const grad = g.createRadialGradient(c, c, 0, c, c, 140);
    grad.addColorStop(0, '#5ff0dc');
    grad.addColorStop(1, '#0f3a40');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(c, c, 140, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d4af37';
    for (let i = 0; i < 8; i++) {
      g.save();
      g.translate(c, c);
      g.rotate((i / 8) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, -130);
      g.lineTo(18, 0);
      g.lineTo(0, 130);
      g.lineTo(-18, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
  });
  // Rain makes the marble wet: low roughness gives the lamps long reflections.
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.35 });
}

/** A stepped ziggurat shrine with a floating dragonshard. */
function shrine(): { group: THREE.Group; shard: THREE.Mesh } {
  const g = new THREE.Group();
  const steps = [[4.2, 0.4], [3.4, 0.5], [2.6, 0.6], [1.8, 0.9]];
  let y = 0;
  for (const [w, h] of steps) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.7), stoneLight());
    m.position.y = y + h / 2;
    g.add(m);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.06, w * 0.7 + 0.04), brass());
    trim.position.y = y + h;
    g.add(trim);
    y += h;
  }
  // Fluted brass fins rising from the top step: a deco crown.
  for (let i = -3; i <= 3; i++) {
    const h = 1.8 - Math.abs(i) * 0.35;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), brass());
    fin.position.set(i * 0.22, y + h / 2, -0.3);
    g.add(fin);
  }
  const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: 0x220a10, emissive: 0xff3a5a, emissiveIntensity: 3, roughness: 0.2, metalness: 0.2 }));
  shard.scale.set(0.7, 1.6, 0.7);
  shard.position.y = y + 1.2;
  g.add(shard);
  return { group: g, shard };
}

export function buildArena(scene: THREE.Scene): Arena {
  const group = new THREE.Group();
  const circles: Circle[] = [];
  const blockers: THREE.Object3D[] = [];
  const R = ARENA_RADIUS;

  scene.background = new THREE.Color(PALETTE.night);
  scene.fog = new THREE.FogExp2(0x0c1430, 0.012);
  group.add(nightSky());

  // Floor disc, its brass rim and the drum it stands on.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 1, 96), floorMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 1, 0.12, 8, 128), brass());
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.05;
  group.add(rim);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R + 1, R - 2, 6, 64, 1, true), darkBrass());
  drum.position.y = -3;
  group.add(drum);

  // A brass railing ring, posts with amber caps every few metres.
  const rail = new THREE.Mesh(new THREE.TorusGeometry(R + 0.7, 0.035, 6, 128), brass());
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 0.95;
  group.add(rail);
  const statics = new THREE.Group();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.95, 6), brass());
    post.position.set(Math.cos(a) * (R + 0.7), 0.475, Math.sin(a) * (R + 0.7));
    statics.add(post);
  }

  // Pillars: cover and camera blockers.
  const r = rng(11);
  const lights: THREE.PointLight[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const d = 8.5;
    const p = pillar(2.6);
    p.scale.set(1.1, 1.3, 1.1);
    p.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    group.add(p);
    blockers.push(p);
    circles.push({ x: p.position.x, z: p.position.z, r: 0.75 });
  }
  // Planters and benches near the rim.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.15 + r() * 0.2;
    const d = R - 1.6;
    const p = planter(i * 13);
    p.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    statics.add(p);
    circles.push({ x: p.position.x, z: p.position.z, r: 0.55 });
  }
  // Street lamps round the edge; every other one carries a real light.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const l = lamp(2.2);
    l.position.set(Math.cos(a) * (R + 0.3), 0, Math.sin(a) * (R + 0.3));
    statics.add(l);
    if (i % 2 === 0) {
      const pl = new THREE.PointLight(PALETTE.amber, 9, 9, 1.6);
      pl.position.set(l.position.x * 0.97, 2.3, l.position.z * 0.97);
      group.add(pl);
      lights.push(pl);
    }
  }
  group.add(freeze(statics));

  // The shrine to the north, with its own crimson light.
  const { group: sh, shard } = shrine();
  sh.position.set(0, 0, -R + 1.2);
  group.add(sh);
  blockers.push(sh);
  circles.push({ x: -1.4, z: -R + 1.2, r: 1.2 }, { x: 0, z: -R + 1.2, r: 1.3 }, { x: 1.4, z: -R + 1.2, r: 1.2 });
  const shardLight = new THREE.PointLight(0xff3a5a, 14, 12, 1.5);
  shardLight.position.set(0, 4.5, -R + 1.6);
  group.add(shardLight);

  // Teal neon strip lights on the inner ring.
  const neon = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.018, 6, 96), glowMat(PALETTE.teal, 1.1));
  neon.rotation.x = Math.PI / 2;
  neon.position.y = 0.02;
  group.add(neon);
  const tealLight = new THREE.PointLight(PALETTE.teal, 6, 14, 1.5);
  tealLight.position.set(0, 4, 0);
  group.add(tealLight);

  // Moonlight and sky fill.
  group.add(new THREE.HemisphereLight(0x7a8cd0, 0x2a1c20, 1.7));
  const moon = new THREE.DirectionalLight(0xa8b8ff, 1.5);
  moon.position.set(-12, 22, 8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  const sc = moon.shadow.camera;
  sc.left = sc.bottom = -R - 2;
  sc.right = sc.top = R + 2;
  sc.near = 1;
  sc.far = 60;
  moon.shadow.bias = -0.0008;
  group.add(moon);

  // The city below and around: towers rising from the depths, in a ring past the terrace.
  const city = skyline(new THREE.Vector3(0, 0, 0), 26, 140, 110, 7, [0, Math.PI * 2], -60);
  group.add(city);
  const traffic = airTraffic(new THREE.Vector3(0, 0, 0), 9, 120, 8, 40);
  group.add(traffic.group);

  // An elemental airship moored to the east, bobbing at its tether.
  const ship = airship();
  ship.group.scale.setScalar(1.6);
  ship.group.position.set(R + 9, 1.5, 4);
  ship.group.rotation.y = Math.PI / 2;
  group.add(ship.group);
  const fireMats: THREE.ShaderMaterial[] = [];
  ship.group.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (m && (m as THREE.ShaderMaterial).isShaderMaterial && m.uniforms?.time) fireMats.push(m);
  });

  const beams: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const b = searchlight(i === 1 ? 0xffd0a0 : 0xc8e0ff, 200);
    b.position.set(Math.cos(i * 2.1) * 70, -40, Math.sin(i * 2.1) * 70);
    group.add(b);
    beams.push(b);
  }

  // Rain: streaks that fall round the camera and wrap.
  const DROPS = 1800;
  const rp = new Float32Array(DROPS * 6);
  const seeds = new Float32Array(DROPS * 3);
  for (let i = 0; i < DROPS; i++) {
    seeds[i * 3] = (Math.random() - 0.5) * 30;
    seeds[i * 3 + 1] = Math.random() * 16;
    seeds[i * 3 + 2] = (Math.random() - 0.5) * 30;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x8aa0d0, transparent: true, opacity: 0.35, depthWrite: false }));
  rain.frustumCulled = false;
  group.add(rain);

  scene.add(group);
  let t = 0;
  return {
    group,
    circles,
    blockers,
    update(dt, camPos) {
      t += dt;
      traffic.update(dt);
      for (const m of fireMats) m.uniforms.time.value = t;
      ship.group.position.y = 1.5 + Math.sin(t * 0.6) * 0.25;
      ship.group.rotation.z = Math.sin(t * 0.45) * 0.02;
      shard.rotation.y += dt * 0.8;
      shard.position.y = 3.6 + Math.sin(t * 1.3) * 0.12;
      shardLight.intensity = 12 + Math.sin(t * 5) * 2;
      beams.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.13 + i * 2) * 0.35;
        b.rotation.x = Math.cos(t * 0.11 + i) * 0.3;
      });
      for (let i = 0; i < DROPS; i++) {
        let y = seeds[i * 3 + 1] - t * 14;
        y = ((y % 16) + 16) % 16;
        const x = camPos.x + seeds[i * 3] + y * 0.08;
        const z = camPos.z + seeds[i * 3 + 2];
        const k = i * 6;
        rp[k] = x;
        rp[k + 1] = y - 4;
        rp[k + 2] = z;
        rp[k + 3] = x - 0.03;
        rp[k + 4] = y - 4 - 0.35;
        rp[k + 5] = z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    },
  };
}
