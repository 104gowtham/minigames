import * as THREE from 'three';

function makeGridTexture(bg, line, accent = null) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  if (accent) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#431407';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  for (let y = 40; y <= 240; y += 80) {
    ctx.beginPath();
    ctx.moveTo(40, y + 30);
    ctx.lineTo(128, y - 20);
    ctx.lineTo(216, y + 30);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export const texStandard = makeGridTexture('#1e293b', '#334155', '#38bdf8');
export const texMoving = makeGridTexture('#312e81', '#4338ca', '#a78bfa');
export const texWall = makeGridTexture('#500724', '#831843', '#f472b6');
export const texCheckpoint = makeGridTexture('#064e3b', '#065f46', '#34d399');
export const texFinish = makeGridTexture('#422006', '#713f12', '#fbbf24');
export const texSpeed = makeChevronTexture();

function makePixelTex(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMinecraftMaterials() {
  const suitTex = makePixelTex(8, 12, (ctx) => {
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 8, 12);
    ctx.fillStyle = '#334155'; ctx.fillRect(1, 1, 6, 4);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 9, 8, 3);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(3, 2, 2, 3);
  });

  const headFrontTex = makePixelTex(8, 8, (ctx) => {
    ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, 8, 8);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 8, 2);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(1, 3, 6, 2);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(1, 3, 2, 1); ctx.fillRect(5, 3, 2, 1);
    ctx.fillStyle = '#0284c7'; ctx.fillRect(3, 3, 2, 1);
  });

  const armorSideTex = makePixelTex(8, 8, (ctx) => {
    ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, 8, 8);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 8, 2);
  });

  const armTex = makePixelTex(4, 12, (ctx) => {
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 4, 12);
    ctx.fillStyle = '#334155'; ctx.fillRect(0, 0, 4, 4);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(0, 8, 4, 1);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 9, 4, 3);
  });

  const legTex = makePixelTex(4, 12, (ctx) => {
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 4, 12);
    ctx.fillStyle = '#334155'; ctx.fillRect(0, 4, 4, 5);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 9, 4, 3);
  });

  const armorMat = new THREE.MeshStandardMaterial({
    map: armorSideTex,
    roughness: 0.45,
    metalness: 0.35
  });

  const headFrontMat = new THREE.MeshStandardMaterial({
    map: headFrontTex,
    emissive: '#0ea5e9',
    emissiveMap: headFrontTex,
    emissiveIntensity: 0.45,
    roughness: 0.35
  });

  return {
    headMats: [armorMat, armorMat, armorMat, armorMat, armorMat, headFrontMat],
    torsoMat: new THREE.MeshStandardMaterial({
      map: suitTex,
      emissive: '#0284c7',
      emissiveMap: suitTex,
      emissiveIntensity: 0.25,
      roughness: 0.5,
      metalness: 0.3
    }),
    armMat: new THREE.MeshStandardMaterial({
      map: armTex,
      emissive: '#0284c7',
      emissiveMap: armTex,
      emissiveIntensity: 0.2,
      roughness: 0.5,
      metalness: 0.3
    }),
    legMat: new THREE.MeshStandardMaterial({
      map: legTex,
      roughness: 0.55,
      metalness: 0.25
    })
  };
}

export const mcMats = createMinecraftMaterials();

export const mcGeos = {
  head:  new THREE.BoxGeometry(0.44, 0.44, 0.44),
  torso: new THREE.BoxGeometry(0.44, 0.66, 0.22),
  limb:  new THREE.BoxGeometry(0.22, 0.66, 0.22)
};