import * as THREE from 'three';
import type { GameSettings, LevelMeta } from './types';

export interface XrPanelButton {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  accent?: string;
  active?: boolean;
}

/**
 * VR 3D 空间菜单 & 抬头状态条（高分辨率 CanvasTexture，PICO 4 里文字锐利清晰）
 * 支持右手射线（raycaster）直接悬停与扣扳机点击。
 */
export class XrSpatialHud {
  public readonly menuGroup = new THREE.Group();
  public readonly wristBar: THREE.Mesh;
  public readonly menuMesh: THREE.Mesh;
  public readonly rayTargets: THREE.Object3D[];

  private menuCanvas: HTMLCanvasElement;
  private menuCtx: CanvasRenderingContext2D;
  private menuTex: THREE.CanvasTexture;
  private buttons: XrPanelButton[] = [];
  private hoveredId: string | null = null;

  private wristCanvas: HTMLCanvasElement;
  private wristCtx: CanvasRenderingContext2D;
  private wristTex: THREE.CanvasTexture;
  private lastWristKey = '';

  private onAction: (actionId: string) => void;

  constructor(onAction: (actionId: string) => void) {
    this.onAction = onAction;

    // 菜单面板 1024 x 640
    this.menuCanvas = document.createElement('canvas');
    this.menuCanvas.width = 1024;
    this.menuCanvas.height = 640;
    this.menuCtx = this.menuCanvas.getContext('2d')!;
    this.menuTex = new THREE.CanvasTexture(this.menuCanvas);
    this.menuTex.colorSpace = THREE.SRGBColorSpace;
    this.menuTex.anisotropy = 4;

    const menuGeo = new THREE.PlaneGeometry(1.75, 1.09);
    const menuMat = new THREE.MeshBasicMaterial({
      map: this.menuTex,
      transparent: true,
    });
    this.menuMesh = new THREE.Mesh(menuGeo, menuMat);
    this.menuGroup.add(this.menuMesh);
    this.menuGroup.visible = false;

    // 顶部/腕部简易状态栏（VR 游玩时实时显示目标数、风速、声浪掩护、关卡提示）
    this.wristCanvas = document.createElement('canvas');
    this.wristCanvas.width = 512;
    this.wristCanvas.height = 160;
    this.wristCtx = this.wristCanvas.getContext('2d')!;
    this.wristTex = new THREE.CanvasTexture(this.wristCanvas);
    this.wristTex.colorSpace = THREE.SRGBColorSpace;
    this.wristBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.145),
      new THREE.MeshBasicMaterial({ map: this.wristTex, transparent: true })
    );
    this.wristBar.visible = false;

    this.rayTargets = [this.menuMesh];
  }

  placeInFrontOf(camera: THREE.Camera, dist = 2.0, heightOffset = 0.05): void {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const pos = new THREE.Vector3();
    camera.getWorldPosition(pos);
    this.menuGroup.position.copy(pos).addScaledVector(dir, dist);
    this.menuGroup.position.y = pos.y + heightOffset;
    this.menuGroup.lookAt(pos.x, this.menuGroup.position.y, pos.z);
  }

  renderMenu(
    levels: LevelMeta[],
    currentLevelIdx: number,
    settings: GameSettings,
    statusLine?: string
  ): void {
    const ctx = this.menuCtx;
    const W = 1024;
    const H = 640;

    ctx.fillStyle = 'rgba(10, 17, 28, 0.94)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#35d4ff';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    ctx.fillStyle = '#ff9f2e';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('VOXEL SNIPER ELITE · WEBXR 空间控制台', 40, 52);

    ctx.fillStyle = '#eef4fb';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('选择关卡与设置', 40, 102);

    if (statusLine) {
      ctx.fillStyle = '#8ff7b2';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(statusLine, 560, 96);
    }

    this.buttons = [];
    // 5 个关卡按钮
    levels.forEach((lv, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 40 + col * 320;
      const y = 132 + row * 124;
      const w = 304;
      const h = 108;
      this.buttons.push({
        id: `level:${i}`,
        label: `${i + 1}. ${lv.name}`,
        x,
        y,
        w,
        h,
        active: i === currentLevelIdx,
        accent: '#ff9f2e',
      });
      this.drawButton(this.buttons[this.buttons.length - 1], lv.subtitle);
    });

    // 右下角继续按钮
    this.buttons.push({
      id: 'resume',
      label: '▶ 继续游戏',
      x: 680,
      y: 256,
      w: 304,
      h: 108,
      accent: '#2ecc71',
    });
    this.drawButton(this.buttons[this.buttons.length - 1], '关闭此面板并瞄准');

    // 设置切换行
    const qLabel =
      settings.quality === 'balanced' ? '均衡 1.00×' : settings.quality === 'sharp' ? '锐利 1.18×' : '极致 1.32×';
    const kcLabel =
      settings.killCamMode === 'holo' ? '全息窗(防晕)' : settings.killCamMode === 'cinema' ? '固定影院' : '仅慢动作';
    const asLabel =
      settings.assistMode === 'normal' ? '风偏提示' : settings.assistMode === 'sim' ? '硬核手动' : '激光直瞄';

    const rowY = 408;
    const items: Array<[string, string, string]> = [
      ['cycle:quality', `清晰度: ${qLabel}`, '点击切换档位'],
      ['cycle:killcam', `击杀镜头: ${kcLabel}`, '点击切换防晕模式'],
      ['cycle:assist', `弹道辅助: ${asLabel}`, '点击切换物理辅助'],
    ];
    items.forEach(([id, label, sub], i) => {
      const btn: XrPanelButton = {
        id,
        label,
        x: 40 + i * 320,
        y: rowY,
        w: 304,
        h: 88,
        accent: '#35d4ff',
      };
      this.buttons.push(btn);
      this.drawButton(btn, sub);
    });

    // 底部操作按钮
    const restartBtn: XrPanelButton = {
      id: 'restart',
      label: '↺ 重开当前关卡',
      x: 40,
      y: 520,
      w: 304,
      h: 82,
      accent: '#ffcb47',
    };
    const exitBtn: XrPanelButton = {
      id: 'exitvr',
      label: '✕ 退出 VR 会话',
      x: 680,
      y: 520,
      w: 304,
      h: 82,
      accent: '#ff4757',
    };
    this.buttons.push(restartBtn, exitBtn);
    this.drawButton(restartBtn, '重置所有目标与机关');
    this.drawButton(exitBtn, '返回桌面浏览器');

    // 中部手柄提示
    ctx.fillStyle = '#9db4cb';
    ctx.font = '18px sans-serif';
    ctx.fillText('右扳机开火/点选', 392, 554);
    ctx.fillText('摇杆上下变倍 · 左右快转', 392, 584);

    this.menuTex.needsUpdate = true;
  }

  private drawButton(btn: XrPanelButton, sub?: string): void {
    const ctx = this.menuCtx;
    const isHover = this.hoveredId === btn.id;
    ctx.fillStyle = btn.active
      ? 'rgba(255, 159, 46, 0.25)'
      : isHover
        ? 'rgba(53, 212, 255, 0.22)'
        : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);

    ctx.strokeStyle = isHover ? '#ffffff' : btn.active ? btn.accent ?? '#ff9f2e' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = isHover || btn.active ? 4 : 2;
    ctx.strokeRect(btn.x, btn.y, btn.w, btn.h);

    ctx.fillStyle = '#f2f7fc';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(btn.label, btn.x + 18, btn.y + 44);
    if (sub) {
      ctx.fillStyle = '#b4c9de';
      ctx.font = '18px sans-serif';
      ctx.fillText(sub, btn.x + 18, btn.y + 76);
    }
  }

  /** 根据射线 UV 更新悬停并可选触发点击 */
  interactUv(uv: THREE.Vector2 | null, click: boolean, levels: LevelMeta[], currentIdx: number, settings: GameSettings): boolean {
    let hitBtn: XrPanelButton | null = null;
    if (uv) {
      const px = uv.x * this.menuCanvas.width;
      const py = (1 - uv.y) * this.menuCanvas.height;
      for (const b of this.buttons) {
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          hitBtn = b;
          break;
        }
      }
    }
    const nextHover = hitBtn?.id ?? null;
    if (nextHover !== this.hoveredId) {
      this.hoveredId = nextHover;
      this.renderMenu(levels, currentIdx, settings);
    }
    if (click && hitBtn) {
      this.onAction(hitBtn.id);
      return true;
    }
    return false;
  }

  updateWristBar(levelName: string, aliveTargets: number, totalTargets: number, windX: number, maskLevel: number, status: string): void {
    const key = `${levelName}|${aliveTargets}/${totalTargets}|${windX.toFixed(1)}|${Math.round(maskLevel * 10)}|${status}`;
    if (key === this.lastWristKey) return;
    this.lastWristKey = key;

    const ctx = this.wristCtx;
    ctx.clearRect(0, 0, 512, 160);
    ctx.fillStyle = 'rgba(8, 16, 26, 0.86)';
    ctx.fillRect(4, 4, 504, 152);
    ctx.strokeStyle = maskLevel > 0.55 ? '#ffd166' : '#35d4ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 152);

    ctx.fillStyle = '#ff9f2e';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(levelName, 20, 42);

    ctx.fillStyle = '#eef4fb';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`目标 ${totalTargets - aliveTargets}/${totalTargets}`, 332, 42);

    ctx.fillStyle = '#35d4ff';
    ctx.font = 'bold 22px monospace';
    const wDir = windX > 0.15 ? '→' : windX < -0.15 ? '←' : '·';
    ctx.fillText(`风 ${wDir}${Math.abs(windX).toFixed(1)}m/s`, 20, 82);

    // 声浪掩护条
    ctx.fillStyle = '#b4c9de';
    ctx.font = '20px sans-serif';
    ctx.fillText(maskLevel > 0.55 ? '掩护中' : '声浪', 235, 82);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(310, 64, 180, 18);
    ctx.fillStyle = maskLevel > 0.55 ? '#ffd166' : '#2ecc71';
    ctx.fillRect(310, 64, 180 * Math.min(1, maskLevel), 18);

    ctx.fillStyle = '#d4e6f7';
    ctx.font = '20px sans-serif';
    ctx.fillText(status.slice(0, 26), 20, 128);

    this.wristTex.needsUpdate = true;
  }

  dispose(): void {
    this.menuTex.dispose();
    this.wristTex.dispose();
  }
}
