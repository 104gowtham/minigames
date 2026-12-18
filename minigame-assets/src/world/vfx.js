import * as THREE from 'three';
import { scene } from './scene.js';

const vfxList = [];
const sparkGeo = new THREE.OctahedronGeometry(0.14, 0);
const ringGeo = new THREE.TorusGeometry(0.8, 0.06, 8, 28);

export function spawnRing(pos, lookDir, color, maxScale = 2.6, duration = 0.35) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(ringGeo, mat);
  mesh.position.copy(pos);
  if (lookDir) mesh.lookAt(pos.clone().add(lookDir));
  else mesh.rotation.x = Math.PI / 2;
  scene.add(mesh);
  vfxList.push({ mesh, age: 0, duration, maxScale, isRing: true });
}

export function spawnSparks(pos, color, count = 12, speed = 8) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.position.copy(pos);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * speed,
      (Math.random() - 0.2) * speed,
      (Math.random() - 0.5) * speed
    );
    scene.add(mesh);
    vfxList.push({ mesh, vel, age: 0, duration: 0.4 + Math.random() * 0.2, isRing: false });
  }
}

export function updateVFX(dt) {
  for (let i = vfxList.length - 1; i >= 0; i--) {
    const v = vfxList[i];
    v.age += dt;
    const t = v.age / v.duration;
    if (t >= 1) {
      scene.remove(v.mesh);
      v.mesh.material.dispose();
      vfxList.splice(i, 1);
      continue;
    }
    v.mesh.material.opacity = 1 - t;
    if (v.isRing) {
      const s = 0.4 + t * v.maxScale;
      v.mesh.scale.set(s, s, s);
    } else {
      v.mesh.position.addScaledVector(v.vel, dt);
      v.vel.y -= 12 * dt;
      v.mesh.scale.setScalar(1 - t);
    }
  }
}