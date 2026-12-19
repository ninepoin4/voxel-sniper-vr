import * as THREE from 'three';
import type {
  AssistMode,
  EnemyTarget,
  HazardEntity,
  HitZone,
  KillCamMode,
  LevelRuntimeContext,
  ShotOutcome,
} from '../engine/types';

export interface ActiveBulletTime {
  active: boolean;
  path: THREE.Vector3[];
  totalDist: number;
  travelDist: number;
  speed: number;
  duration: number;
  elapsed: number;
  hitDone: boolean;
  hitstopTimer: number;
  lingerTimer: number;
  outcome: ShotOutcome;
  mode: KillCamMode;
  xrayEnemy: EnemyTarget | null;
  focusPoint: THREE.Vector3;
  shotDir: THREE.Vector3;
  lastRingDist: number;
  heartbeatTimer: number;
}

const GRAVITY_NORMAL = 3.6; // 调校为爽快可控的狙击物理下坠
const BULLET_SPEED = 115;

/**
 * 物理弹道模拟 + 穿透判定 + X-Ray 慢动作子弹时间 + 零眩晕全息追踪窗 Kill-Cam
 */
export class BulletTimeSystem {
  public readonly bulletGroup = new THREE.Group();
  public readonly killCamGroup = new THREE.Group(); // VR 全息追踪浮窗（头显保持稳定不晕！）
  public readonly killCamCamera: THREE.PerspectiveCamera;
  public readonly killCamTarget: THREE.WebGLRenderTarget;
  public readonly tracerLine: THREE.Line;

  public state: ActiveBulletTime | null = null;
  private screenMesh: THREE.Mesh;
  private screenFrame: THREE.Mesh;
  private infoCanvas: HTMLCanvasElement;
  private infoCtx: CanvasRenderingContext2D;
  private infoTex: THREE.CanvasTexture;
  private flashMat: THREE.MeshBasicMaterial;
  private flashMesh: THREE.Mesh;
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpBox = new THREE.Box3();
  private tmpSphere = new THREE.Sphere();
  private savedSkinColors = new Map<THREE.Mesh, number>();
  private tracerPositions: Float32Array;
  private desktopPreviewMesh: THREE.Mesh;

  constructor(kcWidth = 960, kcHeight = 540) {
    // 夸张精致的体素/铜质穿甲弹模型（便于特写镜头辨认旋转弹头）
    const casing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.038, 0.14, 12),
      new THREE.MeshPhongMaterial({ color: 0xffc857, shininess: 110, specular: 0xffffff })
    );
    casing.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.10, 12),
      new THREE.MeshPhongMaterial({ color: 0xff7b29, shininess: 120, specular: 0xffffff })
    );
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.12;
    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.088, 0.38, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    core.rotation.x = Math.PI / 2;
    core.position.z = 0.04;
    const coreOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.145, 0.62, 14, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    coreOuter.rotation.x = Math.PI / 2;
    coreOuter.position.z = 0.16;
    this.bulletGroup.add(casing, tip, core, coreOuter);
    this.bulletGroup.visible = false;

    // 弹道曳光尾迹
    this.tracerPositions = new Float32Array(60 * 3);
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(this.tracerPositions, 3));
    this.tracerLine = new THREE.Line(
      tGeo,
      new THREE.LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9 })
    );
    this.tracerLine.frustumCulled = false;
    this.tracerLine.visible = false;

    // ========= 独立 RenderTarget：全息战术慢动作追踪窗 =========
    this.killCamTarget = new THREE.WebGLRenderTarget(kcWidth, kcHeight, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 4,
    });
    this.killCamCamera = new THREE.PerspectiveCamera(44, kcWidth / kcHeight, 0.08, 280);

    // VR 浮空全息屏幕
    this.screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.63),
      new THREE.MeshBasicMaterial({ map: this.killCamTarget.texture })
    );
    this.screenFrame = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.69),
      new THREE.MeshBasicMaterial({ color: 0x35d4ff, transparent: true, opacity: 0.45 })
    );
    this.screenFrame.position.z = -0.008;

    // 顶部状态字幕条
    this.infoCanvas = document.createElement('canvas');
    this.infoCanvas.width = 768;
    this.infoCanvas.height = 96;
    this.infoCtx = this.infoCanvas.getContext('2d')!;
    this.infoTex = new THREE.CanvasTexture(this.infoCanvas);
    this.infoTex.colorSpace = THREE.SRGBColorSpace;
    const infoBar = new THREE.Mesh(
      new THREE.PlaneGeometry(1.14, 0.14),
      new THREE.MeshBasicMaterial({ map: this.infoTex, transparent: true })
    );
    infoBar.position.set(0, 0.40, 0.005);

    // 击中瞬间红白闪屏层（附在浮窗上，不晃用户眼睛）
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthTest: false,
    });
    this.flashMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.63), this.flashMat);
    this.flashMesh.position.z = 0.01;

    this.killCamGroup.add(this.screenFrame, this.screenMesh, infoBar, this.flashMesh);
    this.killCamGroup.visible = false;

    // 桌面模式下在主相机前方挂一块居中全息追踪窗（使用同一 RT，与 VR 视觉完全一致）
    this.desktopPreviewMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.killCamTarget.texture })
    );
    this.desktopPreviewMesh.visible = false;
  }

  setResolution(w: number, h: number): void {
    this.killCamTarget.setSize(w, h);
    this.killCamCamera.aspect = w / h;
    this.killCamCamera.updateProjectionMatrix();
  }

  /** 计算给定距离处重力下坠与风偏偏移，供狙击镜显示辅助环 */
  computeBallisticOffset(
    distance: number,
    wind: THREE.Vector3,
    assistMode: AssistMode
  ): { dropY: number; windX: number } {
    if (assistMode === 'arcade') return { dropY: 0, windX: 0 };
    const t = distance / BULLET_SPEED;
    const dropY = 0.5 * GRAVITY_NORMAL * t * t;
    const windX = 0.5 * (wind.x * 1.15) * t * t;
    return { dropY, windX };
  }

  /** 沿抛物线轨迹步进检测首个关键命中（支持打穿玻璃继续命中敌人！） */
  simulateShot(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    ctx: LevelRuntimeContext,
    assistMode: AssistMode,
    maxDist = 260
  ): { path: THREE.Vector3[]; outcome: ShotOutcome; shatteredGlasses: HazardEntity[] } {
    const path: THREE.Vector3[] = [origin.clone()];
    const pos = origin.clone();
    const vel = dir.clone().normalize().multiplyScalar(BULLET_SPEED);
    const stepDt = 0.004; // 每次步进约 0.46m，兼顾高精度与超低耗时
    const prev = origin.clone();
    const shatteredGlasses: HazardEntity[] = [];
    const windAccel = assistMode === 'arcade' ? 0 : ctx.wind.x * 1.15;
    const grav = assistMode === 'arcade' ? 0 : GRAVITY_NORMAL;
    const masked = ctx.soundMaskLevel > 0.55;

    let dist = 0;
    while (dist < maxDist) {
      prev.copy(pos);
      vel.y -= grav * stepDt;
      vel.x += windAccel * stepDt;
      pos.addScaledVector(vel, stepDt);
      const segLen = pos.distanceTo(prev);
      dist += segLen;
      if (Math.floor(dist / 2.2) > Math.floor((dist - segLen) / 2.2)) {
        path.push(pos.clone());
      }

      // 1) 检查机关（如玻璃、绳索、油桶、配电箱、孢子罐、雪堆、蒸汽阀）
      for (const h of ctx.hazards) {
        if (!h.active) continue;
        h.mesh.updateMatrixWorld(true);
        const hit = this.segmentHitsHazard(prev, pos, h);
        if (hit) {
          if (h.kind === 'glass-pane') {
            if (!shatteredGlasses.includes(h)) shatteredGlasses.push(h);
            continue; // 子弹击碎玻璃后继续飞行穿透！
          }
          path.push(hit.clone());
          return {
            path,
            shatteredGlasses,
            outcome: {
              hitType: 'hazard',
              hazard: h,
              distance: dist,
              point: hit,
              normal: dir.clone().negate(),
              label: h.label,
              masked,
            },
          };
        }
      }

      // 2) 检查敌人（优先头与心脏，再躯干与四肢）
      for (const e of ctx.enemies) {
        if (!e.alive) continue;
        const zoneHit = this.segmentHitsEnemy(prev, pos, e);
        if (zoneHit) {
          path.push(zoneHit.point.clone());
          const label =
            zoneHit.zone === 'head'
              ? `爆头击杀 · ${e.name}`
              : zoneHit.zone === 'heart'
                ? `穿心绝杀 · ${e.name}`
                : `命中躯干 · ${e.name}`;
          return {
            path,
            shatteredGlasses,
            outcome: {
              hitType: zoneHit.zone,
              enemy: e,
              distance: dist,
              point: zoneHit.point,
              normal: dir.clone().negate(),
              label,
              masked,
            },
          };
        }
      }

      // 3) 检查静态掩体碰撞盒
      for (const box of ctx.colliders) {
        if (this.segmentHitsBox(prev, pos, box)) {
          path.push(pos.clone());
          return {
            path,
            shatteredGlasses,
            outcome: {
              hitType: 'wall',
              distance: dist,
              point: pos.clone(),
              normal: dir.clone().negate(),
              label: '命中掩体',
              masked,
            },
          };
        }
      }
    }

    path.push(pos.clone());
    return {
      path,
      shatteredGlasses,
      outcome: {
        hitType: 'miss',
        distance: dist,
        point: pos.clone(),
        normal: dir.clone().negate(),
        label: '脱靶',
        masked,
      },
    };
  }

  private segmentHitsHazard(a: THREE.Vector3, b: THREE.Vector3, h: HazardEntity): THREE.Vector3 | null {
    // 若挂了自定义网格中心则按动态位置计算包围盒，支持移动目标/摆动吊索
    const worldPos = this.tmpV;
    h.mesh.getWorldPosition(worldPos);
    if (h.hitRadius && h.hitRadius > 0) {
      this.tmpSphere.set(worldPos, h.hitRadius);
      if (this.segmentHitsSphere(a, b, this.tmpSphere)) {
        return worldPos.clone();
      }
      return null;
    }
    this.tmpBox.copy(h.collider);
    if (this.segmentHitsBox(a, b, this.tmpBox)) {
      return a.clone().lerp(b, 0.5);
    }
    return null;
  }

  private segmentHitsEnemy(
    a: THREE.Vector3,
    b: THREE.Vector3,
    e: EnemyTarget
  ): { zone: HitZone; point: THREE.Vector3 } | null {
    // 头部球体判定（略宽松一点以兼顾 VR 手柄远距离瞄准爽感）
    e.getWorldHeadCenter(this.tmpV);
    this.tmpSphere.set(this.tmpV, 0.30);
    if (this.segmentHitsSphere(a, b, this.tmpSphere)) {
      return { zone: 'head', point: this.tmpV.clone() };
    }
    // 心脏核心判定（位于胸腔中偏左）
    e.getWorldHeartCenter(this.tmpV2);
    this.tmpSphere.set(this.tmpV2, 0.19);
    if (this.segmentHitsSphere(a, b, this.tmpSphere)) {
      return { zone: 'heart', point: this.tmpV2.clone() };
    }
    // 躯干包围盒判定
    e.torsoMesh.getWorldPosition(this.tmpV);
    this.tmpBox.setFromCenterAndSize(this.tmpV, new THREE.Vector3(0.68, 0.88, 0.50));
    if (this.segmentHitsBox(a, b, this.tmpBox)) {
      return { zone: 'body', point: this.tmpV.clone() };
    }
    // 下半身判定
    e.root.getWorldPosition(this.tmpV);
    this.tmpV.y += 0.42;
    this.tmpBox.setFromCenterAndSize(this.tmpV, new THREE.Vector3(0.56, 0.78, 0.46));
    if (this.segmentHitsBox(a, b, this.tmpBox)) {
      return { zone: 'limb', point: this.tmpV.clone() };
    }
    return null;
  }

  private segmentHitsSphere(a: THREE.Vector3, b: THREE.Vector3, sphere: THREE.Sphere): boolean {
    const abX = b.x - a.x;
    const abY = b.y - a.y;
    const abZ = b.z - a.z;
    const lenSq = abX * abX + abY * abY + abZ * abZ;
    let t = 0;
    if (lenSq > 1e-8) {
      t = ((sphere.center.x - a.x) * abX + (sphere.center.y - a.y) * abY + (sphere.center.z - a.z) * abZ) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const cx = a.x + abX * t - sphere.center.x;
    const cy = a.y + abY * t - sphere.center.y;
    const cz = a.z + abZ * t - sphere.center.z;
    return cx * cx + cy * cy + cz * cz <= sphere.radius * sphere.radius;
  }

  private segmentHitsBox(a: THREE.Vector3, b: THREE.Vector3, box: THREE.Box3): boolean {
    let tmin = 0;
    let tmax = 1;
    const axes: Array<'x' | 'y' | 'z'> = ['x', 'y', 'z'];
    for (const ax of axes) {
      const d = b[ax] - a[ax];
      if (Math.abs(d) < 1e-7) {
        if (a[ax] < box.min[ax] || a[ax] > box.max[ax]) return false;
      } else {
        let t1 = (box.min[ax] - a[ax]) / d;
        let t2 = (box.max[ax] - a[ax]) / d;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return false;
      }
    }
    return true;
  }

  /** 启动一段慢动作子弹时间 X-Ray 特写 */
  startKillCam(
    path: THREE.Vector3[],
    outcome: ShotOutcome,
    mode: KillCamMode,
    playerCamera: THREE.Camera,
    isVr: boolean,
    onEnterAudio: () => void
  ): void {
    this.cleanupXray();
    this.drawInfoBar(outcome);

    const shotDir = path.length >= 2
      ? path[path.length - 1].clone().sub(path[0]).normalize()
      : new THREE.Vector3(0, 0, -1);

    let totalDist = 0;
    for (let i = 1; i < path.length; i++) {
      totalDist += path[i].distanceTo(path[i - 1]);
    }
    totalDist = Math.max(4, totalDist);

    this.state = {
      active: true,
      path,
      totalDist,
      travelDist: 0,
      speed: totalDist / 1.45,
      duration: 2.65,
      elapsed: 0,
      hitDone: false,
      hitstopTimer: 0,
      lingerTimer: 0.72,
      outcome,
      mode,
      xrayEnemy: outcome.enemy ?? null,
      focusPoint: outcome.point.clone(),
      shotDir,
      lastRingDist: 0,
      heartbeatTimer: 0.15,
    };

    // 写曳光尾迹几何
    const count = Math.min(60, path.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / Math.max(1, count - 1)) * (path.length - 1));
      this.tracerPositions[i * 3] = path[idx].x;
      this.tracerPositions[i * 3 + 1] = path[idx].y;
      this.tracerPositions[i * 3 + 2] = path[idx].z;
    }
    this.tracerLine.geometry.setDrawRange(0, count);
    this.tracerLine.geometry.attributes.position.needsUpdate = true;
    this.tracerLine.visible = true;

    this.bulletGroup.visible = true;
    this.placeHoloWindow(playerCamera, isVr);
    this.killCamGroup.visible = mode !== 'off';
    onEnterAudio();
  }

  /** 将全息追踪窗摆在玩家视线正前方舒服的位置（完全不转动头显，零眩晕） */
  private placeHoloWindow(camera: THREE.Camera, isVr: boolean): void {
    const pos = new THREE.Vector3();
    camera.getWorldPosition(pos);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const dist = isVr ? 1.55 : 1.45;
    this.killCamGroup.position.copy(pos).addScaledVector(forward, dist);
    // VR 中稍微抬高一点点方便扫视全局曳光与追踪窗
    if (isVr) this.killCamGroup.position.y += 0.06;
    this.killCamGroup.lookAt(pos);
  }

  private drawInfoBar(outcome: ShotOutcome): void {
    const ctx = this.infoCtx;
    ctx.clearRect(0, 0, 768, 96);
    ctx.fillStyle = 'rgba(8, 18, 30, 0.9)';
    ctx.fillRect(0, 0, 768, 96);
    ctx.strokeStyle = outcome.hitType === 'head' || outcome.hitType === 'heart' ? '#ff4757' : '#35d4ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 764, 92);

    const tag =
      outcome.hitType === 'head'
        ? 'X-RAY 爆头'
        : outcome.hitType === 'heart'
          ? 'X-RAY 穿心'
          : outcome.hitType === 'hazard'
            ? '连锁机关'
            : '慢动作击杀';
    ctx.fillStyle = '#ff4757';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(tag, 26, 60);

    ctx.fillStyle = '#eef4fb';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`${outcome.label} · ${Math.round(outcome.distance)}m${outcome.masked ? ' [声浪掩护]' : ''}`, 232, 58);
    this.infoTex.needsUpdate = true;
  }

  private samplePath(path: THREE.Vector3[], targetDist: number, outPos: THREE.Vector3, outDir: THREE.Vector3): void {
    let acc = 0;
    for (let i = 1; i < path.length; i++) {
      const seg = path[i].distanceTo(path[i - 1]);
      if (acc + seg >= targetDist || i === path.length - 1) {
        const localT = seg > 1e-5 ? THREE.MathUtils.clamp((targetDist - acc) / seg, 0, 1) : 1;
        outPos.lerpVectors(path[i - 1], path[i], localT);
        outDir.subVectors(path[i], path[i - 1]).normalize();
        return;
      }
      acc += seg;
    }
    outPos.copy(path[path.length - 1]);
    outDir.set(0, 0, -1);
  }

  /**
   * 推进子弹时间动画；返回 { finished, impactNow, timeScale }
   */
  update(
    realDt: number,
    ctx: LevelRuntimeContext,
    camera: THREE.Camera,
    isVr: boolean
  ): { finished: boolean; impactNow: boolean; timeScale: number } {
    const s = this.state;
    if (!s || !s.active) {
      return { finished: false, impactNow: false, timeScale: 1.0 };
    }

    s.elapsed += realDt;
    s.heartbeatTimer -= realDt;
    if (s.heartbeatTimer <= 0 && !s.hitDone) {
      ctx.playSfx('heartbeat', 0.55);
      s.heartbeatTimer = 0.68;
    }

    // 闪光衰减
    if (this.flashMat.opacity > 0) {
      this.flashMat.opacity = Math.max(0, this.flashMat.opacity - realDt * 3.8);
    }

    // 保持全息追踪窗面向玩家
    if (s.mode === 'holo') {
      this.placeHoloWindow(camera, isVr);
    }

    // 击中顿帧（Hitstop）
    if (s.hitstopTimer > 0) {
      s.hitstopTimer -= realDt;
      return { finished: false, impactNow: false, timeScale: 0.02 };
    }

    let impactNow = false;
    const bulletPos = this.tmpV;
    const bulletDir = this.tmpV2;

    if (!s.hitDone) {
      // 后段越靠近目标越慢，营造极佳电影张力
      const progress = s.travelDist / s.totalDist;
      const pace = progress < 0.72 ? 1.25 : 0.34;
      s.travelDist = Math.min(s.totalDist, s.travelDist + s.speed * pace * realDt);
      this.samplePath(s.path, s.travelDist, bulletPos, bulletDir);

      this.bulletGroup.position.copy(bulletPos);
      this.bulletGroup.lookAt(bulletPos.x + bulletDir.x, bulletPos.y + bulletDir.y, bulletPos.z + bulletDir.z);
      this.bulletGroup.rotateZ(s.elapsed * 22);

      // 沿弹道生成空气破空环
      if (s.travelDist - s.lastRingDist > Math.max(3.5, s.totalDist * 0.14)) {
        s.lastRingDist = s.travelDist;
        ctx.spawnRing(bulletPos, bulletDir, 0xffd166, 0.75);
      }

      // 进入目标前最后 12m 开启 X-Ray 透视骨骼与红心！
      const remain = s.totalDist - s.travelDist;
      if (s.xrayEnemy && remain < Math.max(8, s.totalDist * 0.25)) {
        this.enableXrayFor(s.xrayEnemy);
      }

      // 追踪机位：前期侧后方贴弹头飞驰 -> 临近目标平滑切换到目标 3/4 正面观赏穿透！
      const side = new THREE.Vector3(-bulletDir.z, 0, bulletDir.x).normalize();
      if (progress < 0.68) {
        const camPos = bulletPos
          .clone()
          .addScaledVector(bulletDir, -1.55)
          .addScaledVector(side, 0.62)
          .add(new THREE.Vector3(0, 0.28, 0));
        this.killCamCamera.position.lerp(camPos, Math.min(1, realDt * 9));
        this.killCamCamera.lookAt(bulletPos);
      } else {
        const focus = s.xrayEnemy ? s.xrayEnemy.getWorldHeartCenter(new THREE.Vector3()) : s.focusPoint;
        if (s.outcome.hitType === 'head' && s.xrayEnemy) {
          s.xrayEnemy.getWorldHeadCenter(focus);
        }
        const camPos = focus
          .clone()
          .addScaledVector(side, 1.55)
          .addScaledVector(bulletDir, 0.95)
          .add(new THREE.Vector3(0, 0.32, 0));
        this.killCamCamera.position.lerp(camPos, Math.min(1, realDt * 6.5));
        this.killCamCamera.lookAt(focus);
      }

      // 到达终点 -> 触发真实伤害与爆碎
      if (s.travelDist >= s.totalDist - 0.01) {
        s.hitDone = true;
        s.hitstopTimer = 0.16;
        impactNow = true;
        this.flashMat.color.setHex(
          s.outcome.hitType === 'head' || s.outcome.hitType === 'heart' ? 0xff4757 : 0xffd166
        );
        this.flashMat.opacity = 0.52;
        this.bulletGroup.visible = false;
      }
      return { finished: false, impactNow, timeScale: 0.06 };
    } else {
      // 命中后的余波慢动作观察
      s.lingerTimer -= realDt;
      const side = new THREE.Vector3(-s.shotDir.z, 0, s.shotDir.x).normalize();
      const camPos = s.focusPoint
        .clone()
        .addScaledVector(side, 2.3)
        .addScaledVector(s.shotDir, 1.1)
        .add(new THREE.Vector3(0, 0.55, 0));
      this.killCamCamera.position.lerp(camPos, Math.min(1, realDt * 3.5));
      this.killCamCamera.lookAt(s.focusPoint);

      if (s.lingerTimer <= 0) {
        this.skip();
        return { finished: true, impactNow: false, timeScale: 1.0 };
      }
      return { finished: false, impactNow: false, timeScale: 0.18 };
    }
  }

  private enableXrayFor(e: EnemyTarget): void {
    e.setXrayVisible(true);
    for (const m of e.skinMeshes) {
      if (!this.savedSkinColors.has(m)) {
        const mat = m.material as THREE.MeshLambertMaterial;
        this.savedSkinColors.set(m, mat.color.getHex());
      }
    }
    e.setSkinOpacity(0.28);
  }

  private cleanupXray(): void {
    for (const [m, hex] of this.savedSkinColors.entries()) {
      const mat = m.material as THREE.MeshLambertMaterial;
      mat.color.setHex(hex);
      mat.transparent = false;
      mat.opacity = 1;
      mat.depthWrite = true;
    }
    this.savedSkinColors.clear();
    if (this.state?.xrayEnemy) {
      this.state.xrayEnemy.setXrayVisible(false);
    }
  }

  skip(): void {
    this.cleanupXray();
    this.bulletGroup.visible = false;
    this.killCamGroup.visible = false;
    this.tracerLine.visible = false;
    this.flashMat.opacity = 0;
    this.state = null;
  }

  dispose(): void {
    this.killCamTarget.dispose();
    this.infoTex.dispose();
  }
}
