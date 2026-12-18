import * as THREE from 'three';
import { scene } from '../world/scene.js';
import { mcMats, mcGeos } from '../world/textures.js';

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function buildCharacterRig() {
  const root = new THREE.Group();

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.66, 0);
  root.add(bodyPivot);

  const torso = new THREE.Mesh(mcGeos.torso, mcMats.torsoMat);
  torso.position.set(0, 0.33, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.66, 0);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(mcGeos.head, mcMats.headMats);
  head.position.set(0, 0.22, 0);
  head.castShadow = true;
  headPivot.add(head);

  function makeArm(sideSign) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.325, 0.55, 0);
    bodyPivot.add(shoulder);

    const mesh = new THREE.Mesh(mcGeos.limb, mcMats.armMat);
    mesh.position.set(0, -0.22, 0);
    mesh.castShadow = true;
    shoulder.add(mesh);
    return { shoulder };
  }

  function makeLeg(sideSign) {
    const hip = new THREE.Group();
    hip.position.set(sideSign * 0.11, 0.02, 0);
    bodyPivot.add(hip);

    const mesh = new THREE.Mesh(mcGeos.limb, mcMats.legMat);
    mesh.position.set(0, -0.35, 0);
    mesh.castShadow = true;
    hip.add(mesh);
    return { hip };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  scene.add(root);

  return {
    root,
    bodyPivot,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    stridePhase: 0,
    strideAmp: 0,
    spinAngle: 0,
    modelYaw: 0
  };
}

export const charRig = buildCharacterRig();

export function updateCharacterAnimations(player, thirdPerson, gameState, dt, simTime) {
  if (gameState === 'dead') {
    charRig.root.visible = false;
    return;
  }

  charRig.root.visible = true;
  charRig.headPivot.visible = thirdPerson;

  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  const isMoving = player.onGround && horizSpeed > 0.6 && player.activeAction === 'NONE';

  if (isMoving) {
    charRig.stridePhase += dt * (4.8 + horizSpeed * 0.92);
    charRig.strideAmp = THREE.MathUtils.lerp(
      charRig.strideAmp,
      Math.min(1.0, horizSpeed / 11.5),
      Math.min(1, 12 * dt)
    );
  } else {
    charRig.strideAmp = THREE.MathUtils.lerp(charRig.strideAmp, 0, Math.min(1, 10 * dt));
  }

  const s = Math.sin(charRig.stridePhase) * charRig.strideAmp;
  const idleSway = Math.sin(simTime * 2.2) * 0.04;

  charRig.root.position.copy(player.pos);

  let targetYaw = player.yaw;
  if (player.activeAction === 'WALL_LATCH') {
    targetYaw = Math.atan2(player.wallNormal.x, player.wallNormal.z);
  } else if (thirdPerson && player.onGround && horizSpeed > 1.5 && !player.aimGliding) {
    targetYaw = Math.atan2(-player.vel.x, -player.vel.z);
  }
  charRig.modelYaw = lerpAngle(charRig.modelYaw, targetYaw, Math.min(1, (thirdPerson ? 14 : 28) * dt));
  charRig.root.rotation.y = charRig.modelYaw;

  let pivotY = 0.66 + Math.abs(s) * 0.04;
  let bodyRotX = -0.05 * charRig.strideAmp;
  let bodyRotY = s * 0.08;
  const bodyRotZ = 0;

  const fpBias = thirdPerson ? 0 : 1.18;
  const swingScale = thirdPerson ? 1.15 : 0.62;

  let shLX = fpBias + s * swingScale + idleSway;
  let shRX = fpBias - s * swingScale - idleSway;
  let shLZ = thirdPerson ? -0.04 : -0.10;
  let shRZ = thirdPerson ? 0.04 : 0.10;

  let hipLX = -s * 0.95;
  let hipRX = s * 0.95;

  if (player.activeAction === 'BULLET_JUMP') {
    charRig.spinAngle += dt * 20.0;
    pivotY = 0.68;
    bodyRotX = -0.85;
    bodyRotY = charRig.spinAngle;
    shLX = 2.60; shRX = 2.60;
    shLZ = -0.16; shRZ = 0.16;
    hipLX = -0.35; hipRX = -0.55;
  } else if (player.activeAction === 'ROLL') {
    charRig.spinAngle += dt * 24.0;
    pivotY = 0.50;
    bodyRotX = -charRig.spinAngle;
    shLX = 1.40; shRX = 1.40;
    shLZ = -0.06; shRZ = 0.06;
    hipLX = 1.35; hipRX = 1.35;
  } else if (player.activeAction === 'SLIDE') {
    pivotY = 0.34;
    bodyRotX = 0.62;
    bodyRotY = -0.22;
    shLX = thirdPerson ? 0.95 : 1.45;
    shRX = thirdPerson ? -0.45 : 1.10;
    shLZ = -0.28; shRZ = 0.28;
    hipLX = 1.35; hipRX = -0.45;
  } else if (player.activeAction === 'WALL_LATCH') {
    pivotY = 0.66;
    bodyRotX = -0.10;
    shLX = 2.20; shRX = 2.20;
    shLZ = -0.14; shRZ = 0.14;
    hipLX = 0.50; hipRX = -0.20;
  } else if (player.activeAction === 'SLAM') {
    pivotY = 0.66;
    bodyRotX = -0.50;
    shLX = 2.75; shRX = 2.75;
    shLZ = -0.08; shRZ = 0.08;
    hipLX = -0.15; hipRX = -0.25;
  } else if (player.activeAction === 'HEAVY_LAND') {
    pivotY = 0.38;
    bodyRotX = -0.55;
    shLX = 1.10; shRX = 1.10;
    shLZ = -0.22; shRZ = 0.22;
    hipLX = 1.10; hipRX = 0.85;
  } else if (player.aimGliding) {
    pivotY = 0.66;
    bodyRotX = -0.16;
    shLX = 0.85; shLZ = -0.35;
    shRX = 1.55; shRZ = 0.08;
    hipLX = 0.35; hipRX = -0.30;
  } else if (!player.onGround) {
    pivotY = 0.66;
    bodyRotX = -0.10;
    shLX = thirdPerson ? 0.95 : 1.55;
    shRX = thirdPerson ? -0.40 : 1.10;
    shLZ = -0.16; shRZ = 0.16;
    hipLX = 0.65; hipRX = -0.45;
  }

  const rigLerp = Math.min(1, 18 * dt);
  charRig.bodyPivot.position.y = THREE.MathUtils.lerp(charRig.bodyPivot.position.y, pivotY, rigLerp);
  charRig.bodyPivot.rotation.x = THREE.MathUtils.lerp(charRig.bodyPivot.rotation.x, bodyRotX, rigLerp);
  charRig.bodyPivot.rotation.y = (player.activeAction === 'BULLET_JUMP')
    ? bodyRotY
    : THREE.MathUtils.lerp(charRig.bodyPivot.rotation.y, bodyRotY, rigLerp);
  charRig.bodyPivot.rotation.z = THREE.MathUtils.lerp(charRig.bodyPivot.rotation.z, bodyRotZ, rigLerp);

  charRig.leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(charRig.leftArm.shoulder.rotation.x, shLX, rigLerp);
  charRig.leftArm.shoulder.rotation.z = THREE.MathUtils.lerp(charRig.leftArm.shoulder.rotation.z, shLZ, rigLerp);

  charRig.rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(charRig.rightArm.shoulder.rotation.x, shRX, rigLerp);
  charRig.rightArm.shoulder.rotation.z = THREE.MathUtils.lerp(charRig.rightArm.shoulder.rotation.z, shRZ, rigLerp);

  charRig.leftLeg.hip.rotation.x = THREE.MathUtils.lerp(charRig.leftLeg.hip.rotation.x, hipLX, rigLerp);
  charRig.rightLeg.hip.rotation.x = THREE.MathUtils.lerp(charRig.rightLeg.hip.rotation.x, hipRX, rigLerp);
}