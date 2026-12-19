import * as THREE from 'three';
import { QUALITY_CONFIG, type QualityPreset } from './types';

/**
 * 针对 PICO 4（单目 2160x2160，Adreno 650）调优的高锐度 WebXR 渲染管线：
 * - 硬件 MSAA 抗锯齿（禁用会发糊的 FXAA / 后处理模糊）
 * - WebXR 高 framebufferScaleFactor + 固定注视点渲染（Fixed Foveation）
 * - 安全离屏副相机渲染（渲染高分狙击镜 / Kill-Cam 全息追踪窗时不破坏 XR 帧状态）
 */
export class SharpRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly maxAnisotropy: number;
  private quality: QualityPreset = 'sharp';
  private prevViewport = new THREE.Vector4();
  private prevScissor = new THREE.Vector4();

  constructor(canvas: HTMLCanvasElement, initialQuality: QualityPreset = 'sharp') {
    this.quality = initialQuality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      depth: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // ACESFilmic 稍增对比度让方块高光和色彩更有质感，但不发灰发糊
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    // 关闭昂贵 ShadowMap，改用烘焙顶点 AO + 假接触阴影以稳住 PICO 4 高分辨率帧率
    this.renderer.shadowMap.enabled = false;
    this.renderer.xr.enabled = true;

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.applyQuality(initialQuality);
    this.resize(window.innerWidth, window.innerHeight);
  }

  applyQuality(preset: QualityPreset): void {
    this.quality = preset;
    const cfg = QUALITY_CONFIG[preset];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
    // WebXR 分辨率倍率与注视点渲染
    this.renderer.xr.setFramebufferScaleFactor(cfg.vrScale);
    if (typeof this.renderer.xr.setFoveation === 'function') {
      try {
        this.renderer.xr.setFoveation(cfg.foveation);
      } catch {
        // 某些浏览器或非 VR 会话下忽略
      }
    }
  }

  getQuality(): QualityPreset {
    return this.quality;
  }

  resize(width: number, height: number): void {
    if (this.renderer.xr.isPresenting) return;
    this.renderer.setSize(width, height, false);
  }

  /**
   * 安全地将某个副相机渲染到离屏 RenderTarget（如狙击镜或全息 Kill-Cam）。
   * 关键：在 WebXR presenting 状态下暂时关闭 xr.enabled，完成后完整还原渲染目标与视口。
   */
  renderToTarget(
    scene: THREE.Scene,
    camera: THREE.Camera,
    target: THREE.WebGLRenderTarget
  ): void {
    const r = this.renderer;
    const prevXr = r.xr.enabled;
    const prevRt = r.getRenderTarget();
    const prevAutoClear = r.autoClear;
    const prevScissorTest = r.getScissorTest();
    r.getViewport(this.prevViewport);
    r.getScissor(this.prevScissor);

    r.xr.enabled = false;
    r.autoClear = true;
    r.setScissorTest(false);
    r.setRenderTarget(target);
    r.clear(true, true, true);
    r.render(scene, camera);

    r.setRenderTarget(prevRt);
    r.setScissorTest(prevScissorTest);
    r.setViewport(this.prevViewport);
    r.setScissor(this.prevScissor);
    r.autoClear = prevAutoClear;
    r.xr.enabled = prevXr;
  }

  /** 获取当前帧的 DrawCall 与三角形统计 */
  getStats(): { calls: number; triangles: number } {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }
}
