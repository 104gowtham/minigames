import * as THREE from 'three';
import { scene } from './scene.js';
import {
  texStandard, texMoving, texWall, texCheckpoint, texFinish, texSpeed
} from './textures.js';

export const platforms = [];
export const orbs = [];
export const checkpoints = [];
export let finishObj = null;

function addPlatform({ x, y, z, w, h, d, type = 'normal', move = null, bounceVel = 20, cpIndex = null }) {
  let mat;
  let tex = texStandard.clone();
  if (type === 'moving') tex = texMoving.clone();
  else if (type === 'wall') tex = texWall.clone();
  else if (type === 'checkpoint') tex = texCheckpoint.clone();
  else if (type === 'finish') tex = texFinish.clone();
  else if (type === 'speed') tex = texSpeed.clone();

  tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(d / 3)));

  if (type === 'bounce') {
    mat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0891b2',
      emissiveIntensity: 0.65,
      roughness: 0.2
    });
  } else if (type === 'speed') {
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#ea580c',
      emissiveIntensity: 0.3,
      roughness: 0.4
    });
  } else {
    mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.15 });
  }

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const plat = {
    mesh, x, y, z, w, h, d,
    baseX: x, baseY: y, baseZ: z,
    dx: 0, dy: 0, dz: 0,
    type, move, bounceVel, cpIndex
  };
  platforms.push(plat);

  if (type === 'checkpoint') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.12, 12, 32),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 0.8 })
    );
    ring.position.set(x, y + h / 2 + 1.8, z);
    scene.add(ring);
    checkpoints.push({ index: cpIndex, x, y: y + h / 2 + 0.1, z, ring, activated: false });
  }

  if (type === 'finish') {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.25, 16, 48, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 1.0 })
    );
    arch.position.set(x, y + h / 2, z);
    scene.add(arch);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.1, 0),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: 0.9,
        metalness: 0.3,
        roughness: 0.1
      })
    );
    crystal.position.set(x, y + h / 2 + 2.2, z);
    scene.add(crystal);
    finishObj = { x, y: y + h / 2, z, crystal, radius: 3.4 };
  }

  return plat;
}

function addOrb(x, y, z, bonus = false) {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(bonus ? 0.65 : 0.52, 0),
    new THREE.MeshStandardMaterial({
      color: bonus ? '#fde047' : '#38bdf8',
      emissive: bonus ? '#f59e0b' : '#0ea5e9',
      emissiveIntensity: 0.88,
      roughness: 0.15
    })
  );
  mesh.position.set(x, y, z);
  scene.add(mesh);
  orbs.push({ mesh, baseY: y, collected: false });
}

export function buildCourse() {
  addPlatform({ x: 0, y: 0, z: 0, w: 8, h: 1, d: 8 });
  addPlatform({ x: 0, y: 0, z: -8, w: 5, h: 1, d: 5 });
  addPlatform({ x: 0, y: 0.8, z: -15, w: 4.5, h: 1, d: 5 });
  addPlatform({ x: 3.5, y: 1.6, z: -22, w: 4.5, h: 1, d: 5 });
  addOrb(0, 2.3, -15);
  addOrb(3.5, 3.1, -22);
  addPlatform({ x: 3.5, y: 2.0, z: -30, w: 6, h: 1, d: 6, type: 'checkpoint', cpIndex: 1 });

  addPlatform({ x: 3.5, y: 2.0, z: -39, w: 4.5, h: 1, d: 8 });
  addPlatform({ x: 3.5, y: 2.55, z: -41, w: 3.5, h: 0.25, d: 3, type: 'speed' });
  addOrb(3.5, 4.3, -46.5);
  addOrb(3.5, 8.8, -46.5, true);
  addPlatform({ x: 3.5, y: 2.0, z: -53, w: 5.5, h: 1, d: 7 });
  addPlatform({ x: 3.5, y: 2.5, z: -63, w: 4.5, h: 1, d: 7 });
  addPlatform({ x: 3.5, y: 3.05, z: -65, w: 3.5, h: 0.25, d: 3, type: 'speed' });
  addOrb(3.5, 5.2, -70.5);
  addPlatform({ x: 3.5, y: 3.0, z: -78, w: 6, h: 1, d: 6, type: 'checkpoint', cpIndex: 2 });

  addPlatform({ x: 3.5, y: 3.0, z: -86, w: 4.5, h: 1, d: 4.5 });
  addPlatform({ x: 3.5, y: 3.6, z: -86, w: 3.0, h: 0.3, d: 3.0, type: 'bounce', bounceVel: 19.5 });
  addOrb(3.5, 9.0, -89.5);
  addPlatform({ x: 3.5, y: 7.5, z: -94, w: 5, h: 1, d: 5 });
  addPlatform({ x: -2, y: 7.5, z: -101, w: 4.5, h: 1, d: 4.5 });
  addPlatform({ x: -2, y: 8.1, z: -101, w: 3.0, h: 0.3, d: 3.0, type: 'bounce', bounceVel: 20.5 });
  addOrb(-2, 13.8, -104.5);
  addPlatform({ x: -2, y: 12.0, z: -109, w: 5, h: 1, d: 5 });
  addPlatform({ x: -2, y: 12.0, z: -118, w: 6, h: 1, d: 6, type: 'checkpoint', cpIndex: 3 });

  addPlatform({ x: -2, y: 12.0, z: -125, w: 4.5, h: 1, d: 4.5 });
  addPlatform({ x: -5.5, y: 15.0, z: -135, w: 1.0, h: 7.0, d: 14, type: 'wall' });
  addOrb(-3.2, 16.0, -135);
  addPlatform({ x: 1.5, y: 16.0, z: -147, w: 1.0, h: 7.0, d: 14, type: 'wall' });
  addOrb(-0.8, 17.0, -147);
  addOrb(-2.0, 22.5, -147, true);
  addPlatform({ x: -5.5, y: 17.0, z: -159, w: 1.0, h: 7.0, d: 12, type: 'wall' });
  addOrb(-2.5, 18.0, -161);
  addPlatform({ x: -2, y: 15.5, z: -170, w: 7, h: 1, d: 6, type: 'checkpoint', cpIndex: 4 });

  addPlatform({ x: -2, y: 15.5, z: -179, w: 4.5, h: 1, d: 4.5, type: 'moving', move: { axis: 'x', amp: 4.0, speed: 1.6, phase: 0 } });
  addPlatform({ x: -2, y: 16.0, z: -189.5, w: 4.5, h: 1, d: 4.5, type: 'moving', move: { axis: 'z', amp: 3.2, speed: 1.7, phase: 1.2 } });
  addOrb(-2, 18.2, -189.5);
  addPlatform({ x: -2, y: 18.0, z: -200, w: 4.5, h: 1, d: 4.5, type: 'moving', move: { axis: 'y', amp: 2.4, speed: 1.5, phase: 0.5 } });
  addPlatform({ x: -2, y: 20.0, z: -210, w: 6, h: 1, d: 6, type: 'checkpoint', cpIndex: 5 });

  addPlatform({ x: -2, y: 20.0, z: -220, w: 4.5, h: 1, d: 10 });
  addPlatform({ x: -2, y: 20.55, z: -223, w: 3.5, h: 0.25, d: 3.2, type: 'speed' });
  addPlatform({ x: -2, y: 20.0, z: -234, w: 4.8, h: 1, d: 4.8 });
  addPlatform({ x: -2, y: 20.6, z: -234, w: 3.2, h: 0.3, d: 3.2, type: 'bounce', bounceVel: 21.5 });
  addOrb(-2, 26.5, -239);
  addPlatform({ x: -2, y: 25.5, z: -245, w: 4.5, h: 1, d: 6 });
  addOrb(-2, 27.5, -251.5);
  addOrb(-2, 33.5, -251.5, true);
  addPlatform({ x: -2, y: 27.0, z: -260, w: 10, h: 1.5, d: 10, type: 'finish' });
}

export function updateMovingPlatforms(time, speedMult = 1.0) {
  for (const p of platforms) {
    if (!p.move) continue;
    const prevX = p.x, prevY = p.y, prevZ = p.z;
    const offset = Math.sin(time * p.move.speed * speedMult + p.move.phase) * p.move.amp;
    if (p.move.axis === 'x') p.x = p.baseX + offset;
    if (p.move.axis === 'y') p.y = p.baseY + offset;
    if (p.move.axis === 'z') p.z = p.baseZ + offset;
    p.dx = p.x - prevX;
    p.dy = p.y - prevY;
    p.dz = p.z - prevZ;
    p.mesh.position.set(p.x, p.y, p.z);
  }
}

export function resetCourseObjects() {
  checkpoints.forEach((cp) => {
    cp.activated = false;
    cp.ring.material.color.set('#10b981');
    cp.ring.material.emissive.set('#10b981');
  });
  orbs.forEach((o) => {
    o.collected = false;
    o.mesh.visible = true;
  });
}