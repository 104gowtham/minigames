import * as THREE from 'three';
import { KILL_BOX, PLAYER_CONSTANTS } from '../config.js';
import { sfx } from '../audio/SoundFX.js';
import { platforms, checkpoints, orbs, finishObj } from '../world/level.js';
import { FLOOR_Y } from '../world/floor.js';
import { spawnRing, spawnSparks } from '../world/vfx.js';

export const player = {
  pos: new THREE.Vector3(0, 0.6, 2),
  vel: new THREE.Vector3(0, 0, 0),
  radius: PLAYER_CONSTANTS.RADIUS,
  height: PLAYER_CONSTANTS.HEIGHT,
  eyeHeight: 1.55,
  impactDip: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  rollSpinKick: 0,
  onGround: false,
  standingPlat: null,
  coyoteTimer: 0,

  activeAction: 'NONE',
  actionLockTimer: 0,
  heavyLandTimer: 0,

  bulletJumpAvailable: true,
  airJumpAvailable: 1,
  airRollAvailable: true,
  airKickAvailable: true,
  wallHopsRemaining: 3,
  glideEnergy: 3.0,
  wallLatchEnergy: 4.0,

  touchingWall: false,
  wallNormal: new THREE.Vector3(),
  wallLatchLockout: 0,
  wallHopCooldown: 0,
  aimGlideLockout: 0,
  aimGliding: false,
  efficientGlide: false,
  slideTimer: 0,
  slideCooldown: 0,
  rollTimer: 0,
  rollCooldown: 0,
  meteorSlam: false,
  boostTimer: 0,

  lastNormalJumpTime: 0,
  lastJumpKind: null
};

export function registerParkourCombos(combos, camera, getDifficulty) {
  combos.registerCombo({
    name: 'HYPER SLINGSHOT!',
    steps: ['ROLL', 'SLIDE', 'BULLET_JUMP'],
    maxStepGapMs: 850,
    color: '#c084fc',
    onTrigger: () => {
      player.vel.multiplyScalar(1.22);
      const fxPos = player.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      spawnRing(fxPos, dir, '#c084fc', 3.6, 0.42);
      sfx.comboChime();
    }
  });

  combos.registerCombo({
    name: 'WALL SLING!',
    steps: ['WALL_LATCH', 'BULLET_JUMP'],
    maxStepGapMs: 700,
    color: '#f472b6',
    onTrigger: () => {
      player.vel.multiplyScalar(1.14);
      player.glideEnergy = getDifficulty().maxGlideEnergy;
      sfx.comboChime();
    }
  });

  combos.registerCombo({
    name: 'SKYGLIDE CHAIN!',
    steps: ['BULLET_JUMP', 'ROLL', 'AIM_GLIDE'],
    maxStepGapMs: 950,
    color: '#38bdf8',
    onTrigger: () => {
      player.efficientGlide = true;
      sfx.comboChime();
    }
  });

  combos.registerCombo({
    name: 'METEOR SLAM!',
    steps: [['BULLET_JUMP', 'DOUBLE_JUMP'], 'SLAM'],
    maxStepGapMs: 1100,
    color: '#fb923c',
    onTrigger: () => {
      player.meteorSlam = true;
      player.vel.y = -46.0;
      sfx.comboChime();
    }
  });
}

export function resetPlayerState(spawnPoint, { ragdoll, combos, mouseLook, difficulty }) {
  ragdoll.hide();
  player.pos.copy(spawnPoint);
  player.vel.set(0, 0, 0);
  mouseLook.resetAngles(0, 0);
  player.roll = 0; player.rollSpinKick = 0;
  player.impactDip = 0;
  player.activeAction = 'NONE';
  player.actionLockTimer = 0;
  player.heavyLandTimer = 0;
  player.bulletJumpAvailable = true;
  player.airJumpAvailable = 1;
  player.airRollAvailable = true;
  player.airKickAvailable = true;
  player.wallHopsRemaining = difficulty.maxWallHops;
  player.glideEnergy = difficulty.maxGlideEnergy;
  player.wallLatchEnergy = difficulty.maxLatchEnergy;
  player.wallLatchLockout = 0;
  player.wallHopCooldown = 0;
  player.aimGlideLockout = 0;
  player.aimGliding = false;
  player.efficientGlide = false;
  player.slideTimer = 0;
  player.rollTimer = 0;
  player.meteorSlam = false;
  player.boostTimer = 0;
  combos.clear();
}

function isActionLocked() {
  return player.activeAction === 'HEAVY_LAND' ||
         player.activeAction === 'SLAM' ||
         (player.activeAction === 'ROLL' && player.rollTimer > 0) ||
         (player.activeAction === 'BULLET_JUMP' && player.actionLockTimer > 0);
}

function trySlide(now, input, combos, fromImpact = false, impactSpeed = 0) {
  if (isActionLocked() || player.activeAction === 'SLIDE' || player.activeAction === 'WALL_LATCH') return;
  if (player.onGround && (fromImpact || player.slideCooldown <= 0)) {
    input.consumeBuffer('CROUCH');
    player.activeAction = 'SLIDE';
    player.slideTimer = fromImpact ? 0.56 : 0.50;
    player.slideCooldown = 0.70;
    const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
    const minSlideSpeed = fromImpact ? Math.min(22.0, 15.5 + Math.abs(impactSpeed) * 0.2) : 16.5;

    if (horizSpeed > 4.0) {
      const boost = Math.max(horizSpeed, minSlideSpeed);
      player.vel.x = (player.vel.x / horizSpeed) * boost;
      player.vel.z = (player.vel.z / horizSpeed) * boost;
    } else {
      player.vel.x = fwd.x * (fromImpact ? minSlideSpeed : 13.5);
      player.vel.z = fwd.z * (fromImpact ? minSlideSpeed : 13.5);
    }
    combos.record('SLIDE', now, fromImpact ? 'IMPACT NEGATED! (SLIDE)' : null, '#38bdf8');
    if (fromImpact) sfx.negateLand();
    else sfx.slide();
  }
}

function tryRoll(now, input, combos, charRig, fromImpact = false) {
  if (isActionLocked()) return;
  if (!fromImpact && player.rollCooldown > 0) return;
  if (!player.onGround && !player.airRollAvailable) return;

  input.consumeBuffer('ROLL');
  if (!player.onGround) player.airRollAvailable = false;
  if (player.activeAction === 'WALL_LATCH') player.wallLatchLockout = 0.32;

  player.activeAction = 'ROLL';
  player.rollTimer = 0.24;
  player.rollCooldown = 0.65;
  player.slideTimer = 0;
  player.aimGliding = false;
  charRig.spinAngle = 0;

  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const wish = new THREE.Vector3();
  if (input.isDown('MOVE_FWD')) wish.add(fwd);
  if (input.isDown('MOVE_BACK')) wish.sub(fwd);
  if (input.isDown('MOVE_RIGHT')) wish.add(right);
  if (input.isDown('MOVE_LEFT')) wish.sub(right);
  const dashDir = wish.lengthSq() > 0 ? wish.normalize() : fwd;

  const currentAlongDash = player.vel.x * dashDir.x + player.vel.z * dashDir.z;
  const rollSpeed = Math.max(20.5, currentAlongDash);
  player.vel.x = dashDir.x * rollSpeed;
  player.vel.z = dashDir.z * rollSpeed;

  if (!player.onGround && player.vel.y > 0) player.vel.y *= 0.75;
  else if (!player.onGround && player.vel.y < -3.0) player.vel.y *= 0.45;

  player.rollSpinKick = 0.35;
  spawnRing(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), dashDir, '#34d399', 1.8, 0.25);
  combos.record('ROLL', now, fromImpact ? 'IMPACT NEGATED! (ROLL)' : null, '#34d399');
  if (fromImpact) sfx.negateLand();
  else sfx.roll();
}

function tryGroundSlam(now, input, combos) {
  if (player.onGround || isActionLocked() || player.activeAction === 'WALL_LATCH') return;
  input.consumeBuffer('SLAM');
  player.activeAction = 'SLAM';
  player.meteorSlam = false;
  player.aimGliding = false;
  player.slideTimer = 0;
  player.vel.set(0, -38.0, 0);
  combos.record('SLAM', now);
  sfx.slamStart();
}

function executeBulletJump(now, input, combos, camera, charRig, fromAir = false, fromImpact = false) {
  const lookDir = new THREE.Vector3();
  camera.getWorldDirection(lookDir);

  if (player.activeAction === 'WALL_LATCH' || player.touchingWall) {
    player.wallLatchLockout = 0.34;
    const intoWall = lookDir.x * player.wallNormal.x + lookDir.z * player.wallNormal.z;
    if (intoWall < 0.2) {
      lookDir.x += player.wallNormal.x * 0.35;
      lookDir.z += player.wallNormal.z * 0.35;
      lookDir.normalize();
    }
  }

  const launchSpeed = 24.5;
  player.vel.x = lookDir.x * launchSpeed;
  player.vel.z = lookDir.z * launchSpeed;
  player.vel.y = Math.max(lookDir.y * launchSpeed + 4.5, 10.2);

  player.onGround = false;
  player.standingPlat = null;
  player.coyoteTimer = 0;
  player.slideTimer = 0;
  player.aimGliding = false;
  player.activeAction = 'BULLET_JUMP';
  player.actionLockTimer = 0.18;
  player.aimGlideLockout = 0.18;
  charRig.spinAngle = 0;

  player.bulletJumpAvailable = false;
  if (fromAir) player.airJumpAvailable = 0;

  player.lastNormalJumpTime = 0;
  player.rollSpinKick = -0.45;
  input.consumeBuffer('JUMP');
  input.consumeBuffer('CROUCH');

  const fxPos = player.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
  spawnRing(fxPos, lookDir, '#fbbf24', 2.8, 0.36);
  spawnSparks(fxPos, '#38bdf8', 14, 10);

  combos.record('BULLET_JUMP', now, fromImpact ? 'IMPACT NEGATED! (LAUNCH)' : null, '#fde047');
  sfx.bulletJump(combos.lastComboBanner === 'HYPER SLINGSHOT!');
}

function handleGroundTouchdown({ impactVelY, wasOnGround, plat, now, dt, difficulty, input, combos, camera, charRig, mouseLook }) {
  player.bulletJumpAvailable = true;
  player.airJumpAvailable = 1;
  player.airRollAvailable = true;
  player.airKickAvailable = true;
  player.wallHopsRemaining = difficulty.maxWallHops;
  player.glideEnergy = Math.min(difficulty.maxGlideEnergy, player.glideEnergy + dt * 3.5);
  player.wallLatchEnergy = Math.min(difficulty.maxLatchEnergy, player.wallLatchEnergy + dt * 4.0);
  player.efficientGlide = false;

  if (player.activeAction === 'SLAM') {
    const mega = player.meteorSlam;
    player.activeAction = 'NONE';
    player.meteorSlam = false;
    spawnRing(player.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), null, mega ? '#fb923c' : '#fbbf24', mega ? 5.6 : 4.0, 0.45);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), mega ? '#fb923c' : '#fbbf24', mega ? 26 : 16, 14);
    if (mega) player.boostTimer = 0.7;
    sfx.slamImpact(mega);
  } else if (plat?.type === 'bounce') {
    player.vel.y = plat.bounceVel;
    player.onGround = false;
    player.standingPlat = null;
    player.activeAction = 'NONE';
    spawnRing(player.pos.clone(), null, '#06b6d4', 2.4, 0.3);
    sfx.bounce();
  } else if (!wasOnGround && impactVelY <= difficulty.heavyLandVelY) {
    const hasJumpBuf = input.hasBuffered('JUMP', now);
    const hasCrouch = input.isDown('CROUCH') || input.hasBuffered('CROUCH', now);
    const hasRoll = player.activeAction === 'ROLL' || input.hasBuffered('ROLL', now);

    if (hasJumpBuf && hasCrouch) {
      executeBulletJump(now, input, combos, camera, charRig, false, true);
    } else if (hasRoll) {
      if (player.activeAction === 'ROLL') {
        combos.record('ROLL', now, 'IMPACT NEGATED! (ROLL)', '#34d399');
        sfx.negateLand();
      } else {
        tryRoll(now, input, combos, charRig, true);
      }
    } else if (hasJumpBuf) {
      player.vel.y = 11.2;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.activeAction = 'NONE';
      player.lastNormalJumpTime = now;
      player.lastJumpKind = 'ground';
      input.consumeBuffer('JUMP');
      combos.record('RECOVERY_JUMP', now, 'IMPACT NEGATED! (JUMP)', '#38bdf8');
      spawnRing(player.pos.clone(), null, '#38bdf8', 1.8, 0.24);
      sfx.negateLand();
      sfx.jump();
    } else if (hasCrouch) {
      trySlide(now, input, combos, true, impactVelY);
    } else {
      player.activeAction = 'HEAVY_LAND';
      player.heavyLandTimer = difficulty.heavyLandLock;
      player.vel.x *= 0.15;
      player.vel.z *= 0.15;
      player.impactDip = -0.52;
      mouseLook.nudgePitch(-0.14);
      spawnRing(player.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), null, '#ef4444', 3.4, 0.36);
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.15, 0)), '#ef4444', 16, 10);
      sfx.heavyLand();
    }
  } else if (!wasOnGround && input.isDown('CROUCH') && Math.hypot(player.vel.x, player.vel.z) > 6.5) {
    trySlide(now, input, combos, false);
  }

  if (plat?.type === 'speed' && player.activeAction !== 'HEAVY_LAND') {
    if (player.boostTimer < 0.7) sfx.boost();
    player.boostTimer = 0.9;
    player.vel.z = Math.min(player.vel.z, -21.0);
  }
}

function boxOverlapXZ(px, pz, r, plat) {
  return (px + r > plat.x - plat.w / 2 && px - r < plat.x + plat.w / 2 &&
          pz + r > plat.z - plat.d / 2 && pz - r < plat.z + plat.d / 2);
}

export function stepPhysics(dt, now, ctx) {
  const {
    input, combos, camera, charRig, mouseLook, difficulty,
    onRespawn, onDeath, onWin, onToggleMute, onToggleCam,
    onCheckpoint, onOrbCollected
  } = ctx;

  if (input.justPressed('RESPAWN')) onRespawn();
  if (input.justPressed('RAGDOLL')) {
    onDeath('MANUAL SELF-DESTRUCT — RAGDOLL TEST');
    return;
  }
  if (input.justPressed('MUTE')) onToggleMute();
  if (input.justPressed('CAM_TOGGLE')) onToggleCam();

  if (player.onGround && player.standingPlat) {
    player.pos.x += player.standingPlat.dx;
    player.pos.y += player.standingPlat.dy;
    player.pos.z += player.standingPlat.dz;
  }

  if (player.actionLockTimer > 0) player.actionLockTimer = Math.max(0, player.actionLockTimer - dt);
  if (player.wallLatchLockout > 0) player.wallLatchLockout = Math.max(0, player.wallLatchLockout - dt);
  if (player.wallHopCooldown > 0) player.wallHopCooldown = Math.max(0, player.wallHopCooldown - dt);
  if (player.aimGlideLockout > 0) player.aimGlideLockout = Math.max(0, player.aimGlideLockout - dt);
  if (player.slideCooldown > 0) player.slideCooldown = Math.max(0, player.slideCooldown - dt);
  if (player.rollCooldown > 0) player.rollCooldown = Math.max(0, player.rollCooldown - dt);
  if (player.boostTimer > 0) player.boostTimer = Math.max(0, player.boostTimer - dt);

  if (player.heavyLandTimer > 0) {
    player.heavyLandTimer = Math.max(0, player.heavyLandTimer - dt);
    if (player.heavyLandTimer === 0 && player.activeAction === 'HEAVY_LAND') player.activeAction = 'NONE';
  }
  if (player.slideTimer > 0) {
    player.slideTimer = Math.max(0, player.slideTimer - dt);
    if (player.slideTimer === 0 && player.activeAction === 'SLIDE') player.activeAction = 'NONE';
  }
  if (player.rollTimer > 0) {
    player.rollTimer = Math.max(0, player.rollTimer - dt);
    if (player.rollTimer === 0 && player.activeAction === 'ROLL') player.activeAction = 'NONE';
  }
  if (player.activeAction === 'BULLET_JUMP' && player.actionLockTimer === 0) {
    player.activeAction = 'NONE';
  }

  player.rollSpinKick = THREE.MathUtils.lerp(player.rollSpinKick, 0, Math.min(1, 10 * dt));
  player.impactDip = THREE.MathUtils.lerp(player.impactDip, 0, Math.min(1, 9 * dt));

  if (input.justPressed('CROUCH')) {
    if (player.onGround) trySlide(now, input, combos);
    else if (!isActionLocked() && player.activeAction !== 'WALL_LATCH' && player.airKickAvailable) {
      player.airKickAvailable = false;
    }
  }
  if (input.hasBuffered('ROLL', now)) tryRoll(now, input, combos, charRig);
  if (input.hasBuffered('SLAM', now)) tryGroundSlam(now, input, combos);

  if (input.justPressed('CROUCH') && !isActionLocked() && player.bulletJumpAvailable && (now - player.lastNormalJumpTime <= 80)) {
    if (player.lastJumpKind === 'double') player.airJumpAvailable = 1;
    executeBulletJump(now, input, combos, camera, charRig, player.lastJumpKind === 'double');
  }

  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const wish = new THREE.Vector3();
  if (input.isDown('MOVE_FWD')) wish.add(fwd);
  if (input.isDown('MOVE_BACK')) wish.sub(fwd);
  if (input.isDown('MOVE_RIGHT')) wish.add(right);
  if (input.isDown('MOVE_LEFT')) wish.sub(right);
  if (wish.lengthSq() > 0) wish.normalize();

  player.touchingWall = false;
  player.wallNormal.set(0, 0, 0);
  if (!player.onGround) {
    for (const p of platforms) {
      const minY = p.y - p.h / 2, maxY = p.y + p.h / 2;
      if (player.pos.y + player.height - 0.25 <= minY || player.pos.y + 0.35 >= maxY) continue;
      const minX = p.x - p.w / 2, maxX = p.x + p.w / 2;
      const minZ = p.z - p.d / 2, maxZ = p.z + p.d / 2;

      if (player.pos.z + player.radius > minZ && player.pos.z - player.radius < maxZ) {
        if (Math.abs((player.pos.x - player.radius) - maxX) < 0.25) { player.touchingWall = true; player.wallNormal.set(1, 0, 0); break; }
        if (Math.abs((player.pos.x + player.radius) - minX) < 0.25) { player.touchingWall = true; player.wallNormal.set(-1, 0, 0); break; }
      }
      if (player.pos.x + player.radius > minX && player.pos.x - player.radius < maxX) {
        if (Math.abs((player.pos.z - player.radius) - maxZ) < 0.25) { player.touchingWall = true; player.wallNormal.set(0, 0, 1); break; }
        if (Math.abs((player.pos.z + player.radius) - minZ) < 0.25) { player.touchingWall = true; player.wallNormal.set(0, 0, -1); break; }
      }
    }
  }

  const canLatch = player.touchingWall && input.isDown('AIM') && player.wallLatchEnergy > 0 &&
                   player.wallLatchLockout === 0 && !isActionLocked();
  if (canLatch) {
    const wasLatched = player.activeAction === 'WALL_LATCH';
    player.activeAction = 'WALL_LATCH';
    player.wallLatchEnergy = Math.max(0, player.wallLatchEnergy - dt);
    player.vel.set(0, 0, 0);
    if (!wasLatched) {
      player.bulletJumpAvailable = true;
      combos.record('WALL_LATCH', now);
      sfx.wallLatch();
    }
  } else if (player.activeAction === 'WALL_LATCH') {
    player.activeAction = 'NONE';
  }

  const prevGliding = player.aimGliding;
  player.aimGliding = (!player.onGround && player.activeAction !== 'WALL_LATCH' && !isActionLocked() &&
                       player.aimGlideLockout === 0 && input.isDown('AIM') && player.glideEnergy > 0);
  if (player.aimGliding) {
    if (!prevGliding) combos.record('AIM_GLIDE', now);
    const drainRate = player.efficientGlide ? 0.5 : 1.0;
    player.glideEnergy = Math.max(0, player.glideEnergy - dt * drainRate);
  }

  if (player.activeAction !== 'WALL_LATCH') {
    const sprinting = input.isDown('SPRINT');
    let maxSpeed = sprinting ? 14.2 : 9.2;
    if (player.boostTimer > 0) maxSpeed = Math.max(maxSpeed, 21.0);

    if (player.activeAction === 'HEAVY_LAND') {
      player.vel.x *= Math.pow(0.03, dt);
      player.vel.z *= Math.pow(0.03, dt);
    } else if (player.activeAction === 'SLAM') {
      player.vel.x *= 0.85; player.vel.z *= 0.85;
    } else if (player.activeAction === 'ROLL') {
      player.vel.x *= Math.pow(0.88, dt); player.vel.z *= Math.pow(0.88, dt);
    } else if (player.activeAction === 'SLIDE') {
      player.vel.x *= Math.pow(0.65, dt); player.vel.z *= Math.pow(0.65, dt);
    } else {
      const flyingKick = !player.onGround && input.isDown('CROUCH') && !player.airKickAvailable;
      if (!flyingKick) {
        const accel = player.onGround ? 15.0 : (player.aimGliding ? 11.5 : 6.0);
        const currHoriz = Math.hypot(player.vel.x, player.vel.z);
        const effectiveMax = (!player.onGround && currHoriz > maxSpeed) ? currHoriz * 0.992 : maxSpeed;
        player.vel.x = THREE.MathUtils.lerp(player.vel.x, wish.x * effectiveMax, Math.min(1, accel * dt));
        player.vel.z = THREE.MathUtils.lerp(player.vel.z, wish.z * effectiveMax, Math.min(1, accel * dt));
      }
    }

    const GRAVITY = 28.0;
    if (player.aimGliding) {
      player.vel.y -= GRAVITY * 0.22 * dt;
      if (player.vel.y < -2.6) player.vel.y = -2.6;
    } else {
      player.vel.y -= GRAVITY * dt;
    }

    if (player.touchingWall && player.vel.y < -2.4 && player.activeAction !== 'SLAM') {
      player.vel.y = -2.4;
    }
  }

  if (player.onGround) player.coyoteTimer = 0.14;
  else player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);

  if (input.hasBuffered('JUMP', now) && !isActionLocked()) {
    const crouchChord = input.isDown('CROUCH') || input.wasPressedWithin('CROUCH', 180, now) || player.activeAction === 'SLIDE';

    if (player.coyoteTimer > 0) {
      if (crouchChord && player.bulletJumpAvailable) {
        executeBulletJump(now, input, combos, camera, charRig, false);
      } else {
        player.vel.y = 11.2;
        player.onGround = false;
        player.coyoteTimer = 0;
        player.slideTimer = 0;
        player.activeAction = 'NONE';
        player.lastNormalJumpTime = now;
        player.lastJumpKind = 'ground';
        input.consumeBuffer('JUMP');
        sfx.jump();
      }
    } else if (player.activeAction === 'WALL_LATCH' || (player.touchingWall && player.wallHopCooldown === 0)) {
      if (crouchChord && player.bulletJumpAvailable) {
        executeBulletJump(now, input, combos, camera, charRig, false);
      } else if (player.wallHopsRemaining > 0) {
        player.wallHopsRemaining--;
        player.wallHopCooldown = 0.28;
        player.wallLatchLockout = 0.30;
        player.activeAction = 'NONE';
        player.vel.y = 11.5;
        player.vel.x = player.wallNormal.x * 11.0 + fwd.x * 6.0;
        player.vel.z = player.wallNormal.z * 11.0 + fwd.z * 6.0;
        player.bulletJumpAvailable = true;
        player.airJumpAvailable = 1;
        player.lastNormalJumpTime = now;
        player.lastJumpKind = 'wall';
        input.consumeBuffer('JUMP');
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), '#f472b6', 8, 6);
        combos.record('WALL_HOP', now);
        sfx.wallHop();
      }
    } else {
      if (crouchChord && player.bulletJumpAvailable && player.airJumpAvailable > 0) {
        executeBulletJump(now, input, combos, camera, charRig, true);
      } else if (player.airJumpAvailable > 0) {
        player.vel.y = 10.6;
        player.airJumpAvailable = 0;
        player.bulletJumpAvailable = false;
        player.lastNormalJumpTime = now;
        player.lastJumpKind = 'double';
        input.consumeBuffer('JUMP');
        spawnRing(player.pos.clone(), null, '#38bdf8', 1.4, 0.22);
        combos.record('DOUBLE_JUMP', now);
        sfx.doubleJump();
      }
    }
  }

  // Axis-separated collision: X -> Z -> Y
  const r = player.radius, h = player.height;
  const yMinCheck = () => player.pos.y + 0.08;
  const yMaxCheck = () => player.pos.y + h - 0.05;

  player.pos.x += player.vel.x * dt;
  for (const p of platforms) {
    if (yMaxCheck() <= p.y - p.h / 2 || yMinCheck() >= p.y + p.h / 2) continue;
    if (player.pos.z + r <= p.z - p.d / 2 || player.pos.z - r >= p.z + p.d / 2) continue;
    const minX = p.x - p.w / 2, maxX = p.x + p.w / 2;
    if (player.pos.x + r > minX && player.pos.x - r < maxX) {
      if (player.vel.x > 0) player.pos.x = minX - r;
      else if (player.vel.x < 0) player.pos.x = maxX + r;
      player.vel.x = 0;
    }
  }

  player.pos.z += player.vel.z * dt;
  for (const p of platforms) {
    if (yMaxCheck() <= p.y - p.h / 2 || yMinCheck() >= p.y + p.h / 2) continue;
    if (player.pos.x + r <= p.x - p.w / 2 || player.pos.x - r >= p.x + p.w / 2) continue;
    const minZ = p.z - p.d / 2, maxZ = p.z + p.d / 2;
    if (player.pos.z + r > minZ && player.pos.z - r < maxZ) {
      if (player.vel.z > 0) player.pos.z = minZ - r;
      else if (player.vel.z < 0) player.pos.z = maxZ + r;
      player.vel.z = 0;
    }
  }

  player.pos.y += player.vel.y * dt;
  const wasOnGround = player.onGround;
  player.onGround = false;
  player.standingPlat = null;

  for (const p of platforms) {
    if (!boxOverlapXZ(player.pos.x, player.pos.z, r - 0.02, p)) continue;
    const minY = p.y - p.h / 2, maxY = p.y + p.h / 2;

    if (player.pos.y < maxY && player.pos.y + h > minY) {
      if (player.vel.y <= 0 && player.pos.y >= maxY - 0.85) {
        const impactVelY = player.vel.y;
        player.pos.y = maxY;
        player.vel.y = 0;
        player.onGround = true;
        player.standingPlat = p;
        handleGroundTouchdown({ impactVelY, wasOnGround, plat: p, now, dt, difficulty, input, combos, camera, charRig, mouseLook });
      } else if (player.vel.y > 0 && player.pos.y + h <= minY + 0.6) {
        player.pos.y = minY - h;
        player.vel.y = 0;
      }
    }
  }

  // Solid non-repeating patterned floor beneath tiles
  if (!player.onGround && player.vel.y <= 0 && player.pos.y <= FLOOR_Y) {
    const impactVelY = player.vel.y;
    player.pos.y = FLOOR_Y;
    player.vel.y = 0;
    player.onGround = true;
    player.standingPlat = null;
    handleGroundTouchdown({ impactVelY, wasOnGround, plat: null, now, dt, difficulty, input, combos, camera, charRig, mouseLook });
  }

  if (player.pos.y < KILL_BOX.minY) {
    onDeath('VOID HAZARD — FELL BELOW PLAY AREA');
    return;
  }
  if (player.pos.y > KILL_BOX.maxY) {
    onDeath('UPPER CONTAINMENT — EXITED PLAY AREA');
    return;
  }
  if (player.pos.x < KILL_BOX.minX || player.pos.x > KILL_BOX.maxX ||
      player.pos.z < KILL_BOX.minZ || player.pos.z > KILL_BOX.maxZ) {
    onDeath('OUT OF BOUNDS — CROSSED KILL BOX PERIMETER');
    return;
  }

  for (const cp of checkpoints) {
    if (!cp.activated) {
      const dist = Math.hypot(player.pos.x - cp.x, player.pos.z - cp.z);
      if (dist < 3.4 && Math.abs(player.pos.y - cp.y) < 2.2) {
        cp.activated = true;
        cp.ring.material.color.set('#38bdf8');
        cp.ring.material.emissive.set('#38bdf8');
        onCheckpoint(cp);
      }
    }
  }

  for (const o of orbs) {
    if (o.collected) continue;
    const dx = player.pos.x - o.mesh.position.x;
    const dy = (player.pos.y + 0.9) - o.mesh.position.y;
    const dz = player.pos.z - o.mesh.position.z;
    if (dx * dx + dy * dy + dz * dz < 2.3) {
      o.collected = true;
      o.mesh.visible = false;
      spawnSparks(o.mesh.position, '#fde047', 10, 7);
      sfx.orb();
      onOrbCollected();
    }
  }

  if (finishObj) {
    const dx = player.pos.x - finishObj.x, dy = player.pos.y - finishObj.y, dz = player.pos.z - finishObj.z;
    if (Math.hypot(dx, dz) < finishObj.radius && Math.abs(dy) < 3.5) onWin();
  }
}