import * as THREE from 'three';
import { KILL_BOX } from '../config.js';

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#0f172a');
scene.fog = new THREE.FogExp2('#0f172a', 0.0055);

export const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.05,
  550
);
camera.rotation.order = 'YXZ';
scene.add(camera);

export const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'low-power'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight('#bae6fd', '#1e1b4b', 0.9));

export const dirLight = new THREE.DirectionalLight('#ffffff', 1.3);
dirLight.position.set(40, 80, 30);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 220;
const d = 100;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
scene.add(dirLight);
scene.add(dirLight.target);

// 48 background skyline pillars rendered in 1 draw call via InstancedMesh
const pillarCount = 48;
const pillarGeo = new THREE.BoxGeometry(1, 1, 1);
const pillarMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
const pillarInstances = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
const dummy = new THREE.Object3D();

for (let i = 0; i < pillarCount; i++) {
  const side = i % 2 === 0 ? 1 : -1;
  const h = 45 + Math.random() * 95;
  dummy.position.set(
    side * (35 + Math.random() * 65),
    h * 0.25 - 45,
    20 - i * 7 - Math.random() * 10
  );
  dummy.scale.set(8 + Math.random() * 14, h, 8 + Math.random() * 14);
  dummy.updateMatrix();
  pillarInstances.setMatrixAt(i, dummy.matrix);
}
pillarInstances.instanceMatrix.needsUpdate = true;
scene.add(pillarInstances);

// Kill Box outer perimeter lines (starting at FLOOR_Y = -12)
function buildKillBoxVisuals() {
  const floorBaseY = -12;
  const w = KILL_BOX.maxX - KILL_BOX.minX;
  const h = KILL_BOX.maxY - floorBaseY;
  const depth = KILL_BOX.maxZ - KILL_BOX.minZ;
  const cx = (KILL_BOX.minX + KILL_BOX.maxX) / 2;
  const cy = (floorBaseY + KILL_BOX.maxY) / 2;
  const cz = (KILL_BOX.minZ + KILL_BOX.maxZ) / 2;

  const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, depth));
  const wire = new THREE.LineSegments(
    boxEdges,
    new THREE.LineBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.42 })
  );
  wire.position.set(cx, cy, cz);
  scene.add(wire);

  const laserMat = new THREE.LineBasicMaterial({
    color: '#f87171',
    transparent: true,
    opacity: 0.30
  });
  for (const yLevel of [-12, 0, 14, 28]) {
    const pts = [
      new THREE.Vector3(KILL_BOX.minX, yLevel, KILL_BOX.minZ),
      new THREE.Vector3(KILL_BOX.maxX, yLevel, KILL_BOX.minZ),
      new THREE.Vector3(KILL_BOX.maxX, yLevel, KILL_BOX.maxZ),
      new THREE.Vector3(KILL_BOX.minX, yLevel, KILL_BOX.maxZ),
      new THREE.Vector3(KILL_BOX.minX, yLevel, KILL_BOX.minZ)
    ];
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), laserMat));
  }
}
buildKillBoxVisuals();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});