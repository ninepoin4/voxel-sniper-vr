import './style.css';
import { GameManager } from './game/gameManager';
import { LEVELS } from './game/levels';
import type { AssistMode, KillCamMode, QualityPreset } from './engine/types';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const overlayMenu = document.getElementById('overlay-menu') as HTMLDivElement;
const completeOverlay = document.getElementById('level-complete') as HTMLDivElement;
const levelGrid = document.getElementById('level-grid') as HTMLDivElement;
const vrStatusEl = document.getElementById('vr-status') as HTMLDivElement;

const btnEnterVr = document.getElementById('btn-enter-vr') as HTMLButtonElement;
const btnPlayDesktop = document.getElementById('btn-play-desktop') as HTMLButtonElement;
const btnNextLevel = document.getElementById('btn-next-level') as HTMLButtonElement;
const btnReplayLevel = document.getElementById('btn-replay-level') as HTMLButtonElement;
const btnBackMenu = document.getElementById('btn-back-menu') as HTMLButtonElement;

const selQuality = document.getElementById('sel-quality') as HTMLSelectElement;
const selKillcam = document.getElementById('sel-killcam') as HTMLSelectElement;
const selAssist = document.getElementById('sel-assist') as HTMLSelectElement;

// HUD DOM
const hudLevelName = document.getElementById('hud-level-name') as HTMLSpanElement;
const hudObjective = document.getElementById('hud-objective') as HTMLDivElement;
const hudIntel = document.getElementById('hud-intel') as HTMLDivElement;
const hudFps = document.getElementById('hud-fps') as HTMLSpanElement;
const hudDraws = document.getElementById('hud-draws') as HTMLSpanElement;
const hudQuality = document.getElementById('hud-quality') as HTMLSpanElement;
const maskFill = document.getElementById('mask-fill') as HTMLDivElement;
const hudAlert = document.getElementById('hud-alert') as HTMLDivElement;
const hudAmmo = document.getElementById('hud-ammo') as HTMLDivElement;
const hipCrosshair = document.getElementById('hip-crosshair') as HTMLDivElement;
const desktopScope = document.getElementById('desktop-scope') as HTMLDivElement;
const scopeMag = document.getElementById('scope-mag') as HTMLDivElement;
const scopeRange = document.getElementById('scope-range') as HTMLDivElement;
const scopeWindText = document.getElementById('scope-wind-text') as HTMLDivElement;
const scopeWindMarker = document.getElementById('scope-wind-marker') as HTMLDivElement;
const scopeBreathFill = document.getElementById('scope-breath-fill') as HTMLDivElement;
const killcamBanner = document.getElementById('killcam-banner') as HTMLDivElement;
const kcTag = document.getElementById('kc-tag') as HTMLSpanElement;
const kcDetail = document.getElementById('kc-detail') as HTMLSpanElement;

function renderLevelCards(activeIdx: number): void {
  levelGrid.innerHTML = '';
  LEVELS.forEach(({ meta }, idx) => {
    const card = document.createElement('button');
    card.className = `level-card${idx === activeIdx ? ' active' : ''}`;
    card.innerHTML = `
      <div class="lv-num">STAGE 0${idx + 1}</div>
      <div class="lv-name">${meta.name}</div>
      <div class="lv-gimmick">${meta.subtitle}</div>
    `;
    card.addEventListener('click', () => {
      game.loadLevel(idx);
      renderLevelCards(idx);
    });
    levelGrid.appendChild(card);
  });
}

const game = new GameManager(canvas, {
  onHudUpdate: (d) => {
    hudLevelName.textContent = d.levelName;
    hudObjective.textContent = `剩余目标 ${d.aliveTargets} / ${d.totalTargets}`;
    const wArrow = d.windX > 0.15 ? '→' : d.windX < -0.15 ? '←' : '·';
    hudIntel.textContent = `风速 ${wArrow} ${Math.abs(d.windX).toFixed(1)} m/s · ${d.statusText}`;
    hudFps.textContent = `${d.fps} FPS`;
    hudDraws.textContent = `${d.drawCalls} DC`;
    hudQuality.textContent = d.qualityLabel;
    maskFill.style.width = `${Math.round(Math.min(1, d.maskLevel) * 100)}%`;
    hudAmmo.textContent = `弹匣 ${d.ammo} / ${d.maxAmmo}`;

    if (d.alertText) {
      hudAlert.hidden = false;
      hudAlert.textContent = d.alertText;
    } else {
      hudAlert.hidden = true;
    }

    if (d.banner) {
      killcamBanner.hidden = false;
      kcTag.textContent = d.banner.tag;
      kcDetail.textContent = d.banner.detail;
    } else {
      killcamBanner.hidden = true;
    }

    desktopScope.hidden = !d.scoped;
    hipCrosshair.style.display = d.scoped || !overlayMenu.hidden || !completeOverlay.hidden ? 'none' : 'block';
    if (d.scoped) {
      scopeMag.textContent = `${d.mag}.0×`;
      scopeRange.textContent = `${Math.round(d.rangeM)} m`;
      scopeWindText.textContent = `WIND ${wArrow} ${Math.abs(d.windX).toFixed(1)} m/s`;
      scopeWindMarker.style.display = game.settings.assistMode === 'sim' ? 'none' : 'block';
      scopeWindMarker.style.left = `${(0.5 + d.windMarkerX) * 100}%`;
      scopeWindMarker.style.top = `${(0.5 - d.windMarkerY) * 100}%`;
      scopeWindMarker.style.transform = 'translate(-50%, -50%)';
      scopeBreathFill.style.width = `${Math.round(d.breath * 100)}%`;
    }
  },
  onLevelComplete: (stats) => {
    completeOverlay.hidden = false;
    (document.getElementById('complete-title') as HTMLElement).textContent = `${stats.levelName} · ${stats.rank} 级`;
    const grid = document.getElementById('complete-stats') as HTMLDivElement;
    const acc = stats.shotsFired > 0 ? Math.round((stats.hits / stats.shotsFired) * 100) : 100;
    grid.innerHTML = `
      <div class="score-cell"><div class="k">总得分</div><div class="v">${stats.score}</div></div>
      <div class="score-cell"><div class="k">命中率</div><div class="v">${acc}%</div></div>
      <div class="score-cell"><div class="k">爆头 / 穿心</div><div class="v">${stats.headshots}</div></div>
      <div class="score-cell"><div class="k">机关意外击杀</div><div class="v">${stats.accidents}</div></div>
      <div class="score-cell"><div class="k">声浪掩护开火</div><div class="v">${stats.maskedShots}</div></div>
      <div class="score-cell"><div class="k">最远命中 / 用时</div><div class="v">${stats.maxDistance}m · ${stats.elapsedSec}s</div></div>
    `;
  },
  onVrStateChange: (_presenting, supported, msg) => {
    vrStatusEl.textContent = msg;
    btnEnterVr.disabled = !supported;
  },
  onSettingsSync: (settings, idx) => {
    selQuality.value = settings.quality;
    selKillcam.value = settings.killCamMode;
    selAssist.value = settings.assistMode;
    renderLevelCards(idx);
  },
  onMenuToggle: (open) => {
    overlayMenu.hidden = !open;
    if (open) completeOverlay.hidden = true;
  },
});

renderLevelCards(0);

btnEnterVr.addEventListener('click', () => {
  void game.enterVr();
});

btnPlayDesktop.addEventListener('click', () => {
  completeOverlay.hidden = true;
  game.startDesktopPlay();
});

btnNextLevel.addEventListener('click', () => {
  completeOverlay.hidden = true;
  game.loadLevel(game.getCurrentLevelIndex() + 1);
  game.startDesktopPlay();
});

btnReplayLevel.addEventListener('click', () => {
  completeOverlay.hidden = true;
  game.loadLevel(game.getCurrentLevelIndex());
  game.startDesktopPlay();
});

btnBackMenu.addEventListener('click', () => {
  completeOverlay.hidden = true;
  game.openMenu();
});

selQuality.addEventListener('change', () => {
  game.updateSettings({ quality: selQuality.value as QualityPreset });
});

selKillcam.addEventListener('change', () => {
  game.updateSettings({ killCamMode: selKillcam.value as KillCamMode });
});

selAssist.addEventListener('change', () => {
  game.updateSettings({ assistMode: selAssist.value as AssistMode });
});
