import * as THREE from 'three';

/**
 * Generates a high-definition procedural studio + candy-prism nebula environment map
 * via PMREMGenerator so glossy jelly slimes, wet-crystalline tracks, and faceted
 * prism obstacles receive crisp specular catchlights, colored rim reflections, and
 * deep atmospheric contrast.
 */
export function createPrismStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // 1. Deep velvet-nebula gradient backdrop dome for high-contrast glassy/metallic reflections
  const domeGeo = new THREE.SphereGeometry(50, 40, 28);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x09041c) },
      uMidColor: { value: new THREE.Color(0x240e4d) },
      uHorizonColor: { value: new THREE.Color(0x521d82) },
      uBottomColor: { value: new THREE.Color(0x060312) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col;
        if (y >= 0.0) {
          float h = smoothstep(0.0, 0.32, y);
          float t = smoothstep(0.22, 0.92, y);
          col = mix(uHorizonColor, uMidColor, h);
          col = mix(col, uTopColor, t);
        } else {
          col = mix(uHorizonColor, uBottomColor, smoothstep(0.0, 0.38, -y));
        }
        // Crisp iridescent aurora ribbons across upper dome for jewel-like clearcoat sheen
        float bandA = smoothstep(0.74, 1.0, sin(vDir.x * 3.8 + vDir.z * 2.4) * 0.5 + 0.5) * smoothstep(0.02, 0.58, y);
        float bandB = smoothstep(0.76, 1.0, cos(vDir.x * 3.1 - vDir.z * 3.9) * 0.5 + 0.5) * smoothstep(0.02, 0.52, y);
        col += vec3(0.55, 0.12, 0.52) * bandA * 0.65;
        col += vec3(0.08, 0.52, 0.68) * bandB * 0.65;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Helper to place emissive studio light cards / strips for razor-sharp specular catchlights
  const addLightCard = (
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // 2. Sculpted overhead studio softbox blades (crisp curved catchlights on jelly domes without washing out tracks)
  addLightCard(12, 2.2, 0xffffff, 5.4, [0, 23, 8], [0, 0, 0]);
  addLightCard(6.5, 1.8, 0xfff4ff, 6.2, [7.5, 18.5, 11], [0, 0, 0]);
  addLightCard(6.5, 1.8, 0xeefcff, 5.8, [-7.5, 18.5, 11], [0, 0, 0]);
  // Pinpoint studio glint cards for jewelry-grade specular sparkle on crystals & slimes
  addLightCard(2.2, 2.2, 0xffffff, 7.5, [4.5, 15, 14], [0, 0, 0]);
  addLightCard(1.8, 1.8, 0xfff0fa, 6.8, [-5.2, 14.5, 13.5], [0, 0, 0]);

  // 3. Left Magenta-Rose candy prism studio tubes (Lane A reflection harmony)
  addLightCard(26, 1.8, 0xff3ec4, 5.2, [-21, 7.2, -5], [0, 2, -5]);
  addLightCard(20, 1.4, 0xff8ce8, 4.4, [-17, 14.5, 5], [0, 0, 0]);
  addLightCard(14, 1.6, 0xff1e96, 3.8, [-15, 2.8, -16], [0, 0, 0]);

  // 4. Right Electric-Cyan prism studio tubes (Lane B reflection harmony)
  addLightCard(26, 1.8, 0x1eeaff, 5.2, [21, 7.2, -5], [0, 2, -5]);
  addLightCard(20, 1.4, 0x8ef8ff, 4.4, [17, 14.5, 5], [0, 0, 0]);
  addLightCard(14, 1.6, 0x0ec0ff, 3.8, [15, 2.8, -16], [0, 0, 0]);

  // 5. Forward horizon prism crown & golden-violet rim accent strips
  addLightCard(20, 1.6, 0xffe074, 3.6, [0, 8.8, -25], [0, 0, 0]);
  addLightCard(16, 1.2, 0xc77dff, 4.2, [0, 15.8, -21], [0, 0, 0]);
  addLightCard(12, 1.4, 0xffffff, 3.0, [0, 11.5, 23], [0, 0, 0]);

  // 6. Subtle deep-violet floor bounce card so undersides stay rich without losing contrast
  addLightCard(28, 28, 0x26104a, 0.75, [0, -15, 0], [0, 0, 0]);

  // Tighter PMREM sigma (0.008) for sharper, higher-definition reflections on clearcoat & metallic surfaces
  const rt = pmrem.fromScene(envScene, 0.008);

  // Clean up temporary environment scene geometry/materials
  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry.dispose();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose());
      } else {
        m.material.dispose();
      }
    }
  });
  pmrem.dispose();

  return rt.texture;
}
