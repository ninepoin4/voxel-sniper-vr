import * as THREE from 'three';
import { VoxelBatch, VoxelDetailBuilder, createGradientSky, jitterHex } from '../../engine/voxel';
import type { BuiltLevel, EnemyTarget, HazardEntity, LevelMeta, LevelRuntimeContext } from '../../engine/types';
import { createVoxelEnemy } from '../character';

export const FROSTLINE_META: LevelMeta = {
  id: 'frostline-cableway',
  index: 2,
  name: '雪谷缆车线',
  subtitle: '强侧风弹道 · 移动载具 · 雪崩掩埋',
  gimmick: '注意风向旗和青色风偏圈！打断配重栓让红缆车急停，或射爆冰崖触发雪崩。',
  skyColor: 0x1a5b9c,
  horizonColor: 0xdff2ff,
  fogColor: 0xc5e1f7,
  fogNear: 75,
  fogFar: 250,
  playerSpawn: new THREE.Vector3(0, 6.0, 0),
  playerYaw: 0,
  baseWind: new THREE.Vector3(4.6, 0, 0),
  accentColor: 0x35d4ff,
};

export function buildFrostlineCableway(maxAnisotropy: number): BuiltLevel {
  const group = new THREE.Group();
  const vb = new VoxelBatch();
  const db = new VoxelDetailBuilder(vb);
  const hazards: HazardEntity[] = [];
  const enemies: EnemyTarget[] = [];

  group.add(createGradientSky(FROSTLINE_META.skyColor, FROSTLINE_META.horizonColor, new THREE.Vector3(-0.6, 0.52, -0.5), 0xffffff));
  group.add(new THREE.HemisphereLight(0xf2faff, 0x5d82a8, 1.32));
  const sun = new THREE.DirectionalLight(0xfffaf0, 1.38);
  sun.position.set(-40, 48, 38);
  group.add(sun);

  db.addCloud(-45, 48, -110, 2.5, 0xffffff);
  db.addCloud(36, 44, -120, 2.2, 0xf2faff);
  db.addCloud(4, 56, -135, 2.8, 0xe8f5ff);

  // 玩家山脊观测台（木质防风栏杆 + 物资箱 + 暖灯 + 风向标）
  vb.addStanding(0, 0, 0.6, 11.2, 6.0, 6, 0x5e7184, { collide: true });
  vb.addStanding(0, 6.0, 0.6, 11.2, 0.25, 6, 0xeef7ff);
  db.addBalustrade(-5.2, -2.2, 5.2, -2.2, 6.2, 0.78, 0x6b4b38, 0.9);
  db.addStreetLamp(-4.7, 6.2, -2.1, 2.4, 0xffd166);
  db.addCrateCluster(-3.8, 6.2, -0.9, 0x9c6644, 0x6f4e37);
  vb.addStanding(4.2, 6.2, -2.1, 0.16, 2.4, 0.16, 0x2f3640, { kind: 'metal' });
  const playerFlag = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.44, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xff4757 })
  );
  playerFlag.position.set(4.8, 8.2, -2.1);
  group.add(playerFlag);

  // 深谷与阶梯状双侧雪山地形
  vb.addStanding(0, -18, -72, 260, 4, 210, 0xa8cae6);
  // 左侧山头 + 阿尔卑斯木屋缆车站！
  vb.addStanding(-26, -14, -58, 24, 22, 22, 0x5b7085, { collide: true });
  vb.addStanding(-26, 8, -58, 24, 1.2, 22, 0xf0f8ff);
  db.addBuilding(-31, 9.2, -61, 11, 8.5, 9.5, 0x7a5138, 0xf0f8ff, { floors: 2, litChance: 0.75, chimney: true, winColor: 0xffd166, trimHex: 0x4d3324 });

  // 右侧崖壁与哨塔 + 高耸蓝冰冰挂崖壁
  vb.addStanding(24, -14, -62, 28, 20, 24, 0x566a80, { collide: true });
  vb.addStanding(24, 6, -62, 28, 1.2, 24, 0xf4faff);
  vb.addStanding(24, 7.2, -68, 25, 19, 12, 0x62778d, { collide: true });
  vb.addStanding(24, 26.2, -68, 25, 2.0, 12, 0xf8fcff);
  // 晶莹蓝冰断层棱柱
  for (let i = 0; i < 6; i++) {
    vb.addBox(14 + i * 3.8, 22.8 - (i % 2) * 1.4, -61.8, 1.4, 3.8 + (i % 3) * 1.2, 1.2, jitterHex(0x6bd4ff, 0.08, i), { kind: 'metal' });
  }

  // 远景宏伟阶梯雪峰群
  const peaks: Array<[number, number, number, number]> = [
    [-72, -116, 48, 62],
    [-16, -134, 58, 82],
    [48, -124, 52, 72],
    [98, -112, 42, 56],
  ];
  for (const [px, pz, pw, ph] of peaks) {
    vb.addStanding(px, -14, pz, pw, ph * 0.56, pw * 0.72, 0x617d9c);
    vb.addStanding(px, -14 + ph * 0.56, pz, pw * 0.66, ph * 0.34, pw * 0.52, 0xdeedf9);
    vb.addStanding(px, -14 + ph * 0.9, pz, pw * 0.3, ph * 0.22, pw * 0.26, 0xffffff);
  }

  // 5 层雪松森林群落
  const pines: Array<[number, number, number, number]> = [
    [-31, 9.2, -50, 8.8],
    [-18, 9.2, -63, 10.2],
    [-23, 9.2, -51, 7.6],
    [13.5, 7.2, -57, 7.6],
    [32, 7.2, -55, 9.4],
    [29, 7.2, -51, 7.2],
  ];
  for (const [px, py, pz, ph] of pines) {
    db.addPineTree(px, py, pz, ph, 0x1e5c4a, 0x3b8c74);
  }

  // ========= 钢铁桁架索塔 + 中央木桥护栏 =========
  for (const tx of [-22, 19]) {
    const baseY = tx < 0 ? 9.2 : 7.2;
    const h = tx < 0 ? 16 : 18;
    vb.addStanding(tx - 1.1, baseY, -56, 0.55, h, 0.55, 0x384654, { kind: 'metal', collide: true });
    vb.addStanding(tx + 1.1, baseY, -56, 0.55, h, 0.55, 0x384654, { kind: 'metal', collide: true });
    for (let s = 1; s < 5; s++) {
      vb.addBox(tx, baseY + s * (h / 5), -56, 2.7, 0.32, 0.32, 0x4f6070, { kind: 'metal' });
    }
    vb.addBox(tx, baseY + h - 1.4, -56, 4.6, 0.7, 1.4, 0xd4a34c, { kind: 'metal' });
  }
  vb.addBox(-1.5, 22.8, -56, 44, 0.34, 0.34, 0x202833, { kind: 'metal' });

  // 下方联络木桥与竖柱护栏 + 右侧哨所露台
  vb.addStanding(-2, 5.2, -56, 26, 0.7, 4.0, 0x7c5a44, { collide: true });
  db.addBalustrade(-14.6, -54.2, 10.6, -54.2, 5.9, 0.72, 0x5c3f2e, 1.1);
  vb.addStanding(21, 7.2, -60, 8, 1.0, 7.5, 0x7c5a44, { collide: true });
  db.addBalustrade(17.3, -56.6, 24.7, -56.6, 8.2, 0.7, 0x5c3f2e, 1.0);
  db.addStreetLamp(17.6, 8.2, -56.8, 3.2, 0xffd166);
  db.addStreetLamp(24.4, 8.2, -56.8, 3.2, 0xffd166);

  const towerFlag = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 0.98, 0.1),
    new THREE.MeshBasicMaterial({ color: 0xff6b35 })
  );
  towerFlag.position.set(-20.4, 24.6, -56);
  group.add(towerFlag);

  // ========= 动态载具：精致鲜红高山缆车厢 =========
  const gondola = new THREE.Group();
  gondola.position.set(-8, 18.2, -56);
  const redMat = new THREE.MeshPhongMaterial({ color: 0xd62828, shininess: 82 });
  const creamMat = new THREE.MeshLambertMaterial({ color: 0xf4f1de });
  const darkMat = new THREE.MeshPhongMaterial({ color: 0x222a33, shininess: 65 });
  const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 0.4), darkMat);
  hanger.position.y = 2.4;
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 0.8), darkMat);
  trolley.position.y = 4.6;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.44, 3.0), darkMat);
  floor.position.y = -1.2;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.64, 0.24, 3.04), creamMat);
  stripe.position.y = -0.25;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 3.2), redMat);
  roof.position.y = 1.65;
  const cabinLight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.4), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  cabinLight.position.set(0, 1.98, 1.2);
  const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.96, 2.9), redMat);
  lowerWall.position.y = -0.58;
  for (const cx of [-2.1, 2.1]) {
    for (const cz of [-1.3, 1.3]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.7, 0.28), redMat);
      p.position.set(cx, 0.35, cz);
      gondola.add(p);
    }
  }
  const cabinGlass = new THREE.Mesh(
    new THREE.BoxGeometry(3.9, 1.65, 0.16),
    new THREE.MeshPhongMaterial({ color: 0xb8ecff, transparent: true, opacity: 0.34, depthWrite: false })
  );
  cabinGlass.position.set(0, 0.65, 1.36);
  gondola.add(hanger, trolley, floor, stripe, roof, cabinLight, lowerWall, cabinGlass);
  group.add(gondola);

  // ========= 机关 A：配重急停栓 =========
  const cwMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.78, 0),
    new THREE.MeshBasicMaterial({ color: 0xffb703 })
  );
  cwMesh.position.set(-22, 16.5, -54.2);
  group.add(cwMesh);

  let cablePauseTimer = 0;
  const cwHazard: HazardEntity = {
    id: 'cable-counterweight',
    kind: 'counterweight',
    label: '缆车配重急停栓',
    mesh: cwMesh,
    collider: new THREE.Box3(),
    hitRadius: 1.0,
    active: true,
    trigger: (_pt, ctx) => {
      cwHazard.active = false;
      cwMesh.visible = false;
      cablePauseTimer = 8.5;
      ctx.playSfx('snap', 1.1);
      ctx.spawnBurst(cwMesh.position, 0xffb703, 22, 9, 0.18);
      ctx.onBanner('配重断裂', '绯红缆车已急停！抓紧瞄准车窗');
      return { triggered: true, label: '缆车紧急刹车', forceKillCam: true, killCamFocus: cwMesh.position.clone() };
    },
  };
  hazards.push(cwHazard);

  // ========= 机关 B：蓝冰雪崩触发体 =========
  const snowBank = new THREE.Group();
  snowBank.position.set(21.5, 16.8, -62.5);
  const bankCore = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.4, 3.8), new THREE.MeshLambertMaterial({ color: 0xeef9ff }));
  const bankCrack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 4.0), new THREE.MeshBasicMaterial({ color: 0x35d4ff }));
  snowBank.add(bankCore, bankCrack);
  group.add(snowBank);

  let avalancheFalling = false;
  let avalancheTimer = 0;
  const avalancheHazard: HazardEntity = {
    id: 'snow-avalanche',
    kind: 'snow-bank',
    label: '冰崖雪崩触发点',
    mesh: snowBank,
    collider: new THREE.Box3(),
    hitRadius: 2.35,
    active: true,
    trigger: (_pt, ctx) => {
      avalancheHazard.active = false;
      avalancheFalling = true;
      avalancheTimer = 1.6;
      ctx.playSfx('explosion', 1.1);
      ctx.playSfx('steam', 1.2);
      ctx.spawnBurst(snowBank.position, 0xeef9ff, 44, 11, 0.42);
      ctx.spawnSmoke(snowBank.position, 0xeaf6ff, 22, 2.8, 2.6);
      ctx.onBanner('雪崩触发', '巨型雪块正向右侧哨所倾泻！');
      return { triggered: true, label: '体素雪崩掩埋', forceKillCam: true, killCamFocus: new THREE.Vector3(21, 10, -60) };
    },
  };
  hazards.push(avalancheHazard);

  // ========= 3 名主目标 =========
  const envoy = createVoxelEnemy({
    id: 'frost-envoy',
    name: '雪线特使',
    role: 'target',
    required: true,
    coatColor: 0x1b263b,
    pantsColor: 0x0d1b2a,
    hatColor: 0xffb703,
    hatKind: 'officer',
    accentColor: 0xff4757,
    waypoints: [new THREE.Vector3(0, 0, 0)],
    attachedTo: gondola,
    localOffset: new THREE.Vector3(0, -1.0, 0.05),
    facingYaw: 0,
  });
  const commander = createVoxelEnemy({
    id: 'frost-cmd',
    name: '山隘指挥官',
    role: 'target',
    required: true,
    coatColor: 0xe63946,
    pantsColor: 0x1d3557,
    hatColor: 0x1d3557,
    hatKind: 'helmet',
    accentColor: 0xffffff,
    waypoints: [new THREE.Vector3(19.6, 8.2, -59.5), new THREE.Vector3(22.6, 8.2, -59.8)],
    speed: 1.2,
  });
  const lookout = createVoxelEnemy({
    id: 'frost-lookout',
    name: '雪桥观察员',
    role: 'target',
    required: true,
    coatColor: 0x2b2d42,
    pantsColor: 0x1c1e2e,
    hatColor: 0x8d99ae,
    hatKind: 'hood',
    accentColor: 0x35d4ff,
    waypoints: [new THREE.Vector3(-9.5, 5.9, -56), new THREE.Vector3(4.5, 5.9, -56)],
    speed: 2.1,
  });
  enemies.push(envoy, commander, lookout);
  group.add(commander.root, lookout.root);

  // 动态风雪
  const snowCount = 240;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 74;
    snowPos[i * 3 + 1] = Math.random() * 28;
    snowPos[i * 3 + 2] = -Math.random() * 82 - 4;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  group.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, transparent: true, opacity: 0.88 })));

  group.add(vb.build(maxAnisotropy));

  let gondolaT = 0;
  let avalancheKilled = false;
  let smokeTick = 0;

  return {
    meta: FROSTLINE_META,
    group,
    enemies,
    hazards,
    colliders: vb.colliders,
    update(dt: number, elapsed: number, ctx: LevelRuntimeContext) {
      ctx.wind.x = 4.6 + Math.sin(elapsed * 0.55) * 1.6;
      const windMag = Math.abs(ctx.wind.x) / 6;
      playerFlag.rotation.y = Math.sin(elapsed * 9) * 0.14 * windMag;
      towerFlag.rotation.y = Math.sin(elapsed * 8 + 1) * 0.18 * windMag;

      smokeTick += dt;
      if (smokeTick > 0.7) {
        smokeTick = 0;
        ctx.spawnSmoke(new THREE.Vector3(-27.9, 22.8, -62.9), 0xf2f7fc, 1, 1.3, 2.8);
      }

      const posAttr = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let sx = posAttr.getX(i) + ctx.wind.x * dt * 2.1;
        let sy = posAttr.getY(i) - dt * 3.8;
        if (sx > 37) sx = -37;
        if (sy < -4) sy = 28;
        posAttr.setXY(i, sx, sy);
      }
      posAttr.needsUpdate = true;

      if (cablePauseTimer > 0) {
        cablePauseTimer = Math.max(0, cablePauseTimer - dt);
        gondola.rotation.z = Math.sin(elapsed * 10) * 0.06 * (cablePauseTimer / 8.5);
      } else {
        gondolaT += dt * 0.34;
        gondola.position.x = Math.sin(gondolaT) * 14.5;
        gondola.rotation.z = Math.cos(gondolaT) * 0.03;
      }

      if (avalancheFalling && avalancheTimer > 0) {
        avalancheTimer -= dt;
        snowBank.position.y -= dt * 6.5;
        snowBank.position.z += dt * 2.2;
        if (!avalancheKilled && avalancheTimer < 0.7) {
          avalancheKilled = true;
          const p = new THREE.Vector3(21, 8.2, -59.5);
          ctx.spawnBurst(p, 0xffffff, 48, 12, 0.38);
          ctx.spawnSmoke(p, 0xd8eeff, 20, 3.0, 3.0);
          for (const e of ctx.enemies) {
            if (e.alive && e.root.position.distanceTo(p) < 7.5) {
              ctx.onAccidentKill(e, '冰崖雪崩掩埋意外', p);
            }
          }
        }
        if (avalancheTimer <= 0) snowBank.visible = false;
      }
    },
    getStatusText() {
      return cablePauseTimer > 0 ? `缆车急停倒计时 ${cablePauseTimer.toFixed(1)}s` : '强侧风！参考青色风偏圈 · 可射爆冰崖雪崩';
    },
    dispose() {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
