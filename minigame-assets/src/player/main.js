import * as THREE from 'three';
import { KEY_BINDINGS, BUFFER_CONFIG, DIFFICULTIES } from './config.js';
import { sfx } from './audio/SoundFX.js';
import { InputManager } from './input/InputManager.js';
import { ComboManager } from './input/ComboManager.js';
import { MouseLook } from './input/MouseLook.js';
import { camera, renderer, dirLight } from './world/scene.js';
import { buildPatternedFloor } from './world/floor.js';
import {
  platforms, orbs, checkpoints, finishObj,
  buildCourse, updateMovingPlatforms, resetCourseObjects
} from './world/level.js';
import { spawnRing, spawnSparks, updateVFX } from './world/vfx.js';
import { charRig, updateCharacterAnimations } from './player/characterRig.js';
import { ragdoll } from './player/ragdoll.js';
import {
  player, registerParkourCombos, resetPlayerState, stepPhysics
} from './player/physics.js';
import { updateCameraAndHUD, setKillCamStartAngle } from './player/camera.js';

window.__SKYRUNNER_READY__ = true;

buildCourse();
buildPatternedFloor();

let currentDifficultyId = 'tenno';
const getDifficulty = () => DIFFICULTIES[currentDifficultyId];

const input = new InputManager(KEY_BINDINGS, BUFFER_CONFIG);
const combos = new ComboManager();
registerParkourCombos(combos, camera, getDifficulty);

const spawnPoint = new THREE.Vector3(0, 0.6, 2);
let currentCP = 0;
let orbsCollected = 0;
let deaths = 0;
let elapsedTime = 0;
let gameState = 'menu';
let thirdPerson = false;
let deathTimestamp = 0;

const overlay = document.getElementById('overlay');
const killScreen = document.getElementById('kill-screen');
const hud = document.getElementById('hud');
const playFsBtn = document.getElementById('play-fs-btn');
const playBtn = document.getElementById('play-btn');
const restartBtn = document.getElementById('restart-btn');
const killRespawnBtn = document.getElementById('kill-respawn-btn');
const killRestartBtn = document.getElementById('kill-restart-btn');
const difficultySelect = document.getElementById('difficulty-select');
const sensSlider = document.getElementById('sens-slider');
const smoothSlider = document.getElementById('smooth-slider');
const lookModeSelect = document.getElementById('look-mode-select');
const lookHint = document.getElementById('look-hint');
const diffBadge = document.getElementById('diff-badge');
const pbText = document.getElementById('pb-text');

const mouseLook = new MouseLook({
  domElement: renderer.domElement,
  player,
  lookHintEl: lookHint,
  getGameState: () => gameState,
  onUnlockPause: () => pauseGame(),
  onLockResume: () => enterPlayingState()
});

function formatRunTime(sec) {
  const mins = Math.floor(sec / 60).toString().padStart(2, '0');
  const rem = (sec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${rem}`;
}

function getPBKey(diffId = currentDifficultyId) {
  return `skyrunner_pb_${diffId}`;
}

function refreshDifficultyUI() {
  const diff = getDifficulty();
  diffBadge.textContent = diff.shortLabel;
  diffBadge.style.color = diff.color;
  diffBadge.style.borderColor = diff.color;

  const savedPB = parseFloat(localStorage.getItem(getPBKey()));
  pbText.textContent = Number.isFinite(savedPB) ? `PB: ${formatRunTime(savedPB)}` : 'PB: --:--.--';
}
refreshDifficultyUI();

function showToast(msg, color = '#fff') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.color = color;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 1600);
}

async function tryLockKeyboard() {
  const statusEl = document.getElementById('kb-lock-status');
  if (document.fullscreenElement && navigator.keyboard && typeof navigator.keyboard.lock === 'function') {
    try {
      await navigator.keyboard.lock(['KeyW', 'KeyR']);
      statusEl.innerHTML = '<span style="color:#34d399;">Ctrl+W Lock: ON (Fullscreen)</span>';
      return;
    } catch (_) {}
  }
  statusEl.innerHTML = document.fullscreenElement
    ? 'Fullscreen — Use <b>C / E + Space</b> if Ctrl+W unsupported'
    : 'Windowed Mode — Use <b>C / E + Space</b> for Bullet Jump';
}

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) {
    try { navigator.keyboard?.unlock?.(); } catch (_) {}
  }
  tryLockKeyboard();
});

window.addEventListener('beforeunload', (e) => {
  if (gameState === 'playing' || gameState === 'paused' || gameState === 'dead') {
    e.preventDefault();
    e.returnValue = '';
  }
});

function enterPlayingState() {
  gameState = 'playing';
  input.enabled = true;
  input.resetAll();
  mouseLook.clearDragState();
  overlay.style.display = 'none';
  killScreen.style.display = 'none';
  hud.style.display = 'block';
  mouseLook.updateHint();
}

function pauseGame() {
  if (gameState !== 'playing') return;
  gameState = 'paused';
  input.enabled = false;
  input.resetAll();
  mouseLook.releaseCleanly();

  document.getElementById('menu-title').textContent = 'PAUSED';
  document.getElementById('menu-subtitle').textContent = 'Take a breather, Tenno.';
  document.getElementById('victory-stats').style.display = 'none';
  playFsBtn.textContent = 'RESUME FULLSCREEN';
  playFsBtn.style.display = 'inline-block';
  playBtn.textContent = 'RESUME WINDOWED';
  playBtn.style.display = 'inline-block';
  restartBtn.style.display = 'inline-block';
  hud.style.display = 'none';
  overlay.style.display = 'flex';
}

function triggerDeath(reason) {
  if (gameState !== 'playing') return;
  gameState = 'dead';
  deaths++;
  document.getElementById('fall-text').textContent = deaths;
  deathTimestamp = performance.now();
  setKillCamStartAngle(player.yaw);

  input.enabled = false;
  input.resetAll();
  mouseLook.releaseCleanly();

  charRig.root.visible = false;
  ragdoll.spawn(player.pos, charRig.modelYaw, player.vel);

  const fxCenter = player.pos.clone().add(new THREE.Vector3(0, 0.9, 0));
  spawnRing(fxCenter, null, '#ef4444', 3.5, 0.45);
  spawnSparks(fxCenter, '#ef4444', 24, 14);
  sfx.death();

  hud.style.display = 'none';
  document.getElementById('kill-reason').textContent = reason;
  document.getElementById('kill-stats').innerHTML =
    `Checkpoint: <b>${currentCP} / 5</b> &nbsp;|&nbsp; Orbs: <b>${orbsCollected} / 15</b><br>` +
    `Run Time: <b>${formatRunTime(elapsedTime)}</b> &nbsp;|&nbsp; Total Deaths: <b>${deaths}</b>`;
  killScreen.style.display = 'flex';
}

function winGame() {
  gameState = 'won';
  input.enabled = false;
  input.resetAll();
  mouseLook.releaseCleanly();
  sfx.win();

  const diff = getDifficulty();
  const scoreTime = elapsedTime + deaths * diff.deathPenaltySec - orbsCollected * 1.5;
  let grade = 'C';
  if (scoreTime < 42) grade = 'S+';
  else if (scoreTime < 55) grade = 'S';
  else if (scoreTime < 75) grade = 'A';
  else if (scoreTime < 105) grade = 'B';

  const prevPB = parseFloat(localStorage.getItem(getPBKey()));
  const isNewPB = !Number.isFinite(prevPB) || elapsedTime < prevPB;
  if (isNewPB) {
    localStorage.setItem(getPBKey(), elapsedTime.toFixed(2));
    refreshDifficultyUI();
  }

  document.getElementById('menu-title').textContent = 'COURSE COMPLETE!';
  document.getElementById('menu-subtitle').textContent = `${diff.label} — True Tenno agility.`;
  document.getElementById('victory-stats').style.display = 'block';
  document.getElementById('victory-grade').textContent = `RANK ${grade}`;
  document.getElementById('victory-details').innerHTML =
    `Final Time: <b>${formatRunTime(elapsedTime)}</b> ${isNewPB ? '<span style="color:#fbbf24;">(NEW PB!)</span>' : ''}<br>` +
    `Orbs Collected: <b>${orbsCollected} / 15</b> &nbsp;|&nbsp; Deaths: <b>${deaths}</b>`;

  playFsBtn.style.display = 'none';
  playBtn.style.display = 'none';
  restartBtn.style.display = 'inline-block';
  hud.style.display = 'none';
  overlay.style.display = 'flex';
}

function resetPlayerAtCheckpoint() {
  resetPlayerState(spawnPoint, { ragdoll, combos, mouseLook, difficulty: getDifficulty() });
}

function resetCourse() {
  spawnPoint.set(0, 0.6, 2);
  currentCP = 0; orbsCollected = 0; deaths = 0; elapsedTime = 0;
  resetCourseObjects();
  document.getElementById('cp-text').textContent = '0 / 5';
  document.getElementById('orb-text').textContent = '0 / 15';
  document.getElementById('fall-text').textContent = '0';
  document.getElementById('timer').textContent = '00:00.00';
  resetPlayerAtCheckpoint();
}

function startWithOptions(useFullscreen = false) {
  sfx.init();
  enterPlayingState();

  if (useFullscreen && !document.fullscreenElement) {
    try {
      const fsRes = document.documentElement.requestFullscreen?.();
      if (fsRes && typeof fsRes.then === 'function') {
        fsRes.then(() => {
          tryLockKeyboard();
          if (gameState === 'playing' && !mouseLook.locked && mouseLook.prefMode === 'auto') {
            mouseLook.requestLock();
          }
        }).catch(() => {});
      }
    } catch (_) {}
  } else {
    tryLockKeyboard();
  }

  if (mouseLook.prefMode === 'auto') {
    mouseLook.requestLock();
  }
}

difficultySelect.addEventListener('change', () => {
  currentDifficultyId = difficultySelect.value;
  refreshDifficultyUI();
  resetCourse();
  if (gameState === 'paused') {
    playFsBtn.textContent = 'PLAY FULLSCREEN (Ctrl+W Safe)';
    playBtn.textContent = 'PLAY WINDOWED';
    restartBtn.style.display = 'none';
  }
});

sensSlider.addEventListener('input', () => {
  const val = parseFloat(sensSlider.value);
  mouseLook.setSensitivity(val);
  document.getElementById('sens-val').textContent = val.toFixed(2);
});

smoothSlider.addEventListener('input', () => {
  const pct = parseInt(smoothSlider.value, 10);
  mouseLook.setSmoothPct(pct);
  document.getElementById('smooth-val').textContent = `${pct}%`;
});

lookModeSelect.addEventListener('change', () => {
  mouseLook.setMode(lookModeSelect.value);
});

playFsBtn.addEventListener('click', () => startWithOptions(true));
playBtn.addEventListener('click', () => startWithOptions(false));
restartBtn.addEventListener('click', () => {
  resetCourse();
  document.getElementById('victory-stats').style.display = 'none';
  playFsBtn.style.display = 'inline-block';
  playBtn.style.display = 'inline-block';
  startWithOptions(!!document.fullscreenElement);
});

killRespawnBtn.addEventListener('click', () => {
  if (gameState !== 'dead') return;
  resetPlayerAtCheckpoint();
  startWithOptions(!!document.fullscreenElement);
});

killRestartBtn.addEventListener('click', () => {
  if (gameState !== 'dead') return;
  resetCourse();
  startWithOptions(!!document.fullscreenElement);
});

window.addEventListener('keydown', (e) => {
  if (gameState === 'playing') {
    if (e.code === 'KeyP' || (!mouseLook.locked && e.code === 'Escape')) {
      e.preventDefault();
      pauseGame();
    } else if (e.code === 'KeyL') {
      const next = mouseLook.cycleMode();
      lookModeSelect.value = next;
      showToast(`LOOK MODE: ${next.toUpperCase()}`, '#38bdf8');
    }
  } else if (gameState === 'dead' && (e.code === 'KeyR' || e.code === 'Space')) {
    e.preventDefault();
    if (performance.now() - deathTimestamp > 450) {
      resetPlayerAtCheckpoint();
      startWithOptions(!!document.fullscreenElement);
    }
  }
});

const physicsCtx = {
  input,
  combos,
  camera,
  charRig,
  mouseLook,
  difficulty: getDifficulty(),
  onRespawn: resetPlayerAtCheckpoint,
  onDeath: triggerDeath,
  onWin: winGame,
  onToggleMute: () => {
    sfx.muted = !sfx.muted;
    document.getElementById('sound-state').textContent = sfx.muted ? 'OFF' : 'ON';
  },
  onToggleCam: () => {
    thirdPerson = !thirdPerson;
    document.getElementById('cam-mode').textContent = thirdPerson ? '3RD' : '1ST';
  },
  onCheckpoint: (cp) => {
    if (cp.index > currentCP) {
      currentCP = cp.index;
      spawnPoint.set(cp.x, cp.y + 0.1, cp.z);
      document.getElementById('cp-text').textContent = `${currentCP} / 5`;
      showToast(`CHECKPOINT ${currentCP} REACHED!`, '#34d399');
      sfx.checkpoint();
    }
  },
  onOrbCollected: () => {
    orbsCollected++;
    document.getElementById('orb-text').textContent = `${orbsCollected} / 15`;
  }
};

let lastTime = performance.now();
let simTime = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const diff = getDifficulty();
  physicsCtx.difficulty = diff;

  if (gameState === 'playing') {
    simTime += dt;
    elapsedTime += dt;
    input.beginFrame(now);
    mouseLook.update(dt);
    updateMovingPlatforms(simTime, diff.platformSpeedMult);
    stepPhysics(dt, now, physicsCtx);
    updateCharacterAnimations(player, thirdPerson, gameState, dt, simTime);
    updateVFX(dt);
    updateCameraAndHUD({
      dt, simTime, nowMs: now, gameState, player, thirdPerson, difficulty: diff,
      ragdoll, dirLight, camera, platforms, orbs, checkpoints, finishObj,
      combos, input, elapsedTime
    });
  } else if (gameState === 'dead') {
    const sinceDeath = (now - deathTimestamp) / 1000;
    const timeScale = sinceDeath < 0.6 ? 0.55 + (sinceDeath / 0.6) * 0.45 : 1.0;
    const rdt = dt * timeScale;
    simTime += rdt;
    updateMovingPlatforms(simTime, diff.platformSpeedMult);
    ragdoll.step(rdt);
    updateVFX(rdt);
    updateCameraAndHUD({
      dt, simTime, nowMs: now, gameState, player, thirdPerson, difficulty: diff,
      ragdoll, dirLight, camera, platforms, orbs, checkpoints, finishObj,
      combos, input, elapsedTime
    });
  } else {
    updateCharacterAnimations(player, thirdPerson, gameState, dt, now * 0.001);
    updateVFX(dt);
    updateCameraAndHUD({
      dt, simTime, nowMs: now, gameState, player, thirdPerson, difficulty: diff,
      ragdoll, dirLight, camera, platforms, orbs, checkpoints, finishObj,
      combos, input, elapsedTime
    });
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);