import * as THREE from 'three';
import { scene } from './scene.js';

export const FLOOR_Y = -12;

export function buildPatternedFloor() {
  const geo = new THREE.PlaneGeometry(420, 520, 1, 1);

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    metalness: 0.04
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vFloorWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vFloorWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vFloorWorldPos;

         float hash21(vec2 p) {
           p = fract(p * vec2(123.34, 456.21));
           p += dot(p, p + 45.32);
           return fract(p.x * p.y);
         }

         float noise2D(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           float a = hash21(i);
           float b = hash21(i + vec2(1.0, 0.0));
           float c = hash21(i + vec2(0.0, 1.0));
           float d = hash21(i + vec2(1.0, 1.0));
           return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
         }

         float fbmFloor(vec2 p) {
           float v = 0.0;
           float a = 0.5;
           mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
           for (int i = 0; i < 3; i++) {
             v += a * noise2D(p);
             p = rot * p * 2.03 + vec2(17.1, 31.7);
             a *= 0.5;
           }
           return v;
         }

         vec3 getPatternedFloorColor(vec2 xz) {
           float macro = fbmFloor(xz * 0.032);
           float detail = fbmFloor(xz * 0.14 + vec2(macro * 2.4, -macro * 1.9));

           vec3 colDark = vec3(0.095, 0.090, 0.110);
           vec3 colMid  = vec3(0.145, 0.135, 0.155);
           vec3 colWarm = vec3(0.195, 0.175, 0.170);

           vec3 base = mix(colDark, colMid, smoothstep(0.25, 0.75, macro));
           base = mix(base, colWarm, smoothstep(0.45, 0.88, detail) * 0.65);

           float field = macro * 3.8 + detail * 1.4;
           float bandDist = abs(fract(field) - 0.5);
           float aa = max(fwidth(field) * 1.35, 0.015);
           float vein = 1.0 - smoothstep(0.015, 0.015 + aa, bandDist);

           vec3 seamCol = vec3(0.24, 0.21, 0.20);
           base = mix(base, seamCol, vein * 0.35);

           float dist = length(xz - vec2(0.0, -130.0));
           float horizonFade = smoothstep(80.0, 240.0, dist);
           base = mix(base, vec3(0.08, 0.09, 0.13), horizonFade * 0.55);

           return base;
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         diffuseColor.rgb *= getPatternedFloorColor(vFloorWorldPos.xz);`
      );
  };

  const floorMesh = new THREE.Mesh(geo, mat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, FLOOR_Y, -130);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  return floorMesh;
}