import * as THREE from 'three';
import { KILL_BOX } from '../config.js';
import { scene } from '../world/scene.js';
import { mcMats, mcGeos } from '../world/textures.js';
import { platforms } from '../world/level.js';
import { FLOOR_Y } from '../world/floor.js';
import { sfx } from '../audio/SoundFX.js';

class RagdollSystem {
  constructor() {
    this.active = false;
    this.nodes = [];
    this.constraints = [];
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    this.accumulator = 0;
    this.impactCooldown = 0;
    this._buildVisualLimbs();
  }

  _buildVisualLimbs() {
    this.torsoMesh = new THREE.Mesh(mcGeos.torso, mcMats.torsoMat);
    this.torsoMesh.castShadow = true;
    this.group.add(this.torsoMesh);

    this.headMesh = new THREE.Mesh(mcGeos.head, mcMats.headMats);
    this.headMesh.castShadow = true;
    this.group.add(this.headMesh);

    const makePart = (mat, aIdx, bIdx) => {
      const mesh = new THREE.Mesh(mcGeos.limb, mat);
      mesh.castShadow = true;
      this.group.add(mesh);
      return { mesh, a: aIdx, b: bIdx };
    };

    this.limbMeshes = [
      makePart(mcMats.armMat, 4, 3),
      makePart(mcMats.armMat, 6, 5),
      makePart(mcMats.legMat, 8, 7),
      makePart(mcMats.legMat, 10, 9)
    ];
  }

  spawn(originPos, yaw, initVel) {
    this.active = true;
    this.accumulator = 0;
    this.impactCooldown = 0;
    this.group.visible = true;

    const minFloor = Math.max(FLOOR_Y, KILL_BOX.minY);
    const safeOrigin = new THREE.Vector3(
      THREE.MathUtils.clamp(originPos.x, KILL_BOX.minX + 0.6, KILL_BOX.maxX - 0.6),
      THREE.MathUtils.clamp(originPos.y, minFloor + 0.5, KILL_BOX.maxY - 1.8),
      THREE.MathUtils.clamp(originPos.z, KILL_BOX.minZ + 0.6, KILL_BOX.maxZ - 0.6)
    );

    const localOffsets = [
      [ 0,     0.66, 0],
      [ 0,     1.32, 0],
      [ 0,     1.76, 0],
      [-0.325, 1.32, 0],
      [-0.325, 0.66, 0],
      [ 0.325, 1.32, 0],
      [ 0.325, 0.66, 0],
      [-0.11,  0.66, 0],
      [-0.11,  0.00, 0],
      [ 0.11,  0.66, 0],
      [ 0.11,  0.00, 0]
    ];

    const rotY = new THREE.Matrix4().makeRotationY(yaw);
    const fixedDt = 1 / 60;
    const baseVel = initVel.clone();
    if (originPos.x <= KILL_BOX.minX) baseVel.x = Math.abs(baseVel.x) * 0.5 + 8;
    if (originPos.x >= KILL_BOX.maxX) baseVel.x = -Math.abs(baseVel.x) * 0.5 - 8;
    if (originPos.z <= KILL_BOX.minZ) baseVel.z = Math.abs(baseVel.z) * 0.5 + 8;
    if (originPos.z >= KILL_BOX.maxZ) baseVel.z = -Math.abs(baseVel.z) * 0.5 - 8;
    if (originPos.y >= KILL_BOX.maxY) baseVel.y = -12;

    this.nodes = localOffsets.map((off, idx) => {
      const p = new THREE.Vector3(off[0], off[1], off[2]).applyMatrix4(rotY).add(safeOrigin);
      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * (idx >= 2 ? 7.5 : 3.5),
        (Math.random() - 0.3) * 4.5,
        (Math.random() - 0.5) * (idx >= 2 ? 7.5 : 3.5)
      );
      const nodeVel = baseVel.clone().add(jitter);
      return {
        pos: p.clone(),
        oldPos: p.clone().addScaledVector(nodeVel, -fixedDt),
        radius: idx === 2 ? 0.22 : 0.12
      };
    });

    this.constraints = [];
    const link = (a, b, minOnly = false) => {
      const dist = this.nodes[a].pos.distanceTo(this.nodes[b].pos);
      this.constraints.push({ a, b, dist, minOnly });
    };

    link(0, 1); link(1, 3); link(1, 5); link(3, 5);
    link(0, 3); link(0, 5); link(0, 7); link(0, 9); link(7, 9);
    link(1, 7); link(1, 9); link(3, 7); link(5, 9);
    link(1, 2); link(3, 2); link(5, 2);
    link(3, 4); link(5, 6);
    link(7, 8); link(9, 10);
    link(0, 2, true); link(4, 6, true); link(8, 10, true);

    this._syncVisuals();
  }

  hide() {
    this.active = false;
    this.group.visible = false;
  }

  step(dt) {
    if (!this.active) return;
    if (this.impactCooldown > 0) this.impactCooldown -= dt;

    const FIXED_DT = 1 / 60;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      this.accumulator -= FIXED_DT;
      steps++;
      this._verletStep(FIXED_DT);
    }
    this._syncVisuals();
  }

  _verletStep(dt) {
    const GRAV = -28.0 * dt * dt;
    const DAMPING = 0.992;
    const minFloor = Math.max(FLOOR_Y, KILL_BOX.minY);

    for (const n of this.nodes) {
      const vx = (n.pos.x - n.oldPos.x) * DAMPING;
      const vy = (n.pos.y - n.oldPos.y) * DAMPING;
      const vz = (n.pos.z - n.oldPos.z) * DAMPING;
      n.oldPos.copy(n.pos);
      n.pos.x += vx;
      n.pos.y += vy + GRAV;
      n.pos.z += vz;
    }

    for (let iter = 0; iter < 8; iter++) {
      for (const c of this.constraints) {
        const na = this.nodes[c.a], nb = this.nodes[c.b];
        const dx = nb.pos.x - na.pos.x;
        const dy = nb.pos.y - na.pos.y;
        const dz = nb.pos.z - na.pos.z;
        const d = Math.hypot(dx, dy, dz) || 0.0001;
        if (c.minOnly && d >= c.dist) continue;
        const diff = (d - c.dist) / d * 0.5;
        na.pos.x += dx * diff; na.pos.y += dy * diff; na.pos.z += dz * diff;
        nb.pos.x -= dx * diff; nb.pos.y -= dy * diff; nb.pos.z -= dz * diff;
      }

      for (const n of this.nodes) {
        const r = n.radius;
        if (n.pos.y - r < minFloor) {
          const vy = n.pos.y - n.oldPos.y;
          n.pos.y = minFloor + r;
          n.oldPos.y = n.pos.y + vy * 0.32;
          n.oldPos.x = THREE.MathUtils.lerp(n.oldPos.x, n.pos.x, 0.25);
          n.oldPos.z = THREE.MathUtils.lerp(n.oldPos.z, n.pos.z, 0.25);
          if (iter === 0 && Math.abs(vy) > 0.14 && this.impactCooldown <= 0) {
            this.impactCooldown = 0.12;
            sfx.ragdollImpact();
          }
        }
        if (n.pos.x - r < KILL_BOX.minX) { n.pos.x = KILL_BOX.minX + r; n.oldPos.x = n.pos.x + (n.pos.x - n.oldPos.x) * 0.4; }
        if (n.pos.x + r > KILL_BOX.maxX) { n.pos.x = KILL_BOX.maxX - r; n.oldPos.x = n.pos.x + (n.pos.x - n.oldPos.x) * 0.4; }
        if (n.pos.z - r < KILL_BOX.minZ) { n.pos.z = KILL_BOX.minZ + r; n.oldPos.z = n.pos.z + (n.pos.z - n.oldPos.z) * 0.4; }
        if (n.pos.z + r > KILL_BOX.maxZ) { n.pos.z = KILL_BOX.maxZ - r; n.oldPos.z = n.pos.z + (n.pos.z - n.oldPos.z) * 0.4; }

        for (const p of platforms) {
          const minX = p.x - p.w / 2 - r, maxX = p.x + p.w / 2 + r;
          const minY = p.y - p.h / 2 - r, maxY = p.y + p.h / 2 + r;
          const minZ = p.z - p.d / 2 - r, maxZ = p.z + p.d / 2 + r;
          if (n.pos.x > minX && n.pos.x < maxX &&
              n.pos.y > minY && n.pos.y < maxY &&
              n.pos.z > minZ && n.pos.z < maxZ) {
            const dx1 = n.pos.x - minX, dx2 = maxX - n.pos.x;
            const dy1 = n.pos.y - minY, dy2 = maxY - n.pos.y;
            const dz1 = n.pos.z - minZ, dz2 = maxZ - n.pos.z;
            const m = Math.min(dx1, dx2, dy1, dy2, dz1, dz2);
            if (m === dy2) {
              const vy = n.pos.y - n.oldPos.y;
              n.pos.y = maxY;
              n.oldPos.y = n.pos.y + vy * 0.32;
              n.oldPos.x = THREE.MathUtils.lerp(n.oldPos.x, n.pos.x, 0.25);
              n.oldPos.z = THREE.MathUtils.lerp(n.oldPos.z, n.pos.z, 0.25);
            } else if (m === dy1) { n.pos.y = minY; }
            else if (m === dx1) { n.pos.x = minX; }
            else if (m === dx2) { n.pos.x = maxX; }
            else if (m === dz1) { n.pos.z = minZ; }
            else { n.pos.z = maxZ; }
          }
        }
      }
    }
  }

  _syncVisuals() {
    const upVec = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();

    for (const limb of this.limbMeshes) {
      const a = this.nodes[limb.a].pos;
      const b = this.nodes[limb.b].pos;
      limb.mesh.position.copy(a).lerp(b, 0.5);
      dir.subVectors(b, a);
      if (dir.lengthSq() > 1e-8) {
        dir.normalize();
        limb.mesh.quaternion.setFromUnitVectors(upVec, dir);
      }
    }

    const pelvis = this.nodes[0].pos;
    const chest = this.nodes[1].pos;
    const headTop = this.nodes[2].pos;
    const shL = this.nodes[3].pos;
    const shR = this.nodes[5].pos;

    this.torsoMesh.position.copy(pelvis).lerp(chest, 0.5);
    const tUp = new THREE.Vector3().subVectors(chest, pelvis).normalize();
    const tRight = new THREE.Vector3().subVectors(shR, shL).normalize();
    const tFwd = new THREE.Vector3().crossVectors(tRight, tUp).normalize();
    tRight.crossVectors(tUp, tFwd).normalize();
    this.torsoMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tRight, tUp, tFwd));

    this.headMesh.position.copy(chest).lerp(headTop, 0.5);
    const hUp = new THREE.Vector3().subVectors(headTop, chest).normalize();
    const hRight = new THREE.Vector3().subVectors(shR, shL).normalize();
    const hFwd = new THREE.Vector3().crossVectors(hRight, hUp).normalize();
    hRight.crossVectors(hUp, hFwd).normalize();
    this.headMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hRight, hUp, hFwd));
  }

  getFocusPoint() {
    return this.nodes[1] ? this.nodes[1].pos : new THREE.Vector3();
  }
}

export const ragdoll = new RagdollSystem();