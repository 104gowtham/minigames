import * as THREE from 'three';
import { KILL_BOX } from '../config.js';

let killCamAngle = 0;

export function setKillCamStartAngle(yaw) {
  killCamAngle = yaw + Math.PI * 0.25;
}

function isPointInsideAnyPlatform(pt, platforms) {
  for (const p of platforms) {
    if (pt.x > p.x - p.w / 2 - 0.15 && pt.x < p.x + p.w / 2 + 0.15 &&
        pt.y > p.y - p.h / 2 - 0.15 && pt.y < p.y + p.h / 2 + 0.15 &&
        pt.z > p.z - p.d / 2 - 0.15 && pt.z < p.z + p.d / 2 + 0.15) {
      return true;
    }
  }
  return false;
}

function updateAmbientMeshes(simTime, orbs, checkpoints, finishObj) {
  for (const o of orbs) {
    if (!o.collected) {
      o.mesh.rotation.y = simTime * 2.4;
      o.mesh.position.y = o.baseY + Math.sin(simTime * 3 + o.mesh.position.z) * 0.25;
    }
  }
  for (const cp of checkpoints) cp.ring.rotation.y = simTime * 1.4;
  if (finishObj) {
    finishObj.crystal.rotation.y = simTime * 2.0;
    finishObj.crystal.position.y = finishObj.y + 2.2 + Math.sin(simTime * 2.5) * 0.3;
  }
}

function updateKillCam(dt, simTime, ragdoll, camera, dirLight, orbs, checkpoints, finishObj) {
  killCamAngle += dt * 0.52;
  const focus = ragdoll.getFocusPoint();
  const dist = 4.8;
  const targetCamPos = new THREE.Vector3(
    focus.x + Math.sin(killCamAngle) * dist,
    Math.max(KILL_BOX.minY + 1.2, focus.y + 2.1),
    focus.z + Math.cos(killCamAngle) * dist
  );
  camera.position.lerp(targetCamPos, Math.min(1, 5 * dt));
  camera.fov = THREE.MathUtils.lerp(camera.fov, 72, Math.min(1, 6 * dt));
  camera.updateProjectionMatrix();
  camera.lookAt(focus);

  dirLight.position.set(focus.x + 35, focus.y + 70, focus.z + 25);
  dirLight.target.position.copy(focus);
  updateAmbientMeshes(simTime, orbs, checkpoints, finishObj);
}

export function updateCameraAndHUD({
  dt, simTime, nowMs, gameState, player, thirdPerson, difficulty,
  ragdoll, dirLight, camera, platforms, orbs, checkpoints, finishObj,
  combos, input, elapsedTime
}) {
  if (gameState === 'dead') {
    updateKillCam(dt, simTime, ragdoll, camera, dirLight, orbs, checkpoints, finishObj);
    return;
  }

  const crouching = player.activeAction === 'SLIDE' || player.activeAction === 'ROLL' ||
                    player.activeAction === 'HEAVY_LAND' || (input.isDown('CROUCH') && player.onGround);
  const targetEye = crouching ? 0.85 : 1.55;
  player.eyeHeight = THREE.MathUtils.lerp(player.eyeHeight, targetEye, Math.min(1, 14 * dt));

  let targetRoll = 0;
  if (player.touchingWall || player.activeAction === 'WALL_LATCH') {
    const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    targetRoll = right.dot(player.wallNormal) * -0.18;
  } else if (player.activeAction === 'SLIDE') {
    targetRoll = -0.07;
  }

  player.roll = THREE.MathUtils.lerp(player.roll, targetRoll + player.rollSpinKick, Math.min(1, 12 * dt));

  if (thirdPerson) {
    const lookVec = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    const rightVec = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const pivot = new THREE.Vector3(
      player.pos.x + rightVec.x * 0.45,
      player.pos.y + 1.48 + player.impactDip * 0.6,
      player.pos.z + rightVec.z * 0.45
    );
    const maxDist = 4.2;
    let safePos = pivot.clone();
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const testPt = pivot.clone().addScaledVector(lookVec, -maxDist * (i / steps));
      testPt.y += 0.25 * (i / steps);
      if (isPointInsideAnyPlatform(testPt, platforms)) break;
      safePos = testPt;
    }
    camera.position.copy(safePos);
    camera.rotation.set(player.pitch, player.yaw, player.roll * 0.35);
  } else {
    const fwdX = -Math.sin(player.yaw) * 0.14;
    const fwdZ = -Math.cos(player.yaw) * 0.14;
    camera.position.set(
      player.pos.x + fwdX,
      player.pos.y + player.eyeHeight + player.impactDip,
      player.pos.z + fwdZ
    );
    camera.rotation.set(player.pitch, player.yaw, player.roll);
  }

  const speed = Math.hypot(player.vel.x, player.vel.z);
  let targetFov = 75 + Math.min(24, Math.max(0, (speed - 9.0) * 1.6));
  if (player.aimGliding || player.activeAction === 'WALL_LATCH') targetFov = 61;
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, 10 * dt));
  camera.updateProjectionMatrix();

  dirLight.position.set(player.pos.x + 35, player.pos.y + 70, player.pos.z + 25);
  dirLight.target.position.copy(player.pos);
  updateAmbientMeshes(simTime, orbs, checkpoints, finishObj);

  document.getElementById('speed-val').textContent = `${speed.toFixed(1)} m/s`;

  const canBulletDisplay = player.bulletJumpAvailable && (player.onGround || player.activeAction === 'WALL_LATCH' || player.airJumpAvailable > 0);
  document.getElementById('bullet-fill').style.opacity = canBulletDisplay ? '1' : '0.15';
  document.getElementById('bullet-fill').style.transform = `scaleX(${canBulletDisplay ? 1 : 0.15})`;

  document.getElementById('double-fill').style.opacity = player.airJumpAvailable > 0 ? '1' : '0.15';
  document.getElementById('double-fill').style.transform = `scaleX(${player.airJumpAvailable > 0 ? 1 : 0.15})`;

  const glideRatio = player.activeAction === 'WALL_LATCH'
    ? player.wallLatchEnergy / difficulty.maxLatchEnergy
    : player.glideEnergy / difficulty.maxGlideEnergy;
  const glideFill = document.getElementById('glide-fill');
  glideFill.style.transform = `scaleX(${Math.max(0.04, glideRatio)})`;
  glideFill.style.opacity = glideRatio > 0.05 ? '1' : '0.25';

  const canRollDisplay = (player.onGround || player.airRollAvailable) && player.rollCooldown <= 0;
  const rollFill = document.getElementById('roll-fill');
  rollFill.style.transform = `scaleX(${canRollDisplay ? 1 : 0.15})`;
  rollFill.style.opacity = canRollDisplay ? '1' : '0.22';

  const crosshair = document.getElementById('crosshair');
  crosshair.classList.toggle('wall', player.touchingWall || player.activeAction === 'WALL_LATCH');
  crosshair.classList.toggle('glide', player.aimGliding);

  const nearBoundary =
    player.pos.x < KILL_BOX.minX + 5.5 || player.pos.x > KILL_BOX.maxX - 5.5 ||
    player.pos.z < KILL_BOX.minZ + 5.5 || player.pos.z > KILL_BOX.maxZ - 5.5 ||
    player.pos.y > KILL_BOX.maxY - 6.0;

  const badge = document.getElementById('state-badge');
  if (nearBoundary) { badge.textContent = 'WARNING: PLAY AREA BOUNDARY!'; badge.style.color = '#ef4444'; badge.classList.add('active'); }
  else if (player.activeAction === 'HEAVY_LAND') { badge.textContent = 'HEAVY LANDING!'; badge.style.color = '#ef4444'; badge.classList.add('active'); }
  else if (player.activeAction === 'WALL_LATCH') { badge.textContent = 'WALL LATCHED'; badge.style.color = '#f472b6'; badge.classList.add('active'); }
  else if (player.activeAction === 'SLAM') { badge.textContent = player.meteorSlam ? 'METEOR SLAM (LOCKED)' : 'GROUND SLAM (LOCKED)'; badge.style.color = '#fb923c'; badge.classList.add('active'); }
  else if (player.activeAction === 'ROLL') { badge.textContent = 'ROLLING (LOCKED)'; badge.style.color = '#34d399'; badge.classList.add('active'); }
  else if (player.activeAction === 'BULLET_JUMP') { badge.textContent = 'BULLET JUMP!'; badge.style.color = '#fde047'; badge.classList.add('active'); }
  else if (player.aimGliding) { badge.textContent = player.efficientGlide ? 'SKYGLIDE (50% DRAIN)' : 'AIM GLIDING'; badge.style.color = '#fbbf24'; badge.classList.add('active'); }
  else if (!player.onGround && player.vel.y <= difficulty.heavyLandVelY + 2.5) { badge.textContent = 'HEAVY DROP — SLIDE / ROLL / JUMP!'; badge.style.color = '#f87171'; badge.classList.add('active'); }
  else if (player.activeAction === 'SLIDE') { badge.textContent = 'SLIDING'; badge.style.color = '#38bdf8'; badge.classList.add('active'); }
  else badge.classList.remove('active');

  const activeBox = document.getElementById('active-inputs');
  const labels = input.getActiveLabels().map((l) => l.replace('MOVE_', ''));
  activeBox.innerHTML = labels.map((l) => `<span class="input-pill">${l}</span>`).join('');

  const comboInfo = combos.getRecentChainText(nowMs);
  const comboBox = document.getElementById('combo-box');
  if (comboInfo) {
    comboBox.classList.add('show');
    const titleEl = document.getElementById('combo-title');
    titleEl.textContent = comboInfo.banner;
    titleEl.style.color = comboInfo.color;
    document.getElementById('combo-chain').textContent = comboInfo.chain;
  } else {
    comboBox.classList.remove('show');
  }

  const mins = Math.floor(elapsedTime / 60).toString().padStart(2, '0');
  const secs = (elapsedTime % 60).toFixed(2).padStart(5, '0');
  document.getElementById('timer').textContent = `${mins}:${secs}`;
}