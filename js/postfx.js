// Lightweight zero-CDN Post-Processing (Emissive Bloom + ACES Color Grading + Vignette)
// & Planar Reflection helper for Cleave (Three.js r128 compatible).
(function () {
  'use strict';

  const FULLSCREEN_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  // Soft-knee luminance bright-pass extraction for emissive bloom
  const BRIGHT_FRAG = `
    uniform sampler2D tDiffuse;
    uniform float threshold;
    uniform float knee;
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float soft = clamp((luma - threshold + knee) / (2.0 * knee + 1e-4), 0.0, 1.0);
      soft = soft * soft * (3.0 - 2.0 * soft);
      float contrib = max(luma - threshold, 0.0) / max(luma, 1e-4);
      float w = max(contrib, soft * 0.65);
      gl_FragColor = vec4(col * clamp(w, 0.0, 1.8), 1.0);
    }
  `;

  // Separable 9-tap Gaussian blur (runs at 1/4 res for high FPS)
  const BLUR_FRAG = `
    uniform sampler2D tDiffuse;
    uniform vec2 direction;
    varying vec2 vUv;
    void main() {
      vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
      sum += texture2D(tDiffuse, vUv + direction * 1.384615).rgb * 0.316216;
      sum += texture2D(tDiffuse, vUv - direction * 1.384615).rgb * 0.316216;
      sum += texture2D(tDiffuse, vUv + direction * 3.230769).rgb * 0.070270;
      sum += texture2D(tDiffuse, vUv - direction * 3.230769).rgb * 0.070270;
      gl_FragColor = vec4(sum, 1.0);
    }
  `;

  // Composite Bloom + Sunset Color Grading (split-tone, saturation, contrast, subtle vignette)
  const COMPOSITE_FRAG = `
    uniform sampler2D tScene;
    uniform sampler2D tBloom;
    uniform float bloomStrength;
    uniform float saturation;
    uniform float contrast;
    uniform float exposure;
    uniform float vignette;
    varying vec2 vUv;

    vec3 acesFilm(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    void main() {
      vec3 sceneCol = texture2D(tScene, vUv).rgb;
      vec3 bloomCol = texture2D(tBloom, vUv).rgb;
      vec3 col = sceneCol + bloomCol * bloomStrength;

      // Subtle exposure trim + filmic curve
      col *= exposure;
      col = acesFilm(col);

      // Split-tone color grading: cool slate-indigo shadows, warm golden-amber highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.94, 0.96, 1.05);
      vec3 highlightTint = vec3(1.06, 1.01, 0.93);
      col *= mix(shadowTint, highlightTint, smoothstep(0.18, 0.85, luma));

      // Saturation & gentle S-curve contrast
      float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(g), col, saturation);
      col = (col - 0.5) * contrast + 0.5;
      col = clamp(col, 0.0, 1.0);

      // Soft cinematic vignette
      vec2 p = vUv - 0.5;
      float vig = 1.0 - dot(p, p) * vignette;
      col *= clamp(vig, 0.72, 1.0);

      // Gamma encode back to sRGB for display
      col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  window.PostFX = {
    enabled: true,
    ready: false,
    renderer: null,
    sceneRT: null,
    bloomA: null,
    bloomB: null,
    quadScene: null,
    quadCam: null,
    quadMesh: null,
    brightMat: null,
    blurMat: null,
    compMat: null,
    width: 0,
    height: 0,
    renderScale: 1.0,
    fpsSamples: [],
    lastScaleCheck: 0,

    init(renderer, w, h) {
      this.renderer = renderer;
      try {
        this.quadScene = new THREE.Scene();
        this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const geo = new THREE.PlaneGeometry(2, 2);
        this.brightMat = new THREE.ShaderMaterial({
          vertexShader: FULLSCREEN_VERT,
          fragmentShader: BRIGHT_FRAG,
          uniforms: {
            tDiffuse: { value: null },
            threshold: { value: 0.76 },
            knee: { value: 0.28 }
          },
          depthTest: false, depthWrite: false
        });
        this.blurMat = new THREE.ShaderMaterial({
          vertexShader: FULLSCREEN_VERT,
          fragmentShader: BLUR_FRAG,
          uniforms: {
            tDiffuse: { value: null },
            direction: { value: new THREE.Vector2(1 / 256, 0) }
          },
          depthTest: false, depthWrite: false
        });
        this.compMat = new THREE.ShaderMaterial({
          vertexShader: FULLSCREEN_VERT,
          fragmentShader: COMPOSITE_FRAG,
          uniforms: {
            tScene: { value: null },
            tBloom: { value: null },
            bloomStrength: { value: 0.42 },
            saturation: { value: 1.12 },
            contrast: { value: 1.06 },
            exposure: { value: 1.08 },
            vignette: { value: 0.34 }
          },
          depthTest: false, depthWrite: false
        });
        this.quadMesh = new THREE.Mesh(geo, this.compMat);
        this.quadScene.add(this.quadMesh);
        this.resize(w, h);
        this.ready = true;
      } catch (err) {
        console.warn('PostFX unavailable, falling back to direct render:', err);
        this.ready = false;
      }
    },

    resize(w, h) {
      if (!this.renderer) return;
      const rw = Math.max(64, Math.floor(w * this.renderScale));
      const rh = Math.max(64, Math.floor(h * this.renderScale));
      if (rw === this.width && rh === this.height && this.sceneRT) return;
      this.width = rw;
      this.height = rh;

      const bw = Math.max(32, Math.floor(rw * 0.25));
      const bh = Math.max(32, Math.floor(rh * 0.25));

      const opts = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false
      };
      const bloomOpts = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false
      };

      if (this.sceneRT) this.sceneRT.dispose();
      if (this.bloomA) this.bloomA.dispose();
      if (this.bloomB) this.bloomB.dispose();

      this.sceneRT = new THREE.WebGLRenderTarget(rw, rh, opts);
      this.bloomA = new THREE.WebGLRenderTarget(bw, bh, bloomOpts);
      this.bloomB = new THREE.WebGLRenderTarget(bw, bh, bloomOpts);
      this._bw = bw;
      this._bh = bh;
    },

    // Adaptive FPS scaler so low-end laptops/phones stay buttery smooth
    updatePerfScaler(dt, now) {
      if (!this.ready) return;
      this.fpsSamples.push(1 / Math.max(0.001, dt));
      if (this.fpsSamples.length > 45) this.fpsSamples.shift();
      if (now - this.lastScaleCheck < 2500 || this.fpsSamples.length < 30) return;
      this.lastScaleCheck = now;
      let sum = 0;
      for (let i = 0; i < this.fpsSamples.length; i++) sum += this.fpsSamples[i];
      const avgFps = sum / this.fpsSamples.length;
      if (avgFps < 40 && this.renderScale > 0.72) {
        this.renderScale = Math.max(0.7, this.renderScale - 0.14);
        this.resize(window.innerWidth, window.innerHeight);
      } else if (avgFps > 56 && this.renderScale < 1.0) {
        this.renderScale = Math.min(1.0, this.renderScale + 0.1);
        this.resize(window.innerWidth, window.innerHeight);
      }
    },

    render(scene, camera) {
      if (!this.enabled || !this.ready || !this.sceneRT) {
        this.renderer.render(scene, camera);
        return;
      }
      const r = this.renderer;
      const prevEnc = r.outputEncoding;
      const prevTM = r.toneMapping;

      // Render linear HDR-like scene into sceneRT without double tone-mapping
      r.outputEncoding = THREE.LinearEncoding;
      r.toneMapping = THREE.NoToneMapping;
      r.setRenderTarget(this.sceneRT);
      r.render(scene, camera);

      // 1. Bright pass
      this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
      this.quadMesh.material = this.brightMat;
      r.setRenderTarget(this.bloomA);
      r.render(this.quadScene, this.quadCam);

      // 2. Separable Gaussian blur (2 iterations for soft wide halo)
      this.quadMesh.material = this.blurMat;
      for (let i = 0; i < 2; i++) {
        this.blurMat.uniforms.tDiffuse.value = this.bloomA.texture;
        this.blurMat.uniforms.direction.value.set((i + 1) / this._bw, 0);
        r.setRenderTarget(this.bloomB);
        r.render(this.quadScene, this.quadCam);

        this.blurMat.uniforms.tDiffuse.value = this.bloomB.texture;
        this.blurMat.uniforms.direction.value.set(0, (i + 1) / this._bh);
        r.setRenderTarget(this.bloomA);
        r.render(this.quadScene, this.quadCam);
      }

      // 3. Composite bloom + color grading directly to screen
      this.compMat.uniforms.tScene.value = this.sceneRT.texture;
      this.compMat.uniforms.tBloom.value = this.bloomA.texture;
      this.quadMesh.material = this.compMat;
      r.setRenderTarget(null);
      r.render(this.quadScene, this.quadCam);

      r.outputEncoding = prevEnc;
      r.toneMapping = prevTM;
    }
  };
})();
