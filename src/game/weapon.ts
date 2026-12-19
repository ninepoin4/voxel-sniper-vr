import * as THREE from 'three';

/**
 * 体素重型狙击步枪 + 独立高分辨率锐利瞄准镜（为 PICO 4 单目 2.5K 调优）
 * - 枪管指向 -Z 方向（符合 WebXR / Three.js 约定）
 * - 镜片使用独立 RenderTarget（最高 1280×1280），配合 GLSL 锐利分划板 + 风偏标圈 + 距离读数
 */
export class SniperRifle {
  public readonly root = new THREE.Group();
  public readonly muzzlePoint = new THREE.Object3D();
  public readonly foregripPoint = new THREE.Object3D();
  public readonly scopeCamera: THREE.PerspectiveCamera;
  public readonly scopeTarget: THREE.WebGLRenderTarget;
  public readonly reticleMaterial: THREE.ShaderMaterial;
  public readonly laserLine: THREE.Line;
  public readonly boltGroup = new THREE.Group();

  private gunVisual = new THREE.Group();
  private muzzleFlash: THREE.Mesh;
  private recoilAmt = 0;
  private boltTimer = 0;
  private flashTimer = 0;
  private magIndex = 1;
  public readonly magnifications = [2, 4, 8, 12];
  private hudCanvas: HTMLCanvasElement;
  private hudCtx: CanvasRenderingContext2D;
  private hudTex: THREE.CanvasTexture;
  private lastHudKey = '';
  private scopeLensMesh: THREE.Mesh;
  private tmpPos = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();

  constructor(scopeResolution = 1024) {
    this.root.add(this.gunVisual);

    const metalDark = new THREE.MeshPhongMaterial({ color: 0x1f2630, shininess: 72, specular: 0x7b8ea3 });
    const metalSteel = new THREE.MeshPhongMaterial({ color: 0x526070, shininess: 92, specular: 0xb0c2d4 });
    const wood = new THREE.MeshLambertMaterial({ color: 0x8f592c });
    const woodDark = new THREE.MeshLambertMaterial({ color: 0x623b1b });
    const rubber = new THREE.MeshLambertMaterial({ color: 0x181c22 });
    const brass = new THREE.MeshPhongMaterial({ color: 0xe6b450, shininess: 105, specular: 0xfff0c2 });
    const accent = new THREE.MeshBasicMaterial({ color: 0xff9f2e });

    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      return m;
    };

    // 精雕木质枪托、可调腮托与橡胶托底垫
    this.gunVisual.add(box(0.068, 0.122, 0.28, wood, 0, -0.025, 0.25));
    this.gunVisual.add(box(0.072, 0.042, 0.17, woodDark, 0, 0.026, 0.26)); // 腮托
    this.gunVisual.add(box(0.074, 0.132, 0.042, rubber, 0, -0.02, 0.395)); // 橡胶减震托底
    this.gunVisual.add(box(0.05, 0.125, 0.062, woodDark, 0, -0.082, 0.085)); // 战术握把
    this.gunVisual.add(box(0.068, 0.092, 0.36, wood, 0, 0.008, -0.17)); // 前护木
    // 护木防滑刻槽装饰条
    for (let i = 0; i < 4; i++) {
      this.gunVisual.add(box(0.076, 0.018, 0.042, woodDark, 0, 0.008, -0.07 - i * 0.07));
    }
    // 弹匣 + 金属底板 + 扳机护圈
    this.gunVisual.add(box(0.046, 0.118, 0.088, metalDark, 0, -0.08, -0.07));
    this.gunVisual.add(box(0.052, 0.018, 0.098, metalSteel, 0, -0.14, -0.07));
    this.gunVisual.add(box(0.028, 0.042, 0.065, metalDark, 0, -0.06, 0.015));

    // 机匣 + 黄铜抛壳窗 + 皮卡汀尼战术导轨锯齿
    this.gunVisual.add(box(0.078, 0.082, 0.30, metalDark, 0, 0.055, -0.02));
    this.gunVisual.add(box(0.016, 0.032, 0.09, brass, 0.038, 0.062, -0.01)); // 黄铜抛壳窗细节
    for (let i = 0; i < 7; i++) {
      this.gunVisual.add(box(0.052, 0.012, 0.018, metalSteel, 0, 0.10, 0.09 - i * 0.036));
    }

    // 浮置重型枪管 + 散热箍环 + 多孔制退器
    this.gunVisual.add(box(0.038, 0.038, 0.64, metalSteel, 0, 0.062, -0.47));
    for (let i = 0; i < 3; i++) {
      this.gunVisual.add(box(0.046, 0.046, 0.022, metalDark, 0, 0.062, -0.34 - i * 0.13));
    }
    this.gunVisual.add(box(0.062, 0.054, 0.125, metalDark, 0, 0.062, -0.80)); // 多孔制退器
    this.gunVisual.add(box(0.068, 0.022, 0.024, metalSteel, 0, 0.062, -0.78));
    this.gunVisual.add(box(0.068, 0.022, 0.024, metalSteel, 0, 0.062, -0.83));
    this.gunVisual.add(box(0.018, 0.022, 0.022, accent, 0, 0.096, -0.76)); // 荧光准星

    // 折叠双脚架（Bipod）
    this.gunVisual.add(box(0.088, 0.024, 0.044, metalDark, 0, -0.04, -0.33));
    const legL = box(0.018, 0.018, 0.19, metalSteel, -0.045, -0.045, -0.42);
    legL.rotation.y = 0.08;
    const legR = box(0.018, 0.018, 0.19, metalSteel, 0.045, -0.045, -0.42);
    legR.rotation.y = -0.08;
    this.gunVisual.add(legL, legR);

    // 拉栓枪机组件（开火后执行拉栓动画）
    this.boltGroup.add(box(0.036, 0.036, 0.16, metalSteel, 0, 0.06, 0.0));
    this.boltGroup.add(box(0.06, 0.018, 0.018, metalSteel, 0.045, 0.06, 0.05));
    this.boltGroup.add(box(0.028, 0.028, 0.028, brass, 0.084, 0.06, 0.05));
    this.gunVisual.add(this.boltGroup);

    // 高架狙击镜筒 + 双环抱箍 + 高低/风偏调节塔 + 遮光罩
    this.gunVisual.add(box(0.052, 0.052, 0.036, metalDark, 0, 0.115, -0.07));
    this.gunVisual.add(box(0.052, 0.052, 0.036, metalDark, 0, 0.115, 0.07));
    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.038, 0.34, 18),
      metalDark
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.155, -0.01);
    const scopeHood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.046, 0.08, 18),
      metalSteel
    );
    scopeHood.rotation.x = Math.PI / 2;
    scopeHood.position.set(0, 0.155, -0.21);
    const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.034, 12), brass);
    turretTop.position.set(0, 0.205, -0.01);
    const turretSide = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.032, 12), brass);
    turretSide.rotation.z = Math.PI / 2;
    turretSide.position.set(0.052, 0.155, -0.01);
    const magRing = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.022, 18), accent);
    magRing.rotation.x = Math.PI / 2;
    magRing.position.set(0, 0.155, 0.115);
    this.gunVisual.add(scopeTube, scopeHood, turretTop, turretSide, magRing);

    // 侧挂 tactical 数据小屏（镜侧显示风速/弹药/倍镜）
    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.width = 256;
    this.hudCanvas.height = 128;
    this.hudCtx = this.hudCanvas.getContext('2d')!;
    this.hudTex = new THREE.CanvasTexture(this.hudCanvas);
    this.hudTex.colorSpace = THREE.SRGBColorSpace;
    this.hudTex.magFilter = THREE.LinearFilter;
    const hudPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.115, 0.058),
      new THREE.MeshBasicMaterial({ map: this.hudTex })
    );
    hudPlane.position.set(-0.112, 0.145, 0.045);
    hudPlane.rotation.y = 0.14;
    this.gunVisual.add(hudPlane);

    // 枪口焰
    this.muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.muzzleFlash.position.set(0, 0.062, -0.89);
    this.muzzleFlash.visible = false;
    this.gunVisual.add(this.muzzleFlash);

    this.muzzlePoint.position.set(0, 0.062, -0.85);
    this.foregripPoint.position.set(0, -0.02, -0.26);
    this.gunVisual.add(this.muzzlePoint, this.foregripPoint);

    // 辅助激光指示线（仅在需要时打开）
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -40),
    ]);
    this.laserLine = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0x35d4ff, transparent: true, opacity: 0.5 })
    );
    this.laserLine.position.set(0.032, 0.04, -0.35);
    this.laserLine.visible = false;
    this.gunVisual.add(this.laserLine);

    // ========= 独立高分渲染狙击镜 =========
    this.scopeTarget = new THREE.WebGLRenderTarget(scopeResolution, scopeResolution, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 4, // WebGL2 离屏 MSAA，确保镜内像素边缘锐利不糊
    });

    this.scopeCamera = new THREE.PerspectiveCamera(14, 1, 0.8, 360);
    this.scopeCamera.position.set(0, 0.155, -0.20);
    this.scopeCamera.rotation.set(0, 0, 0);
    this.gunVisual.add(this.scopeCamera);

    this.reticleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tScope: { value: this.scopeTarget.texture },
        uWindOffset: { value: new THREE.Vector2(0, 0) },
        uRingTint: { value: new THREE.Color(0x35d4ff) },
        uBreath: { value: 1.0 },
        uGlassFallback: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScope;
        uniform vec2 uWindOffset;
        uniform vec3 uRingTint;
        uniform float uBreath;
        uniform float uGlassFallback;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p);
          if (r > 0.495) discard;

          vec3 col = texture2D(tScope, vUv).rgb;
          if (uGlassFallback > 0.5) {
            float grad = clamp(1.0 - (p.y + 0.5), 0.0, 1.0);
            vec3 sheen = mix(vec3(0.06, 0.14, 0.22), vec3(0.15, 0.34, 0.46), grad);
            float glint = smoothstep(0.12, 0.0, abs(p.x * 0.7 + p.y - 0.08)) * 0.24;
            col = sheen + vec3(0.55, 0.85, 1.0) * glint;
          }
          // 轻微边缘镜筒暗角，突出真实玻璃光学感（不做模糊）
          float vig = smoothstep(0.50, 0.36, r);
          col *= mix(0.28, 1.0, vig);

          // 锐利十字分划丝
          float lineH = step(abs(p.y), 0.0022) * step(abs(p.x), 0.44);
          float lineV = step(abs(p.x), 0.0022) * step(abs(p.y), 0.44);
          float tick = 0.0;
          for (int i = 1; i <= 4; i++) {
            float fy = -float(i) * 0.085;
            tick += step(abs(p.y - fy), 0.0026) * step(abs(p.x), 0.028);
            float fx = float(i) * 0.085;
            tick += step(abs(p.x - fx), 0.0026) * step(abs(p.y), 0.020);
            tick += step(abs(p.x + fx), 0.0026) * step(abs(p.y), 0.020);
          }
          float hair = clamp(lineH + lineV + tick, 0.0, 1.0);
          col = mix(col, vec3(0.05, 0.08, 0.12), hair * 0.88);

          // 中心红点
          float cDot = 1.0 - smoothstep(0.006, 0.011, r);
          col = mix(col, vec3(1.0, 0.2, 0.18), cDot);

          // 实时风偏+下坠辅助圈（cyan）
          float wDist = length(p - uWindOffset);
          float wRing = smoothstep(0.019, 0.016, wDist) * smoothstep(0.009, 0.012, wDist);
          col = mix(col, uRingTint, wRing * 0.92);

          // 外圈微光光学边
          float rim = smoothstep(0.468, 0.482, r) * smoothstep(0.496, 0.488, r);
          col += uRingTint * rim * 0.55;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.scopeLensMesh = new THREE.Mesh(new THREE.CircleGeometry(0.041, 32), this.reticleMaterial);
    this.scopeLensMesh.position.set(0, 0.155, 0.162);
    this.gunVisual.add(this.scopeLensMesh);

    this.setMagnificationIndex(1);
    this.updateSideHud(5, 5, 0, 0, false);
  }

  getMagnification(): number {
    return this.magnifications[this.magIndex];
  }

  cycleMagnification(dir: number): number {
    this.magIndex = (this.magIndex + dir + this.magnifications.length) % this.magnifications.length;
    this.setMagnificationIndex(this.magIndex);
    return this.getMagnification();
  }

  setMagnificationIndex(idx: number): void {
    this.magIndex = Math.max(0, Math.min(this.magnifications.length - 1, idx));
    const mag = this.magnifications[this.magIndex];
    // 基础视野 ~56° 除以倍率得到锐利长焦 FOV
    const fov = 56 / mag;
    this.scopeCamera.fov = Math.max(3.8, fov);
    this.scopeCamera.updateProjectionMatrix();
  }

  setScopeResolution(res: number): void {
    this.scopeTarget.setSize(res, res);
  }

  triggerFire(): void {
    this.recoilAmt = 1.0;
    this.boltTimer = 0.65;
    this.flashTimer = 0.055;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
  }

  setLaserVisible(on: boolean): void {
    this.laserLine.visible = on;
  }

  setScopeLiveTexture(live: boolean): void {
    this.reticleMaterial.uniforms.uGlassFallback.value = live ? 0.0 : 1.0;
  }

  getMuzzleWorldRay(): { origin: THREE.Vector3; dir: THREE.Vector3 } {
    this.root.updateMatrixWorld(true);
    const origin = new THREE.Vector3();
    this.muzzlePoint.getWorldPosition(origin);
    this.root.getWorldQuaternion(this.tmpQuat);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.tmpQuat).normalize();
    return { origin, dir };
  }

  getScopeLensWorldPos(out = new THREE.Vector3()): THREE.Vector3 {
    this.scopeLensMesh.getWorldPosition(out);
    return out;
  }

  updateSideHud(ammo: number, maxAmmo: number, windX: number, rangeM: number, masked: boolean): void {
    const key = `${ammo}/${maxAmmo}|${this.getMagnification()}|${windX.toFixed(1)}|${Math.round(rangeM)}|${masked ? 1 : 0}`;
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    const ctx = this.hudCtx;
    ctx.fillStyle = '#09131e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = masked ? '#ffd166' : '#35d4ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);

    ctx.fillStyle = '#ffcb47';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${this.getMagnification()}.0X`, 16, 44);

    ctx.fillStyle = '#eef4fb';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(`${rangeM > 0 ? Math.round(rangeM) + 'm' : '---m'}`, 132, 44);

    ctx.fillStyle = '#35d4ff';
    ctx.font = 'bold 22px monospace';
    const wDir = windX > 0.15 ? '→' : windX < -0.15 ? '←' : '·';
    ctx.fillText(`W ${wDir}${Math.abs(windX).toFixed(1)}`, 16, 86);

    ctx.fillStyle = ammo <= 1 ? '#ff4757' : '#8ff7b2';
    ctx.fillText(`AMMO ${ammo}/${maxAmmo}`, 126, 86);

    ctx.fillStyle = masked ? '#ffd166' : '#5f768c';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(masked ? '● 声浪掩护中！' : '○ 环境安静', 16, 114);

    this.hudTex.needsUpdate = true;
  }

  /** 将桌面/VR 瞄准所需的风偏与下坠提示写入镜片 Shader */
  setWindMarker(offsetX: number, offsetY: number): void {
    this.reticleMaterial.uniforms.uWindOffset.value.set(
      THREE.MathUtils.clamp(offsetX, -0.36, 0.36),
      THREE.MathUtils.clamp(offsetY, -0.36, 0.36)
    );
  }

  update(dt: number): void {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.muzzleFlash.visible = false;
    }

    if (this.recoilAmt > 0) {
      this.recoilAmt = Math.max(0, this.recoilAmt - dt * 5.2);
    }
    this.gunVisual.position.z = this.recoilAmt * 0.085;
    this.gunVisual.rotation.x = this.recoilAmt * 0.095;

    // 栓动上膛动作
    if (this.boltTimer > 0) {
      this.boltTimer = Math.max(0, this.boltTimer - dt);
      const p = 1 - this.boltTimer / 0.65;
      if (p < 0.25) {
        this.boltGroup.rotation.z = (p / 0.25) * 0.85;
        this.boltGroup.position.z = 0;
      } else if (p < 0.55) {
        this.boltGroup.rotation.z = 0.85;
        this.boltGroup.position.z = ((p - 0.25) / 0.3) * 0.11;
      } else if (p < 0.8) {
        this.boltGroup.rotation.z = 0.85;
        this.boltGroup.position.z = (1 - (p - 0.55) / 0.25) * 0.11;
      } else {
        this.boltGroup.rotation.z = (1 - (p - 0.8) / 0.2) * 0.85;
        this.boltGroup.position.z = 0;
      }
    } else {
      this.boltGroup.rotation.z = 0;
      this.boltGroup.position.z = 0;
    }

    // 备用
    void this.tmpPos;
  }

  dispose(): void {
    this.scopeTarget.dispose();
    this.hudTex.dispose();
  }
}
