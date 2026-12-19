import * as THREE from 'three';
import { VoxelBatch, VoxelDetailBuilder, createGradientSky } from '../../engine/voxel';
import type { BuiltLevel, EnemyTarget, HazardEntity, LevelMeta, LevelRuntimeContext } from '../../engine/types';
import { createVoxelEnemy } from '../character';

export const HARBOR_META: LevelMeta = {
  id: 'harbor-nocturne',
  index: 3,
  name: '霓虹货运夜港',
  subtitle: '反狙击红激光 · 配电拉闸 · 吊臂坠箱',
  gimmick: '优先解决带红激光的反狙击手！打爆配电箱熄灭探照灯，或断缆让集装箱砸扁目标。',
  skyColor: 0x0c1b3b,
  horizonColor: 0x224a7a,
  fogColor: 0x162f52,
  fogNear: 64,
  fogFar: 220,
  playerSpawn: new THREE.Vector3(0, 6.2, 0),
  playerYaw: 0,
  baseWind: new THREE.Vector3(-2.1, 0, 0),
  accentColor: 0xff4757,
};

export function buildHarborNocturne(maxAnisotropy: number): BuiltLevel {
  const group = new THREE.Group();
  const vb = new VoxelBatch();
  const db = new VoxelDetailBuilder(vb);
  const hazards: HazardEntity[] = [];
  const enemies: EnemyTarget[] = [];

  group.add(createGradientSky(HARBOR_META.skyColor, HARBOR_META.horizonColor, new THREE.Vector3(0.5, 0.35, -0.8), 0xa8dadc));
  group.add(new THREE.HemisphereLight(0x8bb8ff, 0x2b3e61, 1.25));
  const moon = new THREE.DirectionalLight(0xc2dcff, 1.25);
  moon.position.set(28, 46, 36);
  const dockGlow = new THREE.DirectionalLight(0xffb45c, 0.78);
  dockGlow.position.set(-30, 18, 28);
  group.add(moon, dockGlow);

  // 玩家集装箱高台掩体（钢制护栏 + 霓虹导航灯 + 补给箱）
  vb.addStanding(0, 0, 0.6, 11, 6.2, 6, 0x2b3a4a, { collide: true, kind: 'metal' });
  db.addBalustrade(-5.1, -2.2, 5.1, -2.2, 6.2, 0.85, 0x45627d, 1.0);
  db.addStreetLamp(-4.7, 6.2, -2.1, 2.5, 0x35d4ff);
  db.addStreetLamp(4.7, 6.2, -2.1, 2.5, 0xff9f2e);
  db.addCrateCluster(-3.9, 6.2, -0.8, 0x3b6064, 0x2c4248);

  // 海水反光面、航道浮标与宽阔码头
  vb.addStanding(0, -1.5, -62, 240, 1.0, 200, 0x16385c);
  for (let i = -4; i <= 4; i++) {
    vb.addBox(i * 10, -0.42, -24 - (Math.abs(i) % 2) * 3.5, 1.8, 0.14, 15, i % 2 === 0 ? 0xff9f2e : 0x35d4ff, { kind: 'emissive' });
  }
  // 码头水泥平台 + 岸边护栏防撞柱
  vb.addStanding(0, -0.5, -56, 72, 2.5, 34, 0x3d4b5c, { collide: true });
  for (let x = -30; x <= 30; x += 6) {
    vb.addStanding(x, 2.0, -39.6, 0.9, 1.1, 0.9, 0x202730, { kind: 'metal' });
    vb.addBox(x, 3.1, -39.6, 0.92, 0.22, 0.92, 0xffd166, { kind: 'emissive' });
  }

  // ========= 高精细瓦楞凹凸集装箱群 =========
  db.addContainer(-17, 2.0, -58, 9.6, 4.2, 4.6, 0x2a9d8f);
  db.addContainer(-17, 6.2, -58, 9.6, 4.2, 4.6, 0xe76f51);
  db.addContainer(18, 2.0, -57, 10.2, 4.2, 4.8, 0x457b9d);
  db.addContainer(18, 6.2, -57, 10.2, 4.2, 4.8, 0xf4a261);
  db.addContainer(18, 10.4, -57, 6.8, 4.2, 4.4, 0xe63946);
  // 左侧货运栈区辅助集装箱
  db.addContainer(-28, 2.0, -52, 8.8, 4.2, 4.4, 0x457b9d);
  db.addContainer(-28, 6.2, -52, 8.8, 4.2, 4.4, 0xffb703);

  // 码头街灯与补给堆
  db.addStreetLamp(-22, 2.0, -43, 6.2, 0xffd166);
  db.addStreetLamp(22, 2.0, -43, 6.2, 0xffd166);
  db.addCrateCluster(-8.5, 2.0, -42.8, 0x7f5539, 0x5c3e2a);
  db.addCrateCluster(8.2, 2.0, -42.8, 0x4c5c68, 0x36434d);

  // ========= 远景巨型货运巨轮 + 港城灯火建筑 + 红白灯塔 =========
  // 巨轮剪影
  vb.addStanding(-26, -0.5, -90, 56, 7.5, 13, 0x9b2226);
  vb.addStanding(-26, 7.0, -90, 58, 3.2, 13.4, 0x1d2d44);
  db.addBuilding(-44, 10.2, -90, 12, 12, 11, 0xeaf0f6, 0x2c3e50, { floors: 3, litChance: 0.78, winColor: 0xffe066 });
  db.addContainer(-22, 10.2, -90, 8.5, 3.6, 4.2, 0x2a9d8f);
  db.addContainer(-13, 10.2, -90, 8.5, 3.6, 4.2, 0xf4a261);
  // 右后方港务大楼与立体霓虹灯条
  db.addBuilding(22, 2.0, -82, 24, 22, 14, 0x283a52, 0x162233, { floors: 4, litChance: 0.65, winColor: 0x35d4ff, trimHex: 0x3d5575 });
  vb.addBox(22, 18.8, -74.8, 16, 1.1, 0.4, 0xff4d6d, { kind: 'emissive' });
  vb.addBox(22, 17.0, -74.8, 11, 0.8, 0.4, 0x35d4ff, { kind: 'emissive' });

  // 右侧红白海港灯塔
  vb.addStanding(40, -0.5, -74, 6.2, 8.0, 6.2, 0xe9ecef);
  vb.addStanding(40, 7.5, -74, 5.2, 7.0, 5.2, 0xd62828);
  vb.addStanding(40, 14.5, -74, 4.2, 7.0, 4.2, 0xe9ecef);
  vb.addStanding(40, 21.5, -74, 4.8, 3.0, 4.8, 0x1d232c, { kind: 'metal' });
  vb.addBox(40, 23.0, -74, 3.2, 2.2, 3.2, 0xffe599, { kind: 'emissive' });
  vb.addStanding(40, 24.5, -74, 5.2, 1.5, 5.2, 0xd62828);

  // ========= 巨型桁架龙门吊架 =========
  for (const gx of [-9.5, 9.5]) {
    vb.addStanding(gx - 0.9, 2.0, -50, 0.8, 18.6, 0.8, 0xf4a261, { kind: 'metal', collide: true });
    vb.addStanding(gx + 0.9, 2.0, -50, 0.8, 18.6, 0.8, 0xf4a261, { kind: 'metal', collide: true });
    for (let s = 1; s < 5; s++) {
      vb.addBox(gx, 2.0 + s * 3.6, -50, 2.4, 0.4, 1.6, 0xe76f51, { kind: 'metal' });
    }
  }
  vb.addStanding(0, 19.8, -50, 24.5, 1.8, 2.6, 0xe9c46a, { kind: 'metal', collide: true });

  // 悬挂的瓦楞绯红集装箱
  const hangingGroup = new THREE.Group();
  hangingGroup.position.set(0, 14.5, -50);
  const cCable = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.8, 0.28), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  cCable.position.y = 2.8;
  const cBox = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 3.4), new THREE.MeshPhongMaterial({ color: 0xd62828, shininess: 72 }));
  const cBand = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.35, 3.55), new THREE.MeshPhongMaterial({ color: 0x8f1818 }));
  hangingGroup.add(cCable, cBox, cBand);
  group.add(hangingGroup);

  const craneHook = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  craneHook.position.set(0, 16.5, -50);
  group.add(craneHook);

  let craneFalling = false;
  let craneVel = 0;
  let craneLanded = false;
  const craneHazard: HazardEntity = {
    id: 'harbor-crane',
    kind: 'crane-cable',
    label: '龙门吊钢缆扣环',
    mesh: craneHook,
    collider: new THREE.Box3(),
    hitRadius: 0.92,
    active: true,
    trigger: (_pt, ctx) => {
      craneHazard.active = false;
      craneHook.visible = false;
      cCable.visible = false;
      craneFalling = true;
      ctx.playSfx('snap', 1.15);
      ctx.spawnBurst(craneHook.position, 0xffd166, 20, 8, 0.16);
      ctx.onBanner('钢缆断裂', '悬空集装箱垂直坠落！');
      return { triggered: true, label: '集装箱坠落', forceKillCam: true, killCamFocus: new THREE.Vector3(0, 4.0, -50) };
    },
  };
  hazards.push(craneHazard);

  // ========= 机关 B：总配电箱 + 锚定灯座的探照灯 =========
  const powerBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 2.3, 1.25),
    new THREE.MeshPhongMaterial({ color: 0x35d4ff, emissive: 0x0b4b66, emissiveIntensity: 0.65 })
  );
  powerBox.position.set(-11.8, 3.2, -45.5);
  const pLight = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 1.38), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  powerBox.add(pLight);
  group.add(powerBox);

  const lampPivot = new THREE.Group();
  lampPivot.position.set(-9.5, 20.6, -49);
  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), new THREE.MeshPhongMaterial({ color: 0x3b4856, shininess: 75 }));
  const lampLens = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 1.2), new THREE.MeshBasicMaterial({ color: 0xffe599 }));
  lampLens.position.y = -0.62;
  const searchBeam = new THREE.Mesh(
    new THREE.ConeGeometry(4.4, 21, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffd97d,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  searchBeam.position.y = -11.0;
  lampPivot.add(lampHousing, lampLens, searchBeam);
  group.add(lampPivot);

  let powerOn = true;
  const powerHazard: HazardEntity = {
    id: 'harbor-power',
    kind: 'power-box',
    label: '港口总配电箱',
    mesh: powerBox,
    collider: new THREE.Box3(),
    hitRadius: 1.3,
    active: true,
    trigger: (_pt, ctx) => {
      powerHazard.active = false;
      powerOn = false;
      searchBeam.visible = false;
      (lampLens.material as THREE.MeshBasicMaterial).color.setHex(0x2a313a);
      (powerBox.material as THREE.MeshPhongMaterial).color.setHex(0x2b2d42);
      (powerBox.material as THREE.MeshPhongMaterial).emissiveIntensity = 0;
      pLight.visible = false;
      ctx.playSfx('explosion', 0.95);
      ctx.spawnBurst(powerBox.position, 0x35d4ff, 26, 10, 0.18);
      ctx.spawnSmoke(powerBox.position, 0x263238, 12, 1.5, 2.0);
      ctx.onBanner('全港断电', '探照灯熄灭！反狙击手锁定速度大幅下降');
      return { triggered: true, label: '配电箱短路', forceKillCam: true, killCamFocus: powerBox.position.clone() };
    },
  };
  hazards.push(powerHazard);

  // ========= 机关 C：油桶堆 =========
  const oilBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 1.65, 12),
    new THREE.MeshPhongMaterial({ color: 0xff3b30, shininess: 75 })
  );
  oilBarrel.position.set(11.6, 2.85, -46.5);
  group.add(oilBarrel);

  const barrelHazard: HazardEntity = {
    id: 'harbor-oil',
    kind: 'barrel',
    label: '码头油桶爆炸',
    mesh: oilBarrel,
    collider: new THREE.Box3(),
    hitRadius: 1.0,
    active: true,
    trigger: (_pt, ctx) => {
      barrelHazard.active = false;
      oilBarrel.visible = false;
      const p = oilBarrel.position.clone();
      ctx.playSfx('explosion', 1.2);
      ctx.spawnBurst(p, 0xff7b29, 38, 14, 0.25);
      ctx.spawnSmoke(p, 0x2c2827, 20, 2.0, 2.5);
      ctx.spawnRing(p, new THREE.Vector3(0, 1, 0), 0xff4757, 6.2);
      for (const e of ctx.enemies) {
        if (e.alive && e.root.position.distanceTo(p) < 7.2) {
          ctx.onAccidentKill(e, '油桶连环爆破意外', p);
        }
      }
      return { triggered: true, label: '油桶连环爆', forceKillCam: true, killCamFocus: p };
    },
  };
  hazards.push(barrelHazard);

  // 4 名敌人
  const boss = createVoxelEnemy({
    id: 'harbor-boss',
    name: '走私头目',
    role: 'target',
    required: true,
    coatColor: 0xf4f1de,
    pantsColor: 0x22223b,
    hatColor: 0x1d3557,
    hatKind: 'tophat',
    accentColor: 0xff4757,
    waypoints: [new THREE.Vector3(-2.8, 2.0, -49.5), new THREE.Vector3(2.8, 2.0, -50.2)],
    speed: 1.5,
  });
  const harborMaster = createVoxelEnemy({
    id: 'harbor-master',
    name: '港务主管',
    role: 'target',
    required: true,
    coatColor: 0xff9f1c,
    pantsColor: 0x1b263b,
    hatColor: 0x1b263b,
    hatKind: 'officer',
    accentColor: 0xff4757,
    waypoints: [new THREE.Vector3(10.0, 2.0, -45.8), new THREE.Vector3(13.2, 2.0, -47.2)],
    speed: 1.35,
  });
  const sniper1 = createVoxelEnemy({
    id: 'harbor-sniper-1',
    name: '左塔反狙击手',
    role: 'sniper',
    required: true,
    coatColor: 0x2c4257,
    pantsColor: 0x141d26,
    hatColor: 0x141d26,
    hatKind: 'visor',
    accentColor: 0xffaa00,
    waypoints: [new THREE.Vector3(-15.5, 10.4, -56.5)],
    facingYaw: 0.28,
  });
  const sniper2 = createVoxelEnemy({
    id: 'harbor-sniper-2',
    name: '高吊反狙击手',
    role: 'sniper',
    required: true,
    coatColor: 0x3b2d4a,
    pantsColor: 0x16131c,
    hatColor: 0x16131c,
    hatKind: 'visor',
    accentColor: 0xffaa00,
    waypoints: [new THREE.Vector3(17.5, 14.6, -55.8)],
    facingYaw: -0.32,
  });
  enemies.push(boss, harborMaster, sniper1, sniper2);
  group.add(boss.root, harborMaster.root, sniper1.root, sniper2.root);
  if (sniper1.laserLine) group.add(sniper1.laserLine);
  if (sniper2.laserLine) group.add(sniper2.laserLine);

  group.add(vb.build(maxAnisotropy));

  const tmpOrigin = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  return {
    meta: HARBOR_META,
    group,
    enemies,
    hazards,
    colliders: vb.colliders,
    update(dt: number, elapsed: number, ctx: LevelRuntimeContext) {
      if (powerOn) {
        lampPivot.rotation.z = Math.sin(elapsed * 0.75) * 0.42;
      }
      if (craneFalling && !craneLanded) {
        craneVel += 26 * dt;
        hangingGroup.position.y -= craneVel * dt;
        if (hangingGroup.position.y <= 3.6) {
          hangingGroup.position.y = 3.6;
          craneLanded = true;
          const p = hangingGroup.position.clone();
          ctx.playSfx('explosion', 1.2);
          ctx.spawnBurst(p, 0xd62828, 30, 11, 0.25);
          ctx.spawnSmoke(p, 0x808080, 16, 2.0, 2.2);
          for (const e of ctx.enemies) {
            if (e.alive && e.root.position.distanceTo(p) < 5.5) {
              ctx.onAccidentKill(e, '悬空集装箱砸落意外', p);
            }
          }
        }
      }

      for (const s of [sniper1, sniper2]) {
        if (!s.alive || !s.laserLine) continue;
        s.getWorldHeadCenter(tmpOrigin);
        const sweep = Math.sin(elapsed * (powerOn ? 0.9 : 0.45) + s.phase);
        tmpTarget.copy(ctx.playerHeadPos);
        tmpTarget.x += sweep * (powerOn ? 1.8 : 4.6);
        tmpTarget.y -= 0.15;

        const attr = s.laserLine.geometry.attributes.position as THREE.BufferAttribute;
        attr.setXYZ(0, tmpOrigin.x, tmpOrigin.y, tmpOrigin.z);
        attr.setXYZ(1, tmpTarget.x, tmpTarget.y, tmpTarget.z);
        attr.needsUpdate = true;

        const locked = Math.abs(sweep) < 0.22;
        s.sniperCharge = THREE.MathUtils.clamp(
          (s.sniperCharge ?? 0) + dt * (locked ? (powerOn ? 0.42 : 0.18) : -0.35),
          0,
          1
        );
        const lMat = s.laserLine.material as THREE.LineBasicMaterial;
        lMat.opacity = 0.42 + s.sniperCharge * 0.58;
        lMat.color.setHex(s.sniperCharge > 0.72 ? 0xffffff : 0xff2a3a);

        if (s.sniperCharge >= 1.0) {
          s.sniperCharge = 0;
          ctx.playSfx('shot', 0.6, 1.35);
          ctx.onAlert(`遭到 ${s.name} 反击！`);
          ctx.onPlayerDamaged(18);
        }
      }
    },
    getStatusText() {
      return powerOn ? '注意红激光反狙击手 · 射爆左蓝配电箱断电' : '探照灯已断电 · 断缆坠箱 / 引爆油桶';
    },
    dispose() {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
