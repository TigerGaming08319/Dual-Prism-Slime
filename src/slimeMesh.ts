import * as THREE from 'three';
import type { JellyThemeDef } from './customization';
import { SlimeFaceSticker } from './faceTexture';
import type { SlimeExpression } from './types';

export interface JellyUniforms {
  uTime: { value: number };
  uSquash: { value: number };
  uLeanX: { value: number };
  uWobble: { value: number };
  uRimColor: { value: THREE.Color };
  uCoreColor: { value: THREE.Color };
  uRimStrength: { value: number };
  uUltraBoost: { value: number };
}

export interface SlimeVisual {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  flipRing: THREE.Mesh;
  glowDisc: THREE.Mesh;
  shieldMesh?: THREE.Mesh;
  shieldRing?: THREE.Mesh;
  uniforms: JellyUniforms;
  faceSticker?: SlimeFaceSticker;
  faceMesh?: THREE.Mesh;
  auraRing?: THREE.Mesh;
  auraRingOuter?: THREE.Mesh;
  orbitShards?: THREE.Group;
}

let cachedGlowDiscTexture: THREE.CanvasTexture | null = null;

function getSoftGlowDiscTexture(): THREE.CanvasTexture {
  if (cachedGlowDiscTexture) return cachedGlowDiscTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedGlowDiscTexture = tex;
  return tex;
}

function createJellyGeometry(radius = 0.56, widthSegments = 72, heightSegments = 54): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Sculpt into a plump, ultra-smooth glossy teardrop/dome jelly blob sitting flat on y = 0
    const ny = y / radius; // -1 .. +1
    if (ny < 0) {
      y = y * 0.42;
      const spread = 1.0 + Math.abs(ny) * 0.17;
      x *= spread;
      z *= spread;
    } else {
      const taper = 1.0 - ny * 0.08;
      x *= taper;
      z *= taper;
      y *= 1.09;
    }
    y += radius * 0.42;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createJellyMaterial(
  colorHex: number,
  emissiveHex: number,
  uniforms: JellyUniforms,
  isMerged = false
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: isMerged ? 0.52 : 0.26,
    roughness: 0.018,
    metalness: 0.05,
    transmission: isMerged ? 0.30 : 0.40,
    ior: 1.50,
    thickness: isMerged ? 2.1 : 1.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    iridescence: 1.0,
    iridescenceIOR: 1.40,
    iridescenceThicknessRange: [150, 680],
    sheen: 0.68,
    sheenRoughness: 0.16,
    sheenColor: new THREE.Color(isMerged ? 0xfff3a8 : colorHex),
    envMapIntensity: 1.85,
    transparent: true,
    opacity: isMerged ? 0.96 : 0.92,
  });

  mat.customProgramCacheKey = () => (isMerged ? 'jelly_ultra_merged_v2' : 'jelly_ultra_v2');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSquash = uniforms.uSquash;
    shader.uniforms.uLeanX = uniforms.uLeanX;
    shader.uniforms.uWobble = uniforms.uWobble;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uCoreColor = uniforms.uCoreColor;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;
    shader.uniforms.uUltraBoost = uniforms.uUltraBoost;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uTime;
      uniform float uSquash;
      uniform float uLeanX;
      uniform float uWobble;
      varying float vHeightNorm;
      varying vec3 vLocalPos;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float hNorm = clamp(transformed.y / 1.15, 0.0, 1.45);
      vHeightNorm = hNorm;
      // Volume-preserving squash & stretch
      float sy = 1.0 + uSquash;
      float sXZ = 1.0 / sqrt(max(0.45, sy));
      transformed.y *= sy;
      transformed.x *= sXZ;
      transformed.z *= sXZ;

      // Multi-harmonic organic jelly jiggle + lateral inertia tilt
      float ripple1 = sin(transformed.y * 7.8 - uTime * 10.2) * 0.044 * uWobble * hNorm;
      float ripple2 = cos(transformed.x * 6.4 + uTime * 7.8) * 0.026 * uWobble * hNorm;
      float ripple3 = sin((transformed.x + transformed.z) * 5.2 - uTime * 13.5) * 0.014 * uWobble * hNorm;
      transformed.x += ripple1 + ripple3 + uLeanX * hNorm * hNorm * 0.52;
      transformed.z += ripple2 - abs(uLeanX) * hNorm * 0.08;
      transformed.y += sin(uTime * 6.8 + transformed.x * 3.8) * 0.02 * hNorm;
      vLocalPos = transformed;`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uRimColor;
      uniform vec3 uCoreColor;
      uniform float uRimStrength;
      uniform float uUltraBoost;
      uniform float uTime;
      varying float vHeightNorm;
      varying vec3 vLocalPos;`
    );

    // High-definition candy-jelly shader: dual-exponent Fresnel rim, subsurface inner luminescence,
    // studio catchlight specular glints, and animated internal caustic shimmer
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 viewDirNorm = normalize(vViewPosition);
      vec3 nNorm = normalize(normal);
      float ndotv = clamp(abs(dot(nNorm, viewDirNorm)), 0.0, 1.0);
      float boost = mix(0.68, 1.18, uUltraBoost);

      // Silky wide Fresnel rim + razor-sharp glass-edge specular rim
      float fresnelWide = pow(1.0 - ndotv, 2.45);
      float fresnelSharp = pow(1.0 - ndotv, 5.6);

      // Subsurface-scattering-style inner translucent core glow (stronger through lower/mid jelly belly)
      float sssCore = pow(ndotv, 1.45) * (1.0 - smoothstep(0.18, 1.08, vHeightNorm));
      float sssBack = pow(1.0 - ndotv, 1.8) * smoothstep(0.15, 0.95, vHeightNorm);

      // Dual-harmonic internal liquid caustic shimmer
      float c1 = 0.5 + 0.5 * sin(vLocalPos.x * 10.5 + vLocalPos.y * 6.8 - uTime * 4.4);
      float c2 = 0.5 + 0.5 * cos(vLocalPos.z * 9.2 - vLocalPos.y * 5.6 + uTime * 3.6);
      float caustic = pow(c1 * c2, 2.2) * 0.24 * (0.35 + 0.65 * fresnelWide) * boost;

      // Crisp studio overhead catchlight speculars (iconic glossy candy-dome wet highlights)
      vec3 keyDir1 = normalize(vec3(0.32, 0.86, 0.42));
      vec3 keyDir2 = normalize(vec3(-0.46, 0.72, 0.52));
      vec3 half1 = normalize(keyDir1 + viewDirNorm);
      vec3 half2 = normalize(keyDir2 + viewDirNorm);
      float spec1 = pow(max(dot(nNorm, half1), 0.0), 72.0) * 0.95 * boost;
      float spec2 = pow(max(dot(nNorm, half2), 0.0), 36.0) * 0.32 * boost;

      float pulseGlow = 0.92 + 0.08 * sin(uTime * 5.5);

      totalEmissiveRadiance += uRimColor * fresnelWide * uRimStrength * 0.98 * pulseGlow * boost;
      totalEmissiveRadiance += mix(uRimColor, vec3(1.0), 0.68) * fresnelSharp * uRimStrength * 0.78 * boost;
      totalEmissiveRadiance += uCoreColor * (sssCore * 0.46 + sssBack * 0.22) * boost;
      totalEmissiveRadiance += uRimColor * caustic;
      totalEmissiveRadiance += vec3(1.0, 0.98, 1.0) * (spec1 + spec2);`
    );
  };

  return mat;
}

export function createSlimeVisual(
  kind: 'A' | 'B' | 'merged',
  sharedFaceSticker?: SlimeFaceSticker
): SlimeVisual {
  const root = new THREE.Group();
  const rimHex = kind === 'A' ? 0xff7ae2 : kind === 'B' ? 0x3ae8ff : 0xffd24d;
  const coreGlowHex = kind === 'A' ? 0xff66cc : kind === 'B' ? 0x3bf5ff : 0xffd24d;
  const uniforms: JellyUniforms = {
    uTime: { value: 0 },
    uSquash: { value: 0 },
    uLeanX: { value: 0 },
    uWobble: { value: 1.0 },
    uRimColor: { value: new THREE.Color(rimHex) },
    uCoreColor: { value: new THREE.Color(coreGlowHex) },
    uRimStrength: { value: kind === 'merged' ? 0.96 : 0.82 },
    uUltraBoost: { value: 1.0 },
  };

  const radius = kind === 'merged' ? 1.18 : 0.6;
  const geo = createJellyGeometry(radius, 72, 54);

  const colorHex = kind === 'A' ? 0xff289f : kind === 'B' ? 0x00c8ff : 0xff36c8;
  const emissiveHex = kind === 'A' ? 0x8f0d5b : kind === 'B' ? 0x044d78 : 0x5c18b8;

  const mat = createJellyMaterial(colorHex, emissiveHex, uniforms, kind === 'merged');
  const bodyMesh = new THREE.Mesh(geo, mat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Soft radial-gradient underglow contact disc on the reflective track
  const discGeo = new THREE.PlaneGeometry(radius * 2.55, radius * 2.55);
  const discMat = new THREE.MeshBasicMaterial({
    map: getSoftGlowDiscTexture(),
    color: rimHex,
    transparent: true,
    opacity: kind === 'merged' ? 0.55 : 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowDisc = new THREE.Mesh(discGeo, discMat);
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.y = 0.018;
  root.add(glowDisc);

  // Inner luminous crystal nucleus floating inside the translucent jelly
  const coreGeo = new THREE.OctahedronGeometry(radius * 0.34, 1);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'A' ? 0xfff0fa : kind === 'B' ? 0xe0ffff : 0xfff6a6,
    emissive: coreGlowHex,
    emissiveIntensity: kind === 'merged' ? 2.1 : 1.4,
    roughness: 0.05,
    metalness: 0.35,
    clearcoat: 1.0,
    iridescence: 0.95,
    envMapIntensity: 1.6,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.position.set(0, radius * 0.72, 0);
  root.add(coreMesh);

  // Tiny suspended sugar-sparkle bubbles inside the jelly
  const bubbleGeo = new THREE.SphereGeometry(radius * 0.072, 14, 14);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.95,
    roughness: 0.02,
    clearcoat: 1.0,
    envMapIntensity: 1.5,
  });
  const bubbleOffsets: Array<[number, number, number]> = [
    [-0.18, 0.42, 0.14],
    [0.2, 0.56, -0.1],
    [-0.11, 0.66, -0.12],
    [0.14, 0.34, 0.16],
    [0.02, 0.74, 0.08],
    [-0.19, 0.58, 0.05],
  ];
  for (const [bx, by, bz] of bubbleOffsets) {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.position.set(bx * (radius / 0.56), by * (radius / 0.56), bz * (radius / 0.56));
    root.add(b);
  }

  // Mirror-flip neon vortex ring around base (hidden by default)
  const flipRingGeo = new THREE.TorusGeometry(radius * 1.28, 0.055, 16, 48);
  const flipRingMat = new THREE.MeshStandardMaterial({
    color: 0xc8ff26,
    emissive: 0xb8ff00,
    emissiveIntensity: 1.9,
    roughness: 0.14,
  });
  const flipRing = new THREE.Mesh(flipRingGeo, flipRingMat);
  flipRing.rotation.x = Math.PI / 2;
  flipRing.position.y = 0.09;
  flipRing.visible = false;
  root.add(flipRing);

  // Shimmering prismatic invulnerability shield dome + orbital ring (hidden by default)
  let shieldMesh: THREE.Mesh | undefined;
  let shieldRing: THREE.Mesh | undefined;
  if (kind === 'A' || kind === 'B') {
    const shieldGeo = new THREE.IcosahedronGeometry(radius * 1.54, 2);
    const shieldMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xffe45e,
      emissiveIntensity: 1.25,
      roughness: 0.03,
      metalness: 0.18,
      clearcoat: 1.0,
      iridescence: 1.0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.y = radius * 0.72;
    shieldMesh.visible = false;
    root.add(shieldMesh);

    const sRingGeo = new THREE.TorusGeometry(radius * 1.64, 0.065, 12, 40);
    const sRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe870,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    shieldRing = new THREE.Mesh(sRingGeo, sRingMat);
    shieldRing.rotation.x = Math.PI / 2.4;
    shieldRing.position.y = radius * 0.65;
    shieldRing.visible = false;
    root.add(shieldRing);
  }

  const visual: SlimeVisual = {
    root,
    bodyMesh,
    coreMesh,
    flipRing,
    glowDisc,
    shieldMesh,
    shieldRing,
    uniforms,
  };

  if (kind === 'A' || kind === 'B' || kind === 'merged') {
    const sticker = sharedFaceSticker ?? new SlimeFaceSticker(kind === 'B' ? 'cheeky_wink' : 'prism_pop');
    visual.faceSticker = sticker;
    const faceSize = kind === 'merged' ? 1.3 : 0.72;
    const faceGeo = new THREE.PlaneGeometry(faceSize, faceSize);
    const faceMat = new THREE.MeshBasicMaterial({
      map: sticker.texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.renderOrder = 3;
    faceMesh.position.set(0, radius * 0.92, radius * 1.04);
    faceMesh.rotation.x = -0.48;
    root.add(faceMesh);
    visual.faceMesh = faceMesh;
  }

  if (kind === 'merged') {
    // Dual radiant aura rings + orbiting prism shards for Merge-Smash form
    const auraGeo = new THREE.TorusGeometry(1.66, 0.08, 20, 64);
    const auraMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0x3ef0ff,
      emissiveIntensity: 1.45,
      roughness: 0.06,
      metalness: 0.25,
      clearcoat: 1.0,
    });
    const auraRing = new THREE.Mesh(auraGeo, auraMat);
    auraRing.rotation.x = Math.PI / 2;
    auraRing.position.y = 0.22;
    root.add(auraRing);
    visual.auraRing = auraRing;

    const outerGeo = new THREE.TorusGeometry(2.05, 0.045, 16, 64);
    const outerMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd24d,
      emissive: 0xff62d8,
      emissiveIntensity: 1.35,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
    });
    const auraRingOuter = new THREE.Mesh(outerGeo, outerMat);
    auraRingOuter.rotation.x = Math.PI / 2.2;
    auraRingOuter.position.y = 0.55;
    root.add(auraRingOuter);
    visual.auraRingOuter = auraRingOuter;

    const orbitShards = new THREE.Group();
    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    const shardColors = [0xff4fc8, 0xffe259, 0x3ef0ff, 0xa86bff, 0x5effb8, 0xff7a59];
    for (let i = 0; i < 6; i++) {
      const sMat = new THREE.MeshPhysicalMaterial({
        color: shardColors[i],
        emissive: shardColors[i],
        emissiveIntensity: 1.45,
        roughness: 0.05,
        metalness: 0.4,
        clearcoat: 1.0,
        iridescence: 0.9,
        envMapIntensity: 1.6,
      });
      const shard = new THREE.Mesh(shardGeo, sMat);
      const a = (i / 6) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 1.64, 0.85 + Math.sin(a * 2) * 0.24, Math.sin(a) * 1.64);
      orbitShards.add(shard);
    }
    root.add(orbitShards);
    visual.orbitShards = orbitShards;
  }

  return visual;
}

export interface MiniSlimeVisual {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
}

export function createMiniSlimeVisual(colorHex: number, emissiveHex: number): MiniSlimeVisual {
  const root = new THREE.Group();
  const radius = 0.38;
  const geo = createJellyGeometry(radius, 28, 22);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: 0.5,
    roughness: 0.04,
    metalness: 0.08,
    clearcoat: 1.0,
    iridescence: 0.95,
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0.94,
  });
  const bodyMesh = new THREE.Mesh(geo, mat);
  bodyMesh.castShadow = true;
  root.add(bodyMesh);

  const discGeo = new THREE.PlaneGeometry(radius * 2.4, radius * 2.4);
  const discMat = new THREE.MeshBasicMaterial({
    map: getSoftGlowDiscTexture(),
    color: colorHex,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.018;
  root.add(disc);

  const coreGeo = new THREE.OctahedronGeometry(radius * 0.36, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: colorHex,
    emissiveIntensity: 1.8,
    roughness: 0.08,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.position.y = radius * 0.7;
  root.add(coreMesh);

  // Cute glossy mini eyes
  const eyeGeo = new THREE.SphereGeometry(0.056, 12, 12);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0b1630 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(side * 0.11, 0.36, 0.33);
    root.add(eye);
  }

  root.visible = false;
  return { root, bodyMesh, coreMesh };
}

export function applyMiniSlimeTheme(mini: MiniSlimeVisual, theme: JellyThemeDef): void {
  const mat = mini.bodyMesh.material as THREE.MeshPhysicalMaterial;
  mat.color.setHex(theme.colorHex);
  mat.emissive.setHex(theme.emissiveHex);
  const coreMat = mini.coreMesh.material as THREE.MeshStandardMaterial;
  coreMat.emissive.setHex(theme.coreEmissiveHex);
}

export function setSlimeExpression(visual: SlimeVisual, expr: SlimeExpression): void {
  visual.faceSticker?.setExpression(expr);
}

export function applySlimeTheme(visual: SlimeVisual, theme: JellyThemeDef): void {
  const bodyMat = visual.bodyMesh.material as THREE.MeshPhysicalMaterial;
  bodyMat.color.setHex(theme.colorHex);
  bodyMat.emissive.setHex(theme.emissiveHex);
  bodyMat.sheenColor.setHex(theme.rimHex);
  bodyMat.needsUpdate = true;

  visual.uniforms.uRimColor.value.setHex(theme.rimHex);
  visual.uniforms.uCoreColor.value.setHex(theme.coreEmissiveHex);

  const coreMat = visual.coreMesh.material as THREE.MeshPhysicalMaterial;
  coreMat.color.setHex(theme.coreHex);
  coreMat.emissive.setHex(theme.coreEmissiveHex);

  const discMat = visual.glowDisc.material as THREE.MeshBasicMaterial;
  discMat.color.setHex(theme.rimHex);
}

export function applyMergedTheme(
  visual: SlimeVisual,
  themeA: JellyThemeDef,
  themeB: JellyThemeDef
): void {
  const blendColor = new THREE.Color(themeA.colorHex).lerp(new THREE.Color(themeB.colorHex), 0.45);
  const blendEmissive = new THREE.Color(themeA.emissiveHex).lerp(
    new THREE.Color(themeB.emissiveHex),
    0.5
  );
  const blendRim = new THREE.Color(themeA.rimHex).lerp(new THREE.Color(themeB.rimHex), 0.5);
  const blendCore = new THREE.Color(themeA.coreEmissiveHex).lerp(
    new THREE.Color(themeB.coreEmissiveHex),
    0.5
  );

  const bodyMat = visual.bodyMesh.material as THREE.MeshPhysicalMaterial;
  bodyMat.color.copy(blendColor);
  bodyMat.emissive.copy(blendEmissive);
  bodyMat.sheenColor.copy(blendRim);
  bodyMat.needsUpdate = true;

  visual.uniforms.uRimColor.value.copy(blendRim);
  visual.uniforms.uCoreColor.value.copy(blendCore);

  const discMat = visual.glowDisc.material as THREE.MeshBasicMaterial;
  discMat.color.copy(blendRim);

  if (visual.auraRing) {
    const auraMat = visual.auraRing.material as THREE.MeshPhysicalMaterial;
    auraMat.emissive.setHex(themeB.rimHex);
  }
  if (visual.auraRingOuter) {
    const outerMat = visual.auraRingOuter.material as THREE.MeshPhysicalMaterial;
    outerMat.emissive.setHex(themeA.rimHex);
  }
}

export function setSlimeQuality(
  visual: SlimeVisual,
  preset: 'ultra' | 'high',
  maxAnisotropy = 16
): void {
  const isUltra = preset === 'ultra';
  visual.uniforms.uUltraBoost.value = isUltra ? 1.0 : 0.45;
  const bodyMat = visual.bodyMesh.material as THREE.MeshPhysicalMaterial;
  bodyMat.envMapIntensity = isUltra ? 1.85 : 1.15;
  bodyMat.clearcoatRoughness = isUltra ? 0.01 : 0.03;
  const coreMat = visual.coreMesh.material as THREE.MeshPhysicalMaterial;
  coreMat.envMapIntensity = isUltra ? 1.9 : 1.2;
  if (visual.faceSticker) {
    visual.faceSticker.texture.anisotropy = Math.min(isUltra ? 16 : 4, Math.max(1, maxAnisotropy));
    visual.faceSticker.texture.needsUpdate = true;
  }
}
