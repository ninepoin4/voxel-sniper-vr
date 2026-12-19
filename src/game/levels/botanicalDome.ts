import * as THREE from 'three';
import {
  VoxelBatch,
  VoxelDetailBuilder,
  createGodRay,
  createGradientSky,
  jitterHex,
} from '../../engine/voxel';
import type { BuiltLevel, EnemyTarget, HazardEntity, LevelMeta, LevelRuntimeContext } from '../../engine/types';
import { createVoxelEnemy } from '../character';

export const BOTANICAL_META: LevelMeta = {
  id: 'botanical-dome',
  index: 1,
  name: '玻璃温室的毒花',
  subtitle: '碎窗穿透 · 孢子毒云 · 吊灯坠落',
  gimmick: '子弹可击碎玻璃后继续穿透目标！打爆紫色孢子罐放毒云双杀，或切断天窗吊灯。',
  skyColor: 0x2c82a3,
  horizonColor: 0xcfece2,
  fogColor: 0xaad4cb,
  fogNear: 68,
  fogFar: 210,
  playerSpawn: new THREE.Vector3(0, 5.2, 0),
  playerYaw: 0,
  baseWind: new THREE.Vector3(-0.6, 0, 0),
  accentColor: 0x38d9a9,
};

export function buildBotanicalDome(maxAnisotropy: number): BuiltLevel {
  const group = new THREE.Group();
  const vb = new VoxelBatch();
  const db = new VoxelDetailBuilder(vb);
  const hazards: HazardEntity[] = [];
  const enemies: EnemyTarget[] = [];

  group.add(createGradientSky(BOTANICAL_META.skyColor, BOTANICAL_META.horizonColor, new THREE.Vector3(0.45, 0.65, -0.6), 0xfff8dc));
  group.add(new THREE.HemisphereLight(0xeafff7, 0x346b5f, 1.32));
  const sun = new THREE.DirectionalLight(0xfff5d6, 1.4);
  sun.position.set(28, 44, 34);
  group.add(sun);

  // 立体清新白云
  db.addCloud(-34, 42, -96, 2.0, 0xffffff);
  db.addCloud(30, 46, -108, 2.3, 0xf2fffb);
  db.addCloud(0, 38, -118, 1.8, 0xf7ffff);

  // 玩家观测露台（精致石雕栏杆 + 铸铁园灯 + 木箱花盆）
  vb.addStanding(0, 0, 0.6, 11.2, 5.2, 6, 0xe8e5db, { collide: true });
  vb.addStanding(0, 5.05, -2.2, 11.6, 0.25, 0.85, 0x487a70);
  db.addBalustrade(-5.2, -2.2, 5.2, -2.2, 5.2, 0.82, 0x3d6e66, 0.9);
  db.addStreetLamp(-4.7, 5.2, -2.1, 2.6, 0xfff3b0);
  db.addStreetLamp(4.7, 5.2, -2.1, 2.6, 0xfff3b0);
  vb.addStanding(-3.9, 5.2, -0.9, 1.0, 0.7, 1.0, 0x8f5b3a);
  vb.addBox(-3.9, 6.2, -0.9, 0.85, 0.7, 0.85, 0x38a35c);

  // 地面公园草坪、石砌步道与花园矮墙
  vb.addStanding(0, -1, -56, 170, 1, 150, 0x3e885b);
  vb.addStanding(0, 0, -24, 6.8, 0.22, 22, 0xdedbd2); // 入口石砖步道
  vb.addStanding(0, 0, -48, 24.4, 0.35, 34, 0xe4e2d8, { collide: true }); // 温室地坪
  // 左右花园矮围墙与罗马灯柱
  db.addBalustrade(-32, -32, -13, -32, 0, 1.4, 0xd8dcd4, 1.8);
  db.addBalustrade(13, -32, 32, -32, 0, 1.4, 0xd8dcd4, 1.8);
  db.addStreetLamp(-13.5, 0, -31.5, 5.2, 0xffe8a3);
  db.addStreetLamp(13.5, 0, -31.5, 5.2, 0xffe8a3);

  // 中央双层喷泉池
  vb.addStanding(0, 0.35, -48, 7.6, 0.9, 7.6, 0xd5dfdc, { collide: true });
  vb.addStanding(0, 0.85, -48, 6.2, 0.55, 6.2, 0x2ec4b6);
  vb.addStanding(0, 1.15, -48, 2.2, 0.5, 2.2, 0xcad6d2);

  // 远景花园建筑与郁郁葱葱的多层次体素树林
  db.addBuilding(-32, 0, -76, 16, 18, 12, 0xd9e0da, 0x3b6e66, { floors: 3, litChance: 0.3, winColor: 0xffe8a3 });
  db.addBuilding(32, 0, -78, 16, 20, 12, 0xd2dcd6, 0x2d5e57, { floors: 3, litChance: 0.35, winColor: 0xffe8a3 });
  const trees: Array<[number, number, number]> = [
    [-20, -34, 9.5],
    [21, -36, 10.5],
    [-26, -52, 11.5],
    [25, -55, 11],
    [-16, -72, 12.5],
    [15, -74, 13],
    [-8, -82, 10],
    [9, -80, 11],
  ];
  for (const [tx, tz, th] of trees) {
    db.addPineTree(tx, 0, tz, th, 0x247a52, 0x389c6a);
  }

  // ========= 精致维多利亚拱形铸铁穹顶温室 =========
  const frameCol = 0xf2f7f4;
  const trimCol = 0x3b6e66;
  // 底座石砌护裙
  vb.addStanding(-12.2, 0, -48, 1.4, 1.6, 29.4, 0xcfd9d3);
  vb.addStanding(12.2, 0, -48, 1.4, 1.6, 29.4, 0xcfd9d3);
  // 柱列 + 装饰柱头
  for (const x of [-12, 12]) {
    for (const z of [-34, -41, -48, -55, -62]) {
      db.addPillar(x, 0, z, 14.8, 1.05, frameCol);
    }
  }
  // 门楣大拱券 + 水平铸铁腰线
  db.addArchFrame(0, 0, -34, 24.4, 15.2, 1.1, frameCol);
  vb.addStanding(0, 14.5, -34, 25.8, 1.0, 1.4, trimCol);
  vb.addStanding(0, 14.5, -62, 25.8, 1.0, 1.4, trimCol);
  vb.addStanding(-12, 14.5, -48, 1.4, 1.0, 29.2, trimCol);
  vb.addStanding(12, 14.5, -48, 1.4, 1.0, 29.2, trimCol);

  // 多层阶梯玻璃拱顶 + 白色肋骨骨架
  vb.addStanding(0, 15.5, -48, 22.8, 2.4, 26.8, 0xa8f0ea, { kind: 'glass' });
  vb.addStanding(0, 17.9, -48, 18.2, 2.4, 22.0, 0xbcf7f2, { kind: 'glass' });
  vb.addStanding(0, 20.3, -48, 12.0, 2.0, 15.2, 0xd4fcf8, { kind: 'glass' });
  for (const z of [-38, -48, -58]) {
    vb.addBox(0, 18.0, z, 18.8, 0.55, 0.55, frameCol);
    vb.addBox(0, 20.4, z, 12.6, 0.55, 0.55, frameCol);
  }
  // 尖顶通气亭
  vb.addStanding(0, 22.3, -48, 6.2, 2.2, 8.2, frameCol);
  vb.addBox(0, 25.0, -48, 0.55, 1.8, 0.55, 0xe8bc5b, { kind: 'metal' });

  // 温室后壁半高拱廊石墙（明亮浅青石衬托角色）
  vb.addStanding(0, 0, -62, 24, 6.4, 1.0, 0xcddad6, { collide: true });
  // 二层观景铁桥（通透铁艺护栏）
  vb.addStanding(0, 7.6, -56.5, 22.6, 0.55, 4.0, 0x3b6064, { collide: true, kind: 'metal' });
  db.addBalustrade(-10.8, -54.7, 10.8, -54.7, 8.15, 0.72, 0x264653, 1.1);

  // 石砌花坛 + 立体热带花卉与藤蔓
  vb.addStanding(-7.6, 0.35, -48, 3.8, 1.05, 13.5, 0x8f7a66);
  vb.addStanding(7.6, 0.35, -48, 3.8, 1.05, 13.5, 0x8f7a66);
  const flowerCols = [0xc77dff, 0xff4d6d, 0xffb703, 0x4cc9f0];
  for (let i = 0; i < 6; i++) {
    const fz = -42.5 - i * 2.2;
    vb.addBox(-7.6, 1.7, fz, 1.5, 0.65, 1.5, 0x2d8a55);
    vb.addBox(-7.6, 2.3, fz, 1.1, 0.75, 1.1, jitterHex(flowerCols[i % 4], 0.06, i));
    vb.addBox(7.6, 1.7, fz, 1.5, 0.65, 1.5, 0x2d8a55);
    vb.addBox(7.6, 2.3, fz, 1.1, 0.75, 1.1, jitterHex(flowerCols[(i + 2) % 4], 0.06, i + 5));
  }
  // 角落高大棕榈装饰
  db.addPineTree(-9.8, 0.35, -40, 8.5, 0x2d9c64, 0x48b87d);
  db.addPineTree(9.8, 0.35, -40, 8.5, 0x2d9c64, 0x48b87d);

  // 穿透玻璃的晨曦斜射光柱
  const gr1 = createGodRay(new THREE.Vector3(-4, 12, -46), 3.0, 6.2, 24, 0xe8fff5, 0.075);
  gr1.rotation.z = 0.25;
  const gr2 = createGodRay(new THREE.Vector3(5, 12, -52), 2.5, 5.2, 24, 0xfff8dc, 0.065);
  gr2.rotation.z = 0.22;
  group.add(gr1, gr2);

  // ========= 机关 A：可击碎玻璃幕墙（击穿继续飞向敌人！） =========
  const panePositions: Array<[number, number, number, number, number]> = [
    [-7.2, 4.0, -34.0, 7.6, 6.2],
    [0.0, 4.0, -34.0, 5.8, 6.2],
    [7.2, 4.0, -34.0, 7.6, 6.2],
    [0.0, 10.6, -34.0, 13.8, 4.4],
  ];
  panePositions.forEach(([x, y, z, w, h], idx) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.2),
      new THREE.MeshPhongMaterial({
        color: 0xa2f5ff,
        transparent: true,
        opacity: 0.30,
        shininess: 120,
        specular: 0xffffff,
        depthWrite: false,
      })
    );
    mesh.position.set(x, y, z);
    group.add(mesh);

    const collider = new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(w, h, 0.5)
    );
    const hazard: HazardEntity = {
      id: `glass-${idx}`,
      kind: 'glass-pane',
      label: '玻璃幕墙碎裂穿透',
      mesh,
      collider,
      active: true,
      trigger: (pt, ctx) => {
        if (!hazard.active) return { triggered: false, label: '' };
        hazard.active = false;
        mesh.visible = false;
        ctx.playSfx('glass', 1.0);
        ctx.spawnBurst(pt, 0xb8f8ff, 22, 9, 0.16);
        return { triggered: true, label: '碎窗穿透' };
      },
    };
    hazards.push(hazard);
  });

  // ========= 机关 B：紫色孢子毒气罐（带玻璃罩与呼吸紫光晶体！） =========
  const sporeTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.78, 1.95, 12),
    new THREE.MeshPhongMaterial({ color: 0x9d4edd, shininess: 100, emissive: 0x4c1182, emissiveIntensity: 0.5 })
  );
  sporeTank.position.set(0, 2.55, -48);
  const tankCap = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.56, 0),
    new THREE.MeshBasicMaterial({ color: 0xe0aaff })
  );
  tankCap.position.y = 1.32;
  sporeTank.add(tankCap);
  group.add(sporeTank);

  let gasCloudTimer = 0;
  const gasCenter = new THREE.Vector3(0, 2.3, -48);
  const sporeHazard: HazardEntity = {
    id: 'spore-tank',
    kind: 'spore-tank',
    label: '孢子毒气罐爆裂',
    mesh: sporeTank,
    collider: new THREE.Box3(),
    hitRadius: 1.1,
    active: true,
    trigger: (_pt, ctx) => {
      sporeHazard.active = false;
      sporeTank.visible = false;
      gasCloudTimer = 5.0;
      ctx.playSfx('explosion', 0.9);
      ctx.playSfx('steam', 1.15);
      ctx.spawnBurst(gasCenter, 0xc77dff, 30, 10, 0.22);
      ctx.spawnSmoke(gasCenter, 0x9d4edd, 28, 2.6, 4.2);
      ctx.onBanner('毒云释放', '紫色孢子迅速覆盖喷泉区！');
      return { triggered: true, label: '孢子毒云爆裂', forceKillCam: true, killCamFocus: gasCenter.clone() };
    },
  };
  hazards.push(sporeHazard);

  // ========= 机关 C：维多利亚植物吊灯架 =========
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0, 14.2, -56.5);
  const lampRope = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 3.0, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  lampRope.position.y = 0.8;
  const lampRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.3, 0.28, 6, 12),
    new THREE.MeshPhongMaterial({ color: 0x3a506b, shininess: 90 })
  );
  lampRing.rotation.x = Math.PI / 2;
  lampRing.position.y = -0.9;
  const lampGlow = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.35, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
  );
  lampGlow.position.y = -0.95;
  lampGroup.add(lampRope, lampRing, lampGlow);
  group.add(lampGroup);

  const lampHook = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.6, 0),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  lampHook.position.set(0, 15.0, -56.5);
  group.add(lampHook);

  let lampFalling = false;
  let lampVel = 0;
  let lampHit = false;
  const lampHazard: HazardEntity = {
    id: 'dome-chandelier',
    kind: 'chandelier-rope',
    label: '温室植物吊灯吊索',
    mesh: lampHook,
    collider: new THREE.Box3(),
    hitRadius: 0.85,
    active: true,
    trigger: (_pt, ctx) => {
      lampHazard.active = false;
      lampHook.visible = false;
      lampRope.visible = false;
      lampFalling = true;
      ctx.playSfx('snap', 1.0);
      ctx.spawnBurst(lampHook.position, 0xffd166, 18, 7, 0.14);
      ctx.onBanner('机关触发', '穹顶灯架坠落！');
      return { triggered: true, label: '吊灯坠落', forceKillCam: true, killCamFocus: new THREE.Vector3(0, 9.2, -56.5) };
    },
  };
  hazards.push(lampHazard);

  // ========= 3 名主目标 =========
  const toxicologist = createVoxelEnemy({
    id: 'dome-tox',
    name: '首席毒理师',
    role: 'target',
    required: true,
    coatColor: 0xf4f4f8,
    pantsColor: 0x2b2d42,
    hatColor: 0x7209b7,
    hatKind: 'visor',
    accentColor: 0xc77dff,
    waypoints: [new THREE.Vector3(-4.0, 0.35, -45.5), new THREE.Vector3(-3.4, 0.35, -50.2)],
    speed: 1.4,
  });
  const guardLeader = createVoxelEnemy({
    id: 'dome-guard',
    name: '温室守卫长',
    role: 'target',
    required: true,
    coatColor: 0x2d6a4f,
    pantsColor: 0x1b4332,
    hatColor: 0x1b4332,
    hatKind: 'helmet',
    accentColor: 0xff4757,
    waypoints: [new THREE.Vector3(4.0, 0.35, -45.8), new THREE.Vector3(3.6, 0.35, -50.0)],
    speed: 1.5,
  });
  const spy = createVoxelEnemy({
    id: 'dome-spy',
    name: '植物学间谍',
    role: 'target',
    required: true,
    coatColor: 0x22223b,
    pantsColor: 0x141421,
    hatColor: 0x4a4e69,
    hatKind: 'officer',
    accentColor: 0xff9f2e,
    waypoints: [new THREE.Vector3(-3.6, 8.15, -56.5), new THREE.Vector3(3.6, 8.15, -56.5)],
    speed: 1.9,
  });
  enemies.push(toxicologist, guardLeader, spy);
  group.add(toxicologist.root, guardLeader.root, spy.root);

  // 飘浮荧光孢子光点
  const pollenCount = 130;
  const pollenPos = new Float32Array(pollenCount * 3);
  for (let i = 0; i < pollenCount; i++) {
    pollenPos[i * 3] = (Math.random() - 0.5) * 26;
    pollenPos[i * 3 + 1] = Math.random() * 14 + 1;
    pollenPos[i * 3 + 2] = -34 - Math.random() * 28;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
  group.add(new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xe6ffb3, size: 0.2, transparent: true, opacity: 0.8 })));

  group.add(vb.build(maxAnisotropy));

  let gasTick = 0;
  let fountainTick = 0;

  return {
    meta: BOTANICAL_META,
    group,
    enemies,
    hazards,
    colliders: vb.colliders,
    update(dt: number, elapsed: number, ctx: LevelRuntimeContext) {
      if (sporeHazard.active) {
        tankCap.rotation.y = elapsed * 2.2;
        tankCap.position.y = 1.32 + Math.sin(elapsed * 3.5) * 0.14;
      }
      fountainTick += dt;
      if (fountainTick > 0.35 && sporeHazard.active) {
        fountainTick = 0;
        ctx.spawnSmoke(new THREE.Vector3(0, 1.5, -48), 0xc7f9ff, 1, 0.7, 0.9);
      }
      if (gasCloudTimer > 0) {
        gasCloudTimer -= dt;
        gasTick += dt;
        if (gasTick > 0.35) {
          gasTick = 0;
          ctx.spawnSmoke(gasCenter, 0xb16eff, 4, 2.5, 2.4);
          for (const e of ctx.enemies) {
            if (e.alive && e.root.position.distanceTo(gasCenter) < 6.4) {
              ctx.onAccidentKill(e, '孢子毒云中毒', gasCenter);
            }
          }
        }
      }
      if (lampFalling && !lampHit) {
        lampVel += 24 * dt;
        lampGroup.position.y -= lampVel * dt;
        if (lampGroup.position.y <= 9.2) {
          lampGroup.position.y = 9.2;
          lampHit = true;
          const hitPos = lampGroup.position.clone();
          ctx.playSfx('explosion', 0.9);
          ctx.playSfx('glass', 1.1);
          ctx.spawnBurst(hitPos, 0xfff3b0, 26, 10, 0.2);
          for (const e of ctx.enemies) {
            if (e.alive && e.root.position.distanceTo(hitPos) < 4.5) {
              ctx.onAccidentKill(e, '穹顶吊灯砸落意外', hitPos);
            }
          }
        }
      }
    },
    getStatusText() {
      return sporeHazard.active ? '玻璃可穿透射击 · 紫色孢子罐可双杀' : '毒云生效中 · 瞄准二层吊灯或直接收割';
    },
    dispose() {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
