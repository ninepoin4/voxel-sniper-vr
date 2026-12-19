import * as THREE from 'three';
import {
  VoxelBatch,
  VoxelDetailBuilder,
  createDetailedGear,
  createGodRay,
  createGradientSky,
} from '../../engine/voxel';
import type { BuiltLevel, EnemyTarget, HazardEntity, LevelMeta, LevelRuntimeContext } from '../../engine/types';
import { createVoxelEnemy } from '../character';

export const CLOCKWORK_META: LevelMeta = {
  id: 'clockwork-belfry',
  index: 0,
  name: '发条钟楼',
  subtitle: '声浪掩护 · 齿轮穿隙 · 吊索坠钟',
  gimmick: '趁大钟敲响掩护枪声；打断吊索制造坠钟意外，或等指针错开穿透钟面。',
  skyColor: 0x2c4270,
  horizonColor: 0xf4a261,
  fogColor: 0xdca070,
  fogNear: 70,
  fogFar: 220,
  playerSpawn: new THREE.Vector3(0, 4.0, 0),
  playerYaw: 0,
  baseWind: new THREE.Vector3(1.1, 0, 0),
  accentColor: 0xff9f2e,
};

export function buildClockworkBelfry(maxAnisotropy: number): BuiltLevel {
  const group = new THREE.Group();
  const vb = new VoxelBatch();
  const db = new VoxelDetailBuilder(vb);
  const hazards: HazardEntity[] = [];
  const enemies: EnemyTarget[] = [];

  // 天空球 + 斜阳
  const sunDir = new THREE.Vector3(-0.42, 0.34, -0.84).normalize();
  group.add(createGradientSky(CLOCKWORK_META.skyColor, CLOCKWORK_META.horizonColor, sunDir, 0xffe2a8));

  // 三点明朗夕阳布光：正面斜上方打亮全部砖墙与雕花，绝不背光黑成一片
  const hemi = new THREE.HemisphereLight(0xffe9c7, 0x5c4752, 1.32);
  const sun = new THREE.DirectionalLight(0xffd296, 1.48);
  sun.position.set(-28, 36, 38);
  const rim = new THREE.DirectionalLight(0xffb478, 0.55);
  rim.position.set(24, 24, -42);
  group.add(hemi, sun, rim);

  // ========= 玩家前景狙击阳台（石栏杆 + 街灯 + 木箱补给） =========
  vb.addStanding(0, 0, 0.5, 11.5, 4.0, 6.5, 0x6b5142, { collide: true, aoBottom: 0.68 });
  vb.addStanding(0, 3.85, -2.5, 11.8, 0.25, 0.9, 0x9b7e65); // 挑出石檐
  db.addBalustrade(-5.4, -2.4, 5.4, -2.4, 4.0, 0.85, 0x8b6c55, 0.95);
  db.addStreetLamp(-4.9, 4.0, -2.2, 2.7, 0xffd166);
  db.addStreetLamp(4.9, 4.0, -2.2, 2.7, 0xffd166);
  db.addCrateCluster(-4.0, 4.0, -0.8, 0x9e6a45, 0x7a4f31);

  // ========= 欧式老城底盘、街道与高低错落建筑天际线 =========
  vb.addStanding(0, -14, -64, 200, 4, 170, 0x4b3f4a);
  // 广场石板与拱桥路基
  vb.addStanding(0, -10, -34, 86, 6, 42, 0x5c4d49);
  // 近景两侧精致斜瓦老建筑（开启侧墙亮灯窗格，消除两侧大平墙！）
  db.addBuilding(-24, -10, -26, 15, 21, 14, 0x9c624d, 0x4a3542, { floors: 4, litChance: 0.58, chimney: true, awningHex: 0xb54434, sideWindows: true });
  db.addBuilding(24, -10, -28, 15, 23, 14, 0xb08463, 0x3b4958, { floors: 4, litChance: 0.62, chimney: true, awningHex: 0x3b6e66, sideWindows: true });
  db.addBuilding(-29, -10, -48, 16, 20, 14, 0x7e6b65, 0x523934, { floors: 3, litChance: 0.5, chimney: true, sideWindows: true });
  db.addBuilding(29, -10, -49, 16, 22, 14, 0x8f6b56, 0x3a4254, { floors: 4, litChance: 0.52, chimney: true, sideWindows: true });
  // 远景老城高低天际线（暖黄灯窗形成梦幻景深！）
  const skyLine: Array<[number, number, number, number, number, number]> = [
    [-58, -82, 16, 24, 0x6c5863, 0x3c3445],
    [-40, -76, 14, 28, 0x856058, 0x483847],
    [-22, -88, 16, 22, 0x735b5f, 0x373c4d],
    [22, -88, 16, 25, 0x8a6558, 0x3a4152],
    [40, -78, 15, 29, 0x7c5a5c, 0x49384a],
    [58, -84, 18, 23, 0x645261, 0x33384a],
  ];
  for (const [bx, bz, bw, bh, wc, rc] of skyLine) {
    db.addBuilding(bx, -10, bz, bw, bh, 14, wc, rc, { floors: 4, litChance: 0.42, chimney: true, seed: bx + bz });
  }
  // 远山剪影层
  for (let i = -3; i <= 3; i++) {
    const mh = 18 + Math.abs(i * 11 % 14);
    vb.addStanding(i * 34, -10, -126 - (Math.abs(i) % 2) * 14, 42, mh, 24, i % 2 === 0 ? 0x5c475e : 0x4d3d54);
  }
  // 柔和夕阳立体云群
  db.addCloud(-40, 44, -95, 1.8, 0xffdfb3);
  db.addCloud(34, 48, -108, 2.2, 0xffe4c4);
  db.addCloud(-6, 54, -118, 2.4, 0xffd2a6);
  db.addCloud(52, 36, -86, 1.4, 0xffcaa0);

  // ========= 主角建筑：宏伟哥特蒸汽朋克发条钟楼 (z = -56) =========
  // 三联拱门基座 + 罗马柱列
  vb.addStanding(0, -10, -56, 22, 14, 16, 0x995542, { collide: true });
  vb.addStanding(0, 3.6, -47.8, 23.2, 0.85, 1.6, 0xc9a27e); // 宽大凸檐平台线脚
  db.addArchFrame(-6, -10, -47.7, 5.2, 10.5, 1.1, 0xc9a27e);
  vb.addStanding(-6, -10, -47.85, 3.2, 8.2, 0.6, 0x3b2620);
  db.addArchFrame(0, -10, -47.7, 5.6, 11.2, 1.1, 0xd4b08e);
  vb.addStanding(0, -10, -47.85, 3.5, 8.8, 0.6, 0x3b2620);
  db.addArchFrame(6, -10, -47.7, 5.2, 10.5, 1.1, 0xc9a27e);
  vb.addStanding(6, -10, -47.85, 3.2, 8.2, 0.6, 0x3b2620);

  // 左右翼露台与石栏杆
  vb.addStanding(-12.5, -10, -55.5, 8.5, 14.6, 12.5, 0x874e3f, { collide: true });
  vb.addStanding(12.5, -10, -55.5, 8.5, 14.6, 12.5, 0x874e3f, { collide: true });
  db.addBalustrade(-16.2, -49.6, -8.5, -49.6, 4.6, 0.72, 0xd1b395, 0.9);
  db.addBalustrade(8.5, -49.6, 16.2, -49.6, 4.6, 0.72, 0xd1b395, 0.9);
  db.addStreetLamp(-15.5, 4.6, -50.2, 3.6, 0xffd166);
  db.addStreetLamp(15.5, 4.6, -50.2, 3.6, 0xffd166);

  // 中层主阳台（发条伯爵巡逻处 y=4.7）
  vb.addStanding(0, 4, -51, 18.6, 0.7, 5.6, 0xcfb195, { collide: true });
  db.addBalustrade(-8.2, -48.5, 8.2, -48.5, 4.7, 0.62, 0xb88b68, 1.0); // 优雅通透竖柱石栏杆，不挡躯干！
  // 左右哥特扶壁双柱
  db.addPillar(-8.2, 4.7, -50.6, 11.2, 2.2, 0xb8664f);
  db.addPillar(8.2, 4.7, -50.6, 11.2, 2.2, 0xb8664f);
  vb.addStanding(-8.2, 4, -56.5, 3.4, 12, 10, 0xa85944, { collide: true });
  vb.addStanding(8.2, 4, -56.5, 3.4, 12, 10, 0xa85944, { collide: true });
  // 中层明亮暖色砖石背墙（极度衬托深红礼服伯爵和黄铜吊钟！）
  vb.addStanding(0, 4, -61, 14.5, 12, 3.0, 0xd4b69a, { collide: true });
  db.addArchFrame(0, 4.7, -59.2, 9.6, 10.2, 0.9, 0x9c6e4e);

  // 钟楼中层挑出黄铜屋檐
  vb.addStanding(0, 15.6, -56, 23.6, 1.4, 16.8, 0x7a4839, { collide: true });
  vb.addBox(0, 16.3, -47.5, 22.8, 0.36, 0.42, 0xe0a943, { kind: 'metal' });

  // 上层巨型钟表厅（y=17..30）
  db.addPillar(-8.4, 17, -50.6, 13.0, 2.1, 0xa85b46);
  db.addPillar(8.4, 17, -50.6, 13.0, 2.1, 0xa85b46);
  vb.addStanding(-8.4, 17, -56.5, 3.2, 13, 10, 0x9b5240, { collide: true });
  vb.addStanding(8.4, 17, -56.5, 3.2, 13, 10, 0x9b5240, { collide: true });
  vb.addStanding(0, 17, -61.5, 14.4, 13, 2.5, 0x2c364d, { collide: true });

  // 四角哥特小尖塔 + 主铜制穹隆尖顶
  vb.addStanding(0, 30, -56, 22.4, 1.6, 17.0, 0x453547);
  db.addBalustrade(-10.2, -48.0, 10.2, -48.0, 31.6, 0.85, 0xd8a84e, 1.1);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      vb.addStanding(sx * 9.2, 31.6, -56 + sz * 6.5, 2.6, 5.4, 2.6, 0x9b5240);
      vb.addStanding(sx * 9.2, 37.0, -56 + sz * 6.5, 1.8, 3.4, 1.8, 0x3b6064);
      vb.addBox(sx * 9.2, 41.2, -56 + sz * 6.5, 0.5, 2.2, 0.5, 0xe8bc5b, { kind: 'metal' });
    }
  }
  vb.addStanding(0, 31.6, -56, 15.6, 4.6, 12.2, 0x3b6064);
  vb.addStanding(0, 36.2, -56, 10.4, 4.8, 9.0, 0x2d4e52);
  vb.addStanding(0, 41.0, -56, 5.8, 4.6, 5.8, 0xd4a34c, { kind: 'metal' });
  vb.addStanding(0, 45.6, -56, 1.4, 6.2, 1.4, 0xe8bc5b, { kind: 'metal' });
  vb.addBox(0, 52.0, -56, 1.1, 1.1, 1.1, 0xffd166, { kind: 'emissive' });

  // ========= 高精度立体圆形大钟表盘（z = -59.5, y = 23.4） =========
  const dialGroup = new THREE.Group();
  dialGroup.position.set(0, 23.4, -59.6);
  const dialFace = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.6, 0.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xf9e7c3 })
  );
  dialFace.rotation.x = Math.PI / 2;
  const dialRim = new THREE.Mesh(
    new THREE.TorusGeometry(5.75, 0.48, 8, 28),
    new THREE.MeshPhongMaterial({ color: 0xd49c3a, shininess: 95, specular: 0xffe4a8 })
  );
  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(4.1, 0.14, 6, 24),
    new THREE.MeshPhongMaterial({ color: 0x8f6626, shininess: 80 })
  );
  innerRim.position.z = 0.24;
  dialGroup.add(dialFace, dialRim, innerRim);
  // 12 枚立体罗马刻度条
  const tickMat = new THREE.MeshBasicMaterial({ color: 0x222630 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const major = i % 3 === 0;
    const t = new THREE.Mesh(new THREE.BoxGeometry(major ? 0.46 : 0.24, major ? 1.15 : 0.72, 0.28), tickMat);
    t.position.set(Math.sin(a) * 4.8, Math.cos(a) * 4.8, 0.24);
    t.rotation.z = -a;
    dialGroup.add(t);
  }
  group.add(dialGroup);

  // 柔和夕阳斜射丁达尔暖光柱
  const ray1 = createGodRay(new THREE.Vector3(-4, 18, -46), 3.2, 6.2, 26, 0xffdca2, 0.065);
  ray1.rotation.z = -0.32;
  const ray2 = createGodRay(new THREE.Vector3(6, 13, -44), 2.4, 4.8, 22, 0xffcfa0, 0.05);
  ray2.rotation.z = -0.26;
  group.add(ray1, ray2);

  // 声浪掩护灯塔宝石
  const maskBeaconL = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.75, 0),
    new THREE.MeshBasicMaterial({ color: 0x4b5563 })
  );
  maskBeaconL.position.set(-8.2, 16.9, -47.2);
  const maskBeaconR = maskBeaconL.clone();
  maskBeaconR.position.x = 8.2;
  group.add(maskBeaconL, maskBeaconR);

  // ========= 动态机构 1：雕花时钟指针 + 两对啮合转动齿牙齿轮！ =========
  const gearCenter = new THREE.Group();
  gearCenter.position.set(0, 23.4, -50.2);
  const handMat = new THREE.MeshPhongMaterial({ color: 0x1a202c, shininess: 85, specular: 0x8ea0b5 });
  const minutePivot = new THREE.Group();
  const minBlade = new THREE.Mesh(new THREE.BoxGeometry(0.82, 6.2, 0.34), handMat);
  minBlade.position.set(0, 2.7, 0.22);
  const minTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), handMat);
  minTip.position.set(0, 5.75, 0.22);
  minutePivot.add(minBlade, minTip);
  gearCenter.add(minutePivot);
  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.78, 0.78, 0.72, 12),
    new THREE.MeshPhongMaterial({ color: 0xe6b450, shininess: 100 })
  );
  hubCap.rotation.x = Math.PI / 2;
  gearCenter.add(hubCap);
  group.add(gearCenter);

  // 右侧与左侧两对咬合的精致黄铜齿牙齿轮！
  const sideGearBig = createDetailedGear(3.4, 16, 0.55, 0xd9a03d);
  sideGearBig.position.set(11.4, 12.6, -49.2);
  const sideGearSmall = createDetailedGear(2.0, 10, 0.55, 0xb87e28);
  sideGearSmall.position.set(14.7, 16.0, -49.0);
  const leftGearBig = createDetailedGear(2.8, 14, 0.5, 0xc79238);
  leftGearBig.position.set(-12.2, 18.2, -51.4);
  group.add(sideGearBig, sideGearSmall, leftGearBig);

  // ========= 动态机构 2：声浪掩护巨型黄铜钟 =========
  const mainBellPivot = new THREE.Group();
  mainBellPivot.position.set(0, 15.0, -56);
  const bellMat = new THREE.MeshPhongMaterial({ color: 0xe0aa3e, shininess: 100, specular: 0xfff0c2 });
  const mainBellBody = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.35, 2.7, 14), bellMat);
  mainBellBody.position.y = -3.3;
  const bellLip = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.22, 6, 14), bellMat);
  bellLip.rotation.x = Math.PI / 2;
  bellLip.position.y = -4.6;
  mainBellPivot.add(mainBellBody, bellLip);
  group.add(mainBellPivot);

  // ========= 机关 A：吊索副钟（打断发光吊钩，坠落砸杀阳台上的「发条伯爵」） =========
  const dropBellGroup = new THREE.Group();
  dropBellGroup.position.set(0, 13.8, -51.4);
  const dropRope = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 3.0, 0.22),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  dropRope.position.y = 0.6;
  const dropBellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.4, 1.85, 12), bellMat);
  dropBellBody.position.y = -1.6;
  const dropLip = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.14, 6, 12), bellMat);
  dropLip.rotation.x = Math.PI / 2;
  dropLip.position.y = -2.5;
  dropBellGroup.add(dropRope, dropBellBody, dropLip);
  group.add(dropBellGroup);

  const ropeHook = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.58, 0),
    new THREE.MeshBasicMaterial({ color: 0xffe066 })
  );
  ropeHook.position.set(0, 14.8, -51.4);
  group.add(ropeHook);

  let bellFalling = false;
  let bellFallVel = 0;
  let bellLanded = false;
  let bellSoundDone = false;
  const ropeHazard: HazardEntity = {
    id: 'belfry-rope',
    kind: 'bell-rope',
    label: '黄铜副钟吊索',
    mesh: ropeHook,
    collider: new THREE.Box3(),
    hitRadius: 0.78,
    active: true,
    trigger: (_pt, ctx) => {
      ropeHazard.active = false;
      ropeHook.visible = false;
      dropRope.visible = false;
      bellFalling = true;
      ctx.playSfx('snap', 1.0);
      ctx.spawnBurst(ropeHook.position, 0xffd166, 18, 7, 0.14);
      ctx.onBanner('机关触发', '副钟吊索断裂！');
      return { triggered: true, label: '吊索断裂·坠钟', forceKillCam: true, killCamFocus: new THREE.Vector3(0, 6.2, -51.4) };
    },
  };
  hazards.push(ropeHazard);

  // ========= 机关 B：左侧拱廊火药桶堆 =========
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.72, 1.6, 12),
    new THREE.MeshPhongMaterial({ color: 0xd62828, shininess: 68 })
  );
  barrel.position.set(-12.2, 5.4, -53.2);
  const barrelBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 0.28, 12),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  barrel.add(barrelBand);
  group.add(barrel);

  const barrelHazard: HazardEntity = {
    id: 'belfry-barrel',
    kind: 'barrel',
    label: '火药桶引爆',
    mesh: barrel,
    collider: new THREE.Box3(),
    hitRadius: 0.95,
    active: true,
    trigger: (_pt, ctx) => {
      barrelHazard.active = false;
      barrel.visible = false;
      const p = barrel.position.clone();
      ctx.playSfx('explosion', 1.15);
      ctx.spawnBurst(p, 0xff6b35, 38, 13, 0.24);
      ctx.spawnSmoke(p, 0x3b3532, 18, 1.6, 2.2);
      ctx.spawnRing(p, new THREE.Vector3(0, 1, 0), 0xff9f2e, 5.8);
      for (const e of ctx.enemies) {
        if (e.alive && e.root.position.distanceTo(p) < 7.0) {
          ctx.onAccidentKill(e, '火药桶爆炸意外', p);
        }
      }
      return { triggered: true, label: '火药桶爆破', forceKillCam: true, killCamFocus: p };
    },
  };
  hazards.push(barrelHazard);

  // ========= 3 名主目标 =========
  const baron = createVoxelEnemy({
    id: 'belfry-baron',
    name: '发条伯爵',
    role: 'target',
    required: true,
    coatColor: 0xb5172a,
    pantsColor: 0x262d3d,
    hatColor: 0x242834,
    hatKind: 'tophat',
    accentColor: 0xffd166,
    waypoints: [new THREE.Vector3(-4.2, 4.7, -51.4), new THREE.Vector3(4.2, 4.7, -51.4)],
    speed: 1.5,
  });
  const clockmaster = createVoxelEnemy({
    id: 'belfry-master',
    name: '军械主管',
    role: 'target',
    required: true,
    coatColor: 0x1d4e89,
    pantsColor: 0x18202c,
    hatColor: 0x1d4e89,
    hatKind: 'officer',
    accentColor: 0xff4757,
    waypoints: [new THREE.Vector3(0, 17.7, -53.2)],
    facingYaw: 0,
  });
  const adjutant = createVoxelEnemy({
    id: 'belfry-adjutant',
    name: '钟楼副官',
    role: 'target',
    required: true,
    coatColor: 0x3b6e4c,
    pantsColor: 0x242b23,
    hatColor: 0x3b6e4c,
    hatKind: 'helmet',
    accentColor: 0xff9f2e,
    waypoints: [new THREE.Vector3(-13.8, 4.6, -53.0), new THREE.Vector3(-10.5, 4.6, -53.4)],
    speed: 1.3,
  });
  enemies.push(baron, clockmaster, adjutant);
  group.add(baron.root, clockmaster.root, adjutant.root);

  // 动态旗帜（垂挂于右侧旗杆）
  vb.addStanding(12.5, 4.6, -54, 0.25, 6.2, 0.25, 0x2e3540, { kind: 'metal' });
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.85, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xe63946 })
  );
  flag.position.set(13.6, 10.2, -54);
  group.add(flag);

  // 飘浮金色夕阳尘埃
  const dustCount = 140;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 44;
    dustPos[i * 3 + 1] = Math.random() * 26 + 2;
    dustPos[i * 3 + 2] = -Math.random() * 62 - 6;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPts = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: 0xffe4a8, size: 0.22, transparent: true, opacity: 0.7 })
  );
  group.add(dustPts);

  // 合批静态几何体（数千体素细节压缩为仅 3 个 DrawCall！）
  group.add(vb.build(maxAnisotropy));

  let bellCycle = 1.4;
  let maskPulse = 0;
  let chimneySmokeTimer = 0;
  const handWorldBox = new THREE.Box3();
  const handColliderIdx = vb.colliders.length;
  vb.colliders.push(handWorldBox);

  return {
    meta: CLOCKWORK_META,
    group,
    enemies,
    hazards,
    colliders: vb.colliders,
    update(dt: number, elapsed: number, ctx: LevelRuntimeContext) {
      // 啮合齿轮与指针动画
      minutePivot.rotation.z = elapsed * 0.48;
      sideGearBig.rotation.z = -elapsed * 0.42;
      sideGearSmall.rotation.z = elapsed * 0.67;
      leftGearBig.rotation.z = elapsed * 0.36;
      minBlade.updateMatrixWorld(true);
      handWorldBox.setFromObject(minBlade);
      vb.colliders[handColliderIdx] = handWorldBox;

      flag.rotation.y = Math.sin(elapsed * 4.5) * 0.22;

      // 屋顶烟囱持续升腾柔烟
      chimneySmokeTimer += dt;
      if (chimneySmokeTimer > 0.6) {
        chimneySmokeTimer = 0;
        ctx.spawnSmoke(new THREE.Vector3(-19.8, 16.5, -28.8), 0xe6d5c3, 1, 1.4, 3.2);
        ctx.spawnSmoke(new THREE.Vector3(28.2, 18.2, -30.8), 0xe6d5c3, 1, 1.4, 3.2);
      }

      // 声浪掩护周期
      bellCycle += dt;
      if (bellCycle >= 5.2) {
        bellCycle = 0;
        maskPulse = 2.0;
        ctx.playSfx('bell', 0.9);
        ctx.spawnRing(new THREE.Vector3(0, 12.2, -49.5), new THREE.Vector3(0, 0, 1), 0xffd166, 9.2);
      }
      if (maskPulse > 0) {
        maskPulse = Math.max(0, maskPulse - dt);
        ctx.soundMaskLevel = Math.min(1, maskPulse / 1.1);
        mainBellPivot.rotation.z = Math.sin(elapsed * 18) * 0.28 * (maskPulse / 2.0);
        const onColor = maskPulse > 0.3 ? 0xffd166 : 0x4b5563;
        (maskBeaconL.material as THREE.MeshBasicMaterial).color.setHex(onColor);
        (maskBeaconR.material as THREE.MeshBasicMaterial).color.setHex(onColor);
      } else {
        ctx.soundMaskLevel = Math.max(0, ctx.soundMaskLevel - dt * 1.4);
        mainBellPivot.rotation.z *= 0.9;
        (maskBeaconL.material as THREE.MeshBasicMaterial).color.setHex(0x4b5563);
        (maskBeaconR.material as THREE.MeshBasicMaterial).color.setHex(0x4b5563);
      }

      // 副钟坠落
      if (bellFalling && !bellLanded) {
        bellFallVel += 24 * dt;
        dropBellGroup.position.y -= bellFallVel * dt;
        if (dropBellGroup.position.y <= 6.2) {
          dropBellGroup.position.y = 6.2;
          bellLanded = true;
          if (!bellSoundDone) {
            bellSoundDone = true;
            const impactPos = dropBellGroup.position.clone();
            ctx.playSfx('bell', 1.25);
            ctx.playSfx('explosion', 0.85);
            ctx.spawnBurst(impactPos, 0xe09f3e, 28, 9, 0.2);
            ctx.spawnSmoke(impactPos, 0xb8a391, 14, 1.4, 1.8);
            for (const e of ctx.enemies) {
              if (e.alive && e.root.position.distanceTo(impactPos) < 5.4) {
                ctx.onAccidentKill(e, '巨钟坠落意外', impactPos);
              }
            }
          }
        }
      }
    },
    getStatusText() {
      return bellCycle > 3.9 ? '大钟即将敲响，准备趁声开火！' : maskPulse > 0.3 ? '● 钟声掩护中！开火零警戒' : '观察指针缝隙 / 吊索 / 火药桶';
    },
    dispose() {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
