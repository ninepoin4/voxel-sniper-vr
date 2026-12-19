import * as THREE from 'three';
import { SharpRenderer } from '../engine/renderer';
import { ParticlePool } from '../engine/particles';
import { SoundEngine } from '../engine/audio';
import { XrSpatialHud } from '../engine/xrHud';
import {
  QUALITY_CONFIG,
  type BuiltLevel,
  type EnemyTarget,
  type GameSettings,
  type LevelRuntimeContext,
  type LevelScoreStats,
  type ShotOutcome,
} from '../engine/types';
import { SniperRifle } from './weapon';
import { updateEnemies } from './character';
import { BulletTimeSystem } from './bulletTime';
import { LEVELS } from './levels';

export interface HudCallbacks {
  onHudUpdate: (data: {
    levelName: string;
    aliveTargets: number;
    totalTargets: number;
    windX: number;
    maskLevel: number;
    ammo: number;
    maxAmmo: number;
    fps: number;
    drawCalls: number;
    qualityLabel: string;
    scoped: boolean;
    mag: number;
    rangeM: number;
    breath: number;
    windMarkerX: number;
    windMarkerY: number;
    alertText: string;
    banner: { tag: string; detail: string } | null;
    statusText: string;
  }) => void;
  onLevelComplete: (stats: LevelScoreStats) => void;
  onVrStateChange: (presenting: boolean, supported: boolean, message: string) => void;
  onSettingsSync: (settings: GameSettings, levelIndex: number) => void;
  onMenuToggle: (open: boolean) => void;
}

export class GameManager {
  public readonly sharp: SharpRenderer;
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, 420);
  public readonly rig = new THREE.Group();
  public readonly audio = new SoundEngine();
  public readonly particles = new ParticlePool();
  public readonly rifle: SniperRifle;
  public readonly bulletTime: BulletTimeSystem;
  public readonly xrHud: XrSpatialHud;

  public settings: GameSettings = {
    quality: 'sharp',
    killCamMode: 'holo',
    assistMode: 'normal',
  };

  private currentLevelIdx = 0;
  private level: BuiltLevel | null = null;
  private callbacks: HudCallbacks;

  private isPlayingDesktop = false;
  private menuOpen = true;
  private levelFinished = false;
  private vrSupported = false;
  private xrSession: XRSession | null = null;

  // WebXR 手柄与射线
  private controller0: THREE.XRTargetRaySpace;
  private controller1: THREE.XRTargetRaySpace;
  private rightController: THREE.XRTargetRaySpace | null = null;
  private leftController: THREE.XRTargetRaySpace | null = null;
  private rightSource: XRInputSource | null = null;
  private leftSource: XRInputSource | null = null;
  private rayLine: THREE.Line;
  private prevTrigger = false;
  private prevBtnA = false;
  private prevBtnB = false;
  private prevBtnX = false;
  private snapCooldown = 0;
  private magCooldown = 0;
  private raycaster = new THREE.Raycaster();
  private laserEnabled = true;

  // 桌面视角控制
  private desktopYaw = 0;
  private desktopPitch = 0;
  private isDragging = false;
  private dragMoved = 0;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private desktopScoped = false;
  private breathHeld = false;
  private breathStamina = 1.0;

  // 武器与关卡运行时状态
  private maxAmmo = 5;
  private ammo = 5;
  private reloadTimer = 0;
  private boltCooldown = 0;
  private soundMaskLevel = 0;
  private wind = new THREE.Vector3();
  private elapsed = 0;
  private levelElapsed = 0;
  private lastFrameMs = performance.now();
  private fpsAcc = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private scopeFrameSkip = 0;

  // 反馈提示与统计
  private alertText = '';
  private alertTimer = 0;
  private banner: { tag: string; detail: string } | null = null;
  private bannerTimer = 0;
  private pendingGlasses: Array<{ trigger: (pt: THREE.Vector3, ctx: LevelRuntimeContext) => void; point: THREE.Vector3 }> = [];
  private pendingOutcome: ShotOutcome | null = null;
  private shotsFired = 0;
  private hits = 0;
  private headshots = 0;
  private accidents = 0;
  private maskedShots = 0;
  private maxDistance = 0;
  private playerHp = 100;
  private currentRangeM = 0;
  private windMarkerX = 0;
  private windMarkerY = 0;

  // 桌面端辅助：全息追踪窗临时挂载用
  private desktopHoloMesh: THREE.Mesh;
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpQ1 = new THREE.Quaternion();
  private tmpQ2 = new THREE.Quaternion();

  constructor(canvas: HTMLCanvasElement, callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    this.sharp = new SharpRenderer(canvas, this.settings.quality);
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();

    this.rig.add(this.camera);
    this.scene.add(this.rig);
    this.scene.add(this.particles.group);

    const qCfg = QUALITY_CONFIG[this.settings.quality];
    this.rifle = new SniperRifle(qCfg.scopeRes);
    this.scene.add(this.rifle.root);

    this.bulletTime = new BulletTimeSystem(qCfg.killCamW, qCfg.killCamH);
    this.scene.add(this.bulletTime.bulletGroup, this.bulletTime.tracerLine, this.bulletTime.killCamGroup);

    // 桌面端右侧浮动全息 Kill-Cam 预览（不遮挡整个视野）
    this.desktopHoloMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.36),
      new THREE.MeshBasicMaterial({ map: this.bulletTime.killCamTarget.texture })
    );
    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(0.67, 0.39),
      new THREE.MeshBasicMaterial({ color: 0x35d4ff, transparent: true, opacity: 0.72 })
    );
    frame.position.z = -0.004;
    this.desktopHoloMesh.add(frame);
    this.desktopHoloMesh.position.set(0.36, 0.14, -1.05);
    this.desktopHoloMesh.visible = false;
    this.camera.add(this.desktopHoloMesh);

    this.xrHud = new XrSpatialHud((actionId) => this.handleXrMenuAction(actionId));
    this.scene.add(this.xrHud.menuGroup, this.xrHud.wristBar);

    // WebXR 手柄
    this.controller0 = this.sharp.renderer.xr.getController(0);
    this.controller1 = this.sharp.renderer.xr.getController(1);
    this.rig.add(this.controller0, this.controller1);

    const rayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -4),
    ]);
    this.rayLine = new THREE.Line(
      rayGeo,
      new THREE.LineBasicMaterial({ color: 0x35d4ff, transparent: true, opacity: 0.8 })
    );
    this.rayLine.visible = false;
    this.scene.add(this.rayLine);

    const bindController = (ctrl: THREE.XRTargetRaySpace) => {
      ctrl.addEventListener('connected', (ev) => {
        const src = (ev as unknown as { data: XRInputSource }).data;
        if (src.handedness === 'left') {
          this.leftController = ctrl;
          this.leftSource = src;
        } else {
          this.rightController = ctrl;
          this.rightSource = src;
        }
      });
      ctrl.addEventListener('disconnected', () => {
        if (this.leftController === ctrl) {
          this.leftController = null;
          this.leftSource = null;
        }
        if (this.rightController === ctrl) {
          this.rightController = null;
          this.rightSource = null;
        }
      });
      ctrl.addEventListener('selectstart', () => {
        // 兜底触发：某些浏览器或模拟手柄仅触发 selectstart
        if (this.sharp.renderer.xr.isPresenting && ctrl === (this.rightController ?? this.controller0)) {
          if (!this.xrHud.menuGroup.visible) {
            this.fireOrSkip();
          }
        }
      });
    };
    bindController(this.controller0);
    bindController(this.controller1);

    this.bindDesktopEvents(canvas);
    void this.checkXrSupport();
    this.loadLevel(0);
    this.sharp.renderer.setAnimationLoop(() => this.tick());
  }

  private async checkXrSupport(): Promise<void> {
    if (!navigator.xr) {
      this.vrSupported = false;
      this.callbacks.onVrStateChange(false, false, '当前浏览器未检测到 WebXR（PC 端可直接用键鼠体验；PICO 4 浏览器可直连进入 VR）');
      return;
    }
    try {
      this.vrSupported = await navigator.xr.isSessionSupported('immersive-vr');
      this.callbacks.onVrStateChange(
        false,
        this.vrSupported,
        this.vrSupported
          ? '已检测到 WebXR 头显支持！点击上方按钮即可进入 VR'
          : '浏览器支持 WebXR API，但未连接 VR 头显（可直接点「电脑键鼠体验」）'
      );
    } catch {
      this.vrSupported = false;
      this.callbacks.onVrStateChange(false, false, 'WebXR 检测失败，请确认使用 HTTPS 或 localhost 访问');
    }
  }

  async enterVr(): Promise<void> {
    this.audio.unlock();
    if (!navigator.xr) {
      this.callbacks.onVrStateChange(false, false, '当前环境不支持 WebXR，请用 PICO 4 浏览器打开 HTTPS 地址');
      return;
    }
    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.xrSession = session;
      this.sharp.renderer.xr.setReferenceSpaceType('local-floor');
      this.sharp.applyQuality(this.settings.quality);
      await this.sharp.renderer.xr.setSession(session);
      this.menuOpen = false;
      this.isPlayingDesktop = false;
      this.callbacks.onMenuToggle(false);
      this.xrHud.menuGroup.visible = false;
      this.xrHud.wristBar.visible = true;
      this.rifle.root.visible = true;
      this.rifle.setScopeLiveTexture(true);
      this.rifle.setLaserVisible(this.laserEnabled);
      this.desktopHoloMesh.visible = false;
      this.callbacks.onVrStateChange(true, true, '已进入 VR 模式');

      session.addEventListener('end', () => {
        this.xrSession = null;
        this.xrHud.menuGroup.visible = false;
        this.xrHud.wristBar.visible = false;
        this.rayLine.visible = false;
        this.menuOpen = true;
        this.callbacks.onMenuToggle(true);
        this.callbacks.onVrStateChange(false, this.vrSupported, '已退出 VR 会话');
      });
    } catch (err) {
      this.callbacks.onVrStateChange(false, false, `无法启动 VR：${(err as Error).message}`);
    }
  }

  startDesktopPlay(): void {
    this.audio.unlock();
    this.isPlayingDesktop = true;
    this.menuOpen = false;
    this.callbacks.onMenuToggle(false);
    this.xrHud.menuGroup.visible = false;
    this.xrHud.wristBar.visible = false;
    this.rifle.root.visible = true;
    this.rifle.setScopeLiveTexture(false);
    this.rifle.setLaserVisible(false);
    this.lockPointerSafe();
  }

  private lockPointerSafe(): void {
    const canvas = this.sharp.renderer.domElement;
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // 无头环境或被拒绝时自动使用拖拽降级
      }
    }
  }

  openMenu(): void {
    this.menuOpen = true;
    this.desktopScoped = false;
    this.callbacks.onMenuToggle(true);
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.sharp.applyQuality(this.settings.quality);
    const cfg = QUALITY_CONFIG[this.settings.quality];
    this.rifle.setScopeResolution(cfg.scopeRes);
    this.bulletTime.setResolution(cfg.killCamW, cfg.killCamH);
    this.callbacks.onSettingsSync(this.settings, this.currentLevelIdx);
    if (this.xrHud.menuGroup.visible && this.level) {
      this.xrHud.renderMenu(
        LEVELS.map((l) => l.meta),
        this.currentLevelIdx,
        this.settings
      );
    }
  }

  loadLevel(index: number): void {
    const safeIdx = (index + LEVELS.length) % LEVELS.length;
    this.currentLevelIdx = safeIdx;
    if (this.level) {
      this.scene.remove(this.level.group);
      this.level.dispose();
    }
    this.bulletTime.skip();
    this.particles.clear();
    this.audio.setBulletTime(false);

    const def = LEVELS[safeIdx];
    const built = def.build(this.sharp.maxAnisotropy);
    this.level = built;
    this.scene.add(built.group);
    this.scene.fog = new THREE.Fog(built.meta.fogColor, built.meta.fogNear, built.meta.fogFar);

    this.rig.position.copy(built.meta.playerSpawn);
    this.rig.rotation.set(0, built.meta.playerYaw, 0);
    // 桌面模式下 camera 模拟 1.6m 眼高
    if (!this.sharp.renderer.xr.isPresenting) {
      this.camera.position.set(0, 1.55, 0);
    }
    this.desktopYaw = built.meta.playerYaw;
    this.desktopPitch = -0.02;
    this.desktopScoped = false;
    this.wind.copy(built.meta.baseWind);
    this.soundMaskLevel = 0;

    this.ammo = this.maxAmmo;
    this.reloadTimer = 0;
    this.boltCooldown = 0;
    this.breathStamina = 1.0;
    this.levelElapsed = 0;
    this.levelFinished = false;
    this.shotsFired = 0;
    this.hits = 0;
    this.headshots = 0;
    this.accidents = 0;
    this.maskedShots = 0;
    this.maxDistance = 0;
    this.playerHp = 100;
    this.alertText = '';
    this.alertTimer = 0;
    this.banner = { tag: `第 ${safeIdx + 1} 关`, detail: `${built.meta.name} · ${built.meta.subtitle}` };
    this.bannerTimer = 3.2;

    this.callbacks.onSettingsSync(this.settings, safeIdx);
    this.xrHud.renderMenu(
      LEVELS.map((l) => l.meta),
      this.currentLevelIdx,
      this.settings
    );
  }

  getCurrentLevelIndex(): number {
    return this.currentLevelIdx;
  }

  private handleXrMenuAction(actionId: string): void {
    this.audio.play('click', 1.0);
    if (actionId.startsWith('level:')) {
      const idx = Number(actionId.split(':')[1]);
      this.loadLevel(idx);
      this.xrHud.menuGroup.visible = false;
    } else if (actionId === 'resume') {
      this.xrHud.menuGroup.visible = false;
    } else if (actionId === 'restart') {
      this.loadLevel(this.currentLevelIdx);
      this.xrHud.menuGroup.visible = false;
    } else if (actionId === 'exitvr') {
      void this.xrSession?.end();
    } else if (actionId === 'cycle:quality') {
      const order: GameSettings['quality'][] = ['balanced', 'sharp', 'ultra'];
      const next = order[(order.indexOf(this.settings.quality) + 1) % order.length];
      this.updateSettings({ quality: next });
    } else if (actionId === 'cycle:killcam') {
      const order: GameSettings['killCamMode'][] = ['holo', 'cinema', 'off'];
      const next = order[(order.indexOf(this.settings.killCamMode) + 1) % order.length];
      this.updateSettings({ killCamMode: next });
    } else if (actionId === 'cycle:assist') {
      const order: GameSettings['assistMode'][] = ['normal', 'sim', 'arcade'];
      const next = order[(order.indexOf(this.settings.assistMode) + 1) % order.length];
      this.updateSettings({ assistMode: next });
    }
  }

  private buildRuntimeContext(): LevelRuntimeContext {
    const headPos = new THREE.Vector3();
    this.camera.getWorldPosition(headPos);
    return {
      scene: this.scene,
      enemies: this.level?.enemies ?? [],
      hazards: this.level?.hazards ?? [],
      colliders: this.level?.colliders ?? [],
      soundMaskLevel: this.soundMaskLevel,
      wind: this.wind,
      playerHeadPos: headPos,
      spawnBurst: (pos, color, count, speed, size) => this.particles.spawnBurst(pos, color, count, speed, size),
      spawnSmoke: (pos, color, count, scale, life) => this.particles.spawnSmoke(pos, color, count, scale, life),
      spawnRing: (pos, dir, color, scale) => this.particles.spawnRing(pos, dir, color, scale),
      playSfx: (name, vol, pitch) => this.audio.play(name, vol, pitch),
      onAccidentKill: (enemy, reason, pos) => this.applyAccidentKill(enemy, reason, pos),
      onAlert: (msg) => {
        this.alertText = msg;
        this.alertTimer = 2.8;
        this.audio.play('alert', 0.9);
      },
      onBanner: (tag, detail) => {
        this.banner = { tag, detail };
        this.bannerTimer = 2.8;
      },
      onPlayerDamaged: (amt) => {
        this.playerHp = Math.max(20, this.playerHp - amt);
        this.alertText = `遭受反狙击命中！(装甲 ${this.playerHp}%)`;
        this.alertTimer = 2.5;
      },
    };
  }

  private applyAccidentKill(enemy: EnemyTarget, reason: string, pos: THREE.Vector3): void {
    if (!enemy.alive) return;
    const ep = new THREE.Vector3();
    enemy.root.getWorldPosition(ep);
    const dir = ep.clone().sub(pos).normalize();
    enemy.kill('hazard', reason, dir);
    this.accidents++;
    this.hits++;
    this.banner = { tag: '意外击杀', detail: `${enemy.name} · ${reason}` };
    this.bannerTimer = 3.0;
    this.particles.spawnBurst(ep.add(new THREE.Vector3(0, 1.2, 0)), 0xff4757, 18, 8, 0.16);
    this.checkLevelComplete();
  }

  private checkLevelComplete(): void {
    if (!this.level || this.levelFinished) return;
    const remaining = this.level.enemies.filter((e) => e.required && e.alive).length;
    if (remaining === 0) {
      this.levelFinished = true;
      this.desktopScoped = false;
      this.audio.play('complete', 1.0);
      const totalTargets = this.level.enemies.filter((e) => e.required).length;
      const accuracy = this.shotsFired > 0 ? this.hits / this.shotsFired : 1;
      const score = Math.round(
        totalTargets * 500 +
          this.headshots * 350 +
          this.accidents * 450 +
          this.maskedShots * 250 +
          accuracy * 400
      );
      const rank: LevelScoreStats['rank'] =
        score >= 2800 ? 'S' : score >= 2100 ? 'A' : score >= 1400 ? 'B' : 'C';

      if (this.sharp.renderer.xr.isPresenting) {
        this.xrHud.placeInFrontOf(this.camera, 1.9, 0.05);
        this.xrHud.menuGroup.visible = true;
        this.xrHud.renderMenu(
          LEVELS.map((l) => l.meta),
          this.currentLevelIdx,
          this.settings,
          `任务完成！评级 ${rank} · 得分 ${score}`
        );
      } else {
        if (document.pointerLockElement) document.exitPointerLock?.();
        this.callbacks.onLevelComplete({
          levelId: this.level.meta.id,
          levelName: this.level.meta.name,
          rank,
          score,
          shotsFired: this.shotsFired,
          hits: this.hits,
          headshots: this.headshots,
          accidents: this.accidents,
          maskedShots: this.maskedShots,
          maxDistance: Math.round(this.maxDistance),
          elapsedSec: Math.round(this.levelElapsed),
        });
      }
    }
  }

  /** 开火或跳过当前慢动作特写 */
  fireOrSkip(): void {
    this.audio.unlock();
    if (!this.level || this.levelFinished) return;

    // 子弹时间中再次扣扳机 → 立即结算并跳过特写
    if (this.bulletTime.state?.active) {
      if (!this.bulletTime.state.hitDone) {
        this.resolvePendingImpact();
      }
      this.bulletTime.skip();
      this.audio.setBulletTime(false);
      this.boltCooldown = 0.25;
      return;
    }

    if (this.reloadTimer > 0 || this.boltCooldown > 0) return;
    if (this.ammo <= 0) {
      this.reloadTimer = 1.25;
      this.audio.play('reload', 1.0);
      this.banner = { tag: '装填中', detail: '正在补充狙击弹匣...' };
      this.bannerTimer = 1.25;
      return;
    }

    this.ammo--;
    this.shotsFired++;
    this.boltCooldown = 0.68;
    this.rifle.triggerFire();

    // 射击方向：VR 取枪口世界朝向；桌面开镜/腰射均从屏幕准心射线发射
    let origin: THREE.Vector3;
    let dir: THREE.Vector3;
    if (this.sharp.renderer.xr.isPresenting) {
      const ray = this.rifle.getMuzzleWorldRay();
      origin = ray.origin;
      dir = ray.dir;
    } else {
      origin = new THREE.Vector3();
      this.camera.getWorldPosition(origin);
      dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    }

    const ctx = this.buildRuntimeContext();
    const masked = ctx.soundMaskLevel > 0.55;
    if (masked) this.maskedShots++;
    this.audio.play('shot', masked ? 0.8 : 1.05, masked ? 0.92 : 1.0);
    setTimeout(() => {
      if (!this.bulletTime.state?.active) this.audio.play('bolt', 0.72);
    }, 260);

    // 枪口激波环与白烟
    this.particles.spawnRing(origin, dir, 0xffd166, 0.42);
    this.particles.spawnSmoke(origin, 0xdfe7ef, 3, 0.22, 0.55);

    const sim = this.bulletTime.simulateShot(origin, dir, ctx, this.settings.assistMode);
    this.pendingGlasses = sim.shatteredGlasses.map((g) => ({
      trigger: (pt, c) => g.trigger(pt, c),
      point: g.mesh.getWorldPosition(new THREE.Vector3()),
    }));
    this.pendingOutcome = sim.outcome;

    // 碎窗先瞬间碎裂反馈（如果是穿透杀敌，让玩家能看到穿透感）
    const hasBigImpact =
      sim.outcome.hitType === 'head' ||
      sim.outcome.hitType === 'heart' ||
      (sim.outcome.enemy && sim.outcome.enemy.required) ||
      (sim.outcome.hazard &&
        sim.outcome.hazard.kind !== 'glass-pane');

    if (sim.outcome.distance > this.maxDistance && (sim.outcome.enemy || sim.outcome.hazard)) {
      this.maxDistance = sim.outcome.distance;
    }

    // 声音警戒（若未处于钟声掩护窗口）
    if (!masked) {
      for (const e of this.level.enemies) {
        if (e.alive) e.alerted = true;
      }
      if (this.level.meta.id === 'clockwork-belfry') {
        this.alertText = '枪声未受掩护！塔内目标已警戒加快走位';
        this.alertTimer = 2.6;
      }
    } else {
      this.banner = { tag: '完美掩护', detail: '声浪完美掩盖枪声！' };
      this.bannerTimer = 1.8;
    }

    if (hasBigImpact && this.settings.killCamMode !== 'off') {
      // 提前将桌面端玻璃碎裂触发
      for (const g of this.pendingGlasses) g.trigger(g.point, ctx);
      this.pendingGlasses = [];

      this.bulletTime.startKillCam(
        sim.path,
        sim.outcome,
        this.settings.killCamMode,
        this.camera,
        this.sharp.renderer.xr.isPresenting,
        () => {
          this.audio.setBulletTime(true);
          this.audio.play('killcam', 0.95);
        }
      );
      if (this.ammo === 0) this.reloadTimer = 1.1;
    } else {
      // 常规快射立即结算
      this.resolvePendingImpact();
      if (this.ammo === 0) {
        this.reloadTimer = 1.25;
        this.audio.play('reload', 0.9);
      }
    }
  }

  private resolvePendingImpact(): void {
    const out = this.pendingOutcome;
    if (!out || !this.level) return;
    const ctx = this.buildRuntimeContext();

    for (const g of this.pendingGlasses) {
      g.trigger(g.point, ctx);
    }
    this.pendingGlasses = [];

    if (out.hitType === 'hazard' && out.hazard && out.hazard.active) {
      out.hazard.trigger(out.point, ctx);
      this.hits++;
    } else if (out.enemy && out.enemy.alive) {
      this.hits++;
      if (out.hitType === 'head' || out.hitType === 'heart') {
        this.headshots++;
        this.audio.play('headshot', 1.15);
        this.particles.spawnBurst(out.point, 0xff2244, 24, 9, 0.14);
        this.particles.spawnBurst(out.point, 0xe6fbff, 12, 7, 0.11); // 骨碎方块
        this.particles.spawnRing(out.point, out.normal, 0xff4757, 1.8);
      } else {
        this.audio.play('hit', 1.0, 0.9);
        this.particles.spawnBurst(out.point, 0xff4757, 14, 7, 0.13);
      }
      const killDir = out.normal.clone().negate();
      const hitZone = out.hitType === 'miss' ? 'body' : out.hitType;
      out.enemy.kill(hitZone, out.label, killDir);
      this.banner = {
        tag: out.hitType === 'head' ? '爆头绝杀' : out.hitType === 'heart' ? '穿心绝杀' : '命中击杀',
        detail: `${out.enemy.name} · ${Math.round(out.distance)}m`,
      };
      this.bannerTimer = 2.6;
      this.checkLevelComplete();
    } else if (out.hitType === 'wall') {
      this.particles.spawnBurst(out.point, 0xd8cbb8, 10, 6, 0.12);
      this.particles.spawnSmoke(out.point, 0xcac2b8, 4, 0.45, 0.8);
    }

    this.pendingOutcome = null;
  }

  /** 更新瞄准测距与风偏辅助环（让高分镜筒极度实用！） */
  private updateRangeAndWindPreview(): void {
    if (!this.level) return;
    let origin: THREE.Vector3;
    let dir: THREE.Vector3;
    if (this.sharp.renderer.xr.isPresenting) {
      const ray = this.rifle.getMuzzleWorldRay();
      origin = ray.origin;
      dir = ray.dir;
    } else {
      origin = new THREE.Vector3();
      this.camera.getWorldPosition(origin);
      dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    }

    // 快速估算距离（取射线到最近活着目标/机关的投影距离，默认 56m）
    let bestRange = 56;
    let minAngle = 0.25;
    for (const e of this.level.enemies) {
      if (!e.alive) continue;
      e.getWorldHeadCenter(this.tmpV1);
      this.tmpV2.subVectors(this.tmpV1, origin);
      const d = this.tmpV2.length();
      if (d < 2) continue;
      this.tmpV2.divideScalar(d);
      const dot = THREE.MathUtils.clamp(this.tmpV2.dot(dir), -1, 1);
      const ang = Math.acos(dot);
      if (ang < minAngle) {
        minAngle = ang;
        bestRange = d;
      }
    }
    this.currentRangeM = bestRange;

    const { dropY, windX } = this.bulletTime.computeBallisticOffset(
      bestRange,
      this.wind,
      this.settings.assistMode
    );
    const fovRad = THREE.MathUtils.degToRad(56 / this.rifle.getMagnification());
    const halfSpan = Math.tan(fovRad * 0.5) * bestRange;
    // 子弹受风偏右(+X)且下坠(-Y)，所以瞄准点应反偏(-windX, +dropY)
    this.windMarkerX = THREE.MathUtils.clamp(-windX / halfSpan * 0.5, -0.35, 0.35);
    this.windMarkerY = THREE.MathUtils.clamp(dropY / halfSpan * 0.5, -0.35, 0.35);
    if (this.settings.assistMode === 'sim') {
      this.rifle.setWindMarker(0, 0);
    } else {
      this.rifle.setWindMarker(this.windMarkerX, this.windMarkerY);
    }
  }

  private updateXrInput(dt: number): void {
    const ctrl = this.rightController ?? this.controller0;
    const src = this.rightSource;
    const offCtrl = this.leftController ?? (ctrl === this.controller0 ? this.controller1 : this.controller0);
    const offSrc = this.leftSource;

    // 读取右/左按键状态
    const rGp = src?.gamepad;
    const lGp = offSrc?.gamepad;
    const triggerDown = Boolean(rGp?.buttons[0]?.pressed && rGp.buttons[0].value > 0.5);
    const leftGrip = Boolean(lGp?.buttons[1]?.pressed);
    const btnA = Boolean(rGp?.buttons[4]?.pressed);
    const btnB = Boolean(rGp?.buttons[5]?.pressed);
    const btnX = Boolean(lGp?.buttons[4]?.pressed);
    const stickX = rGp?.axes[2] ?? 0;
    const stickY = rGp?.axes[3] ?? 0;

    // 武器跟随右手柄位姿（支持左手 Grip 靠近护木触发双手稳枪！）
    ctrl.getWorldPosition(this.tmpV1);
    ctrl.getWorldQuaternion(this.tmpQ1);
    if (leftGrip && offCtrl) {
      offCtrl.getWorldPosition(this.tmpV2);
      const dist = this.tmpV1.distanceTo(this.tmpV2);
      if (dist > 0.14 && dist < 0.95) {
        const aimDir = this.tmpV2.clone().sub(this.tmpV1).normalize();
        const lookMat = new THREE.Matrix4().lookAt(this.tmpV1, this.tmpV1.clone().add(aimDir), new THREE.Vector3(0, 1, 0));
        this.tmpQ2.setFromRotationMatrix(lookMat);
        // 平滑插值稳枪，大幅降低双手抖动
        this.rifle.root.position.lerp(this.tmpV1, Math.min(1, dt * 18));
        this.rifle.root.quaternion.slerp(this.tmpQ2, Math.min(1, dt * 16));
      } else {
        this.rifle.root.position.copy(this.tmpV1);
        this.rifle.root.quaternion.copy(this.tmpQ1);
      }
    } else {
      this.rifle.root.position.copy(this.tmpV1);
      this.rifle.root.quaternion.copy(this.tmpQ1);
    }

    // 腕部 HUD 附着在左前臂上方
    if (offCtrl && this.xrHud.wristBar.visible) {
      offCtrl.getWorldPosition(this.tmpV2);
      this.xrHud.wristBar.position.copy(this.tmpV2).add(new THREE.Vector3(0, 0.14, 0));
      this.xrHud.wristBar.lookAt(this.camera.getWorldPosition(this.tmpV1));
    }

    // A 键：切换 3D 空间菜单
    if (btnA && !this.prevBtnA) {
      if (this.xrHud.menuGroup.visible) {
        this.xrHud.menuGroup.visible = false;
      } else {
        this.xrHud.placeInFrontOf(this.camera, 1.95, 0.05);
        this.xrHud.renderMenu(
          LEVELS.map((l) => l.meta),
          this.currentLevelIdx,
          this.settings
        );
        this.xrHud.menuGroup.visible = true;
      }
    }
    this.prevBtnA = btnA;

    // B 键：切换激光辅助线
    if (btnB && !this.prevBtnB) {
      this.laserEnabled = !this.laserEnabled;
      this.rifle.setLaserVisible(this.laserEnabled);
      this.audio.play('click', 0.8);
    }
    this.prevBtnB = btnB;

    // X 键：快速重开
    if (btnX && !this.prevBtnX) {
      this.loadLevel(this.currentLevelIdx);
    }
    this.prevBtnX = btnX;

    // 摇杆左右防晕快转 30°
    if (this.snapCooldown > 0) this.snapCooldown -= dt;
    if (Math.abs(stickX) > 0.72 && this.snapCooldown <= 0) {
      this.rig.rotation.y += stickX > 0 ? -Math.PI / 6 : Math.PI / 6;
      this.snapCooldown = 0.34;
    }

    // 摇杆上下调节倍镜倍率
    if (this.magCooldown > 0) this.magCooldown -= dt;
    if (Math.abs(stickY) > 0.65 && this.magCooldown <= 0) {
      this.rifle.cycleMagnification(stickY < 0 ? 1 : -1);
      this.audio.play('click', 0.9);
      this.magCooldown = 0.32;
    }

    // 如果 3D 空间菜单开着，使用右手柄射线交互
    if (this.xrHud.menuGroup.visible) {
      const origin = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      ctrl.getWorldPosition(origin);
      ctrl.getWorldQuaternion(quat);
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).normalize();
      this.raycaster.set(origin, dir);
      const hits = this.raycaster.intersectObjects(this.xrHud.rayTargets, false);
      const linePos = this.rayLine.geometry.attributes.position as THREE.BufferAttribute;
      linePos.setXYZ(0, origin.x, origin.y, origin.z);
      const end = hits.length > 0 ? hits[0].point : origin.clone().addScaledVector(dir, 3.2);
      linePos.setXYZ(1, end.x, end.y, end.z);
      linePos.needsUpdate = true;
      this.rayLine.visible = true;

      const click = triggerDown && !this.prevTrigger;
      this.xrHud.interactUv(
        hits.length > 0 ? hits[0].uv ?? null : null,
        click,
        LEVELS.map((l) => l.meta),
        this.currentLevelIdx,
        this.settings
      );
    } else {
      this.rayLine.visible = false;
      if (triggerDown && !this.prevTrigger) {
        this.fireOrSkip();
      }
    }
    this.prevTrigger = triggerDown;
  }

  private updateDesktopInput(dt: number): void {
    // 桌面端把武器放在右下方，开镜时隐藏枪模并使用全屏超清光学狙击镜
    this.rifle.root.visible = !this.desktopScoped && !this.menuOpen;
    this.camera.rotation.order = 'YXZ';
    // 屏息减少极轻微呼吸晃动
    const swayAmt = this.breathHeld ? 0.00025 : this.desktopScoped ? 0.0018 : 0;
    const swayX = Math.sin(this.elapsed * 1.45) * swayAmt;
    const swayY = Math.cos(this.elapsed * 1.9) * swayAmt * 0.8;
    this.camera.rotation.y = this.desktopYaw + swayX;
    this.camera.rotation.x = this.desktopPitch + swayY;

    const targetFov = this.desktopScoped ? Math.max(4.5, 56 / this.rifle.getMagnification()) : 60;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 16));
    this.camera.updateProjectionMatrix();

    // 同步枪模至相机右下方（开阔视野，绝不遮挡前车与右侧机关）
    this.camera.getWorldPosition(this.tmpV1);
    this.camera.getWorldQuaternion(this.tmpQ1);
    const offset = new THREE.Vector3(0.30, -0.29, -0.54).applyQuaternion(this.tmpQ1);
    this.rifle.root.position.copy(this.tmpV1).add(offset);
    this.rifle.root.quaternion.copy(this.tmpQ1);

    // 屏息耐力
    if (this.breathHeld && this.desktopScoped) {
      this.breathStamina = Math.max(0, this.breathStamina - dt * 0.28);
      if (this.breathStamina <= 0.02) this.breathHeld = false;
    } else {
      this.breathStamina = Math.min(1, this.breathStamina + dt * 0.35);
    }
  }

  private bindDesktopEvents(canvas: HTMLCanvasElement): void {
    window.addEventListener('resize', () => {
      this.sharp.resize(window.innerWidth, window.innerHeight);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });

    canvas.addEventListener('mousedown', (ev) => {
      if (this.sharp.renderer.xr.isPresenting || this.menuOpen || this.levelFinished) return;
      this.audio.unlock();
      if (ev.button === 0) {
        if (!this.isPlayingDesktop) return;
        this.isDragging = true;
        this.dragMoved = 0;
        this.lastMouseX = ev.clientX;
        this.lastMouseY = ev.clientY;
        if (document.pointerLockElement === canvas) {
          this.fireOrSkip();
        }
      } else if (ev.button === 2) {
        this.desktopScoped = true;
      }
    });

    window.addEventListener('mouseup', (ev) => {
      if (ev.button === 0) {
        if (this.isDragging && document.pointerLockElement !== canvas && this.dragMoved < 6 && this.isPlayingDesktop && !this.menuOpen) {
          this.fireOrSkip();
        }
        this.isDragging = false;
      }
      if (ev.button === 2) this.desktopScoped = false;
    });

    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

    window.addEventListener('mousemove', (ev) => {
      if (this.sharp.renderer.xr.isPresenting || !this.isPlayingDesktop || this.menuOpen) return;
      const sens = this.desktopScoped ? 0.0018 / Math.sqrt(this.rifle.getMagnification() * 0.5) : 0.0026;
      if (document.pointerLockElement === canvas) {
        this.desktopYaw -= ev.movementX * sens;
        this.desktopPitch -= ev.movementY * sens;
      } else if (this.isDragging) {
        const dx = ev.clientX - this.lastMouseX;
        const dy = ev.clientY - this.lastMouseY;
        this.dragMoved += Math.hypot(dx, dy);
        this.lastMouseX = ev.clientX;
        this.lastMouseY = ev.clientY;
        this.desktopYaw -= dx * sens * 1.4;
        this.desktopPitch -= dy * sens * 1.4;
      } else {
        return;
      }
      this.desktopYaw = THREE.MathUtils.clamp(this.desktopYaw, -1.35, 1.35);
      this.desktopPitch = THREE.MathUtils.clamp(this.desktopPitch, -0.75, 0.92);
    });

    window.addEventListener('wheel', (ev) => {
      if (!this.isPlayingDesktop || this.menuOpen) return;
      this.rifle.cycleMagnification(ev.deltaY < 0 ? 1 : -1);
      this.audio.play('click', 0.75);
    });

    window.addEventListener('keydown', (ev) => {
      if (this.sharp.renderer.xr.isPresenting) return;
      if (ev.key === 'Shift') {
        this.desktopScoped = true;
      } else if (ev.key === 'f' || ev.key === 'F') {
        this.breathHeld = true;
      } else if (ev.key === 'q' || ev.key === 'Q') {
        this.rifle.cycleMagnification(-1);
        this.audio.play('click', 0.75);
      } else if (ev.key === 'e' || ev.key === 'E') {
        this.rifle.cycleMagnification(1);
        this.audio.play('click', 0.75);
      } else if (ev.key === 'r' || ev.key === 'R') {
        this.loadLevel(this.currentLevelIdx);
      } else if (ev.key === 'Escape' || ev.key === 'm' || ev.key === 'M') {
        if (this.menuOpen) this.startDesktopPlay();
        else this.openMenu();
      } else if (ev.key === ' ' && this.isPlayingDesktop && !this.menuOpen) {
        this.fireOrSkip();
      } else if (ev.key >= '1' && ev.key <= '5') {
        this.loadLevel(Number(ev.key) - 1);
      }
    });

    window.addEventListener('keyup', (ev) => {
      if (ev.key === 'Shift') {
        this.desktopScoped = false;
        this.camera.fov = 60;
        this.camera.updateProjectionMatrix();
      } else if (ev.key === 'f' || ev.key === 'F') this.breathHeld = false;
    });
  }

  private tick(): void {
    const now = performance.now();
    const realDt = Math.min(0.05, (now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;
    this.elapsed += realDt;

    // FPS 统计
    this.fpsAcc += realDt;
    this.fpsFrames++;
    if (this.fpsAcc >= 0.35) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    const isVr = this.sharp.renderer.xr.isPresenting;

    // 输入更新
    if (isVr) {
      this.updateXrInput(realDt);
    } else {
      this.updateDesktopInput(realDt);
    }

    // 换弹与拉栓
    if (this.boltCooldown > 0) this.boltCooldown = Math.max(0, this.boltCooldown - realDt);
    if (this.reloadTimer > 0) {
      this.reloadTimer -= realDt;
      if (this.reloadTimer <= 0) {
        this.ammo = this.maxAmmo;
      }
    }
    this.rifle.update(realDt);

    // 提示计时器
    if (this.alertTimer > 0) {
      this.alertTimer -= realDt;
      if (this.alertTimer <= 0) this.alertText = '';
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDt;
      if (this.bannerTimer <= 0) this.banner = null;
    }

    // 子弹时间与世界模拟
    let timeScale = 1.0;
    const ctx = this.buildRuntimeContext();
    if (this.bulletTime.state?.active) {
      const bt = this.bulletTime.update(realDt, ctx, this.camera, isVr);
      timeScale = bt.timeScale;
      if (bt.impactNow) {
        this.resolvePendingImpact();
      }
      if (bt.finished) {
        this.audio.setBulletTime(false);
      }
    } else if (this.breathHeld && this.desktopScoped) {
      timeScale = 0.55; // 屏息微微放慢时间提升狙击手感
    }

    const simDt = realDt * timeScale;
    if (this.level) {
      if (!this.levelFinished && !this.menuOpen) {
        this.levelElapsed += simDt;
      }
      this.level.update(simDt, this.elapsed, ctx);
      this.soundMaskLevel = ctx.soundMaskLevel;
      updateEnemies(this.level.enemies, simDt, this.elapsed);
    }
    this.particles.update(simDt);

    // 测距、风偏辅助与枪侧小屏
    this.updateRangeAndWindPreview();
    this.rifle.updateSideHud(this.ammo, this.maxAmmo, this.wind.x, this.currentRangeM, this.soundMaskLevel > 0.55);

    // 离屏渲染 1：高分独立狙击镜（仅 VR 下渲染到枪身镜片，桌面模式直接用主相机变焦 + 矢量分划板！）
    if (isVr && this.level && !this.xrHud.menuGroup.visible) {
      const headPos = this.camera.getWorldPosition(this.tmpV1);
      const lensPos = this.rifle.getScopeLensWorldPos(this.tmpV2);
      const closeToEye = headPos.distanceTo(lensPos) < 0.72;
      this.scopeFrameSkip++;
      if (closeToEye || this.scopeFrameSkip % 3 === 0) {
        this.rifle.scopeCamera.updateMatrixWorld(true);
        const prevVis = this.rifle.root.visible;
        this.rifle.root.visible = false; // 避免枪口自身挡住镜相机
        this.sharp.renderToTarget(this.scene, this.rifle.scopeCamera, this.rifle.scopeTarget);
        this.rifle.root.visible = prevVis;
      }
    }

    // 离屏渲染 2：Kill-Cam 全息追踪窗（仅在子弹时间激活的 2-3 秒内渲染，平时零开销！）
    const btActive = Boolean(this.bulletTime.state?.active && this.settings.killCamMode !== 'off');
    if (btActive) {
      const prevHolo = this.bulletTime.killCamGroup.visible;
      const prevDeskHolo = this.desktopHoloMesh.visible;
      this.bulletTime.killCamGroup.visible = false;
      this.desktopHoloMesh.visible = false;
      this.sharp.renderToTarget(this.scene, this.bulletTime.killCamCamera, this.bulletTime.killCamTarget);
      this.bulletTime.killCamGroup.visible = isVr ? prevHolo : false;
      this.desktopHoloMesh.visible = !isVr && this.settings.killCamMode === 'holo';
      void prevDeskHolo;
    } else {
      this.desktopHoloMesh.visible = false;
    }

    // 主渲染：桌面 cinema 子弹时间模式直切电影镜头；VR 模式始终使用头显主相机保持零眩晕！
    if (!isVr && btActive && this.settings.killCamMode === 'cinema') {
      this.sharp.renderer.render(this.scene, this.bulletTime.killCamCamera);
    } else {
      this.sharp.renderer.render(this.scene, this.camera);
    }

    // 更新 VR 腕表与桌面 HUD
    if (this.level) {
      const total = this.level.enemies.filter((e) => e.required).length;
      const alive = this.level.enemies.filter((e) => e.required && e.alive).length;
      const statusText = this.level.getStatusText();
      if (isVr) {
        this.xrHud.updateWristBar(this.level.meta.name, alive, total, this.wind.x, this.soundMaskLevel, statusText);
      } else {
        const stats = this.sharp.getStats();
        this.callbacks.onHudUpdate({
          levelName: `第 ${this.currentLevelIdx + 1} 关 · ${this.level.meta.name}`,
          aliveTargets: alive,
          totalTargets: total,
          windX: this.wind.x,
          maskLevel: this.soundMaskLevel,
          ammo: this.ammo,
          maxAmmo: this.maxAmmo,
          fps: this.currentFps,
          drawCalls: stats.calls,
          qualityLabel: QUALITY_CONFIG[this.settings.quality].label,
          scoped: this.desktopScoped && !this.menuOpen && !btActive,
          mag: this.rifle.getMagnification(),
          rangeM: this.currentRangeM,
          breath: this.breathStamina,
          windMarkerX: this.windMarkerX,
          windMarkerY: this.windMarkerY,
          alertText: this.alertText,
          banner: this.banner,
          statusText,
        });
      }
    }
  }
}
