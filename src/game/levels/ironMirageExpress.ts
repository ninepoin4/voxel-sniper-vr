import * as THREE from 'three';
import { VoxelBatch, VoxelDetailBuilder, createGradientSky } from '../../engine/voxel';
import type { BuiltLevel, EnemyTarget, HazardEntity, LevelMeta, LevelRuntimeContext } from '../../engine/types';
import { createVoxelEnemy } from '../character';

export const EXPRESS_META: LevelMeta = {
  id: 'iron-mirage-express',
  index: 4,
  name: '沙漠火车劫案',
  subtitle: '疾驰追逐 · 蒸汽逼出 · 车厢脱节',
  gimmick: '铁轨与峡谷高速后掠而平台稳如磐石！射破蒸汽阀逼出目标，打爆尾油罐，穿透指挥窗双杀。',
  skyColor: 0x2473b8,
  horizonColor: 0xf7ce94,
  fogColor: 0xe6b87d,
  fogNear: 78,
  fogFar: 250,
  playerSpawn: new THREE.Vector3(0, 5.2, 0),
  playerYaw: 0,
  baseWind: new THREE.Vector3(3.4, 0, 0),
  accentColor: 0xff6b35,
};

export function buildIronMirageExpress(maxAnisotropy: number): BuiltLevel {
  const group = new THREE.Group();
  const vb = new VoxelBatch();
  const db = new VoxelDetailBuilder(vb);
  const hazards: HazardEntity[] = [];
  const enemies: EnemyTarget[] = [];

  group.add(createGradientSky(EXPRESS_META.skyColor, EXPRESS_META.horizonColor, new THREE.Vector3(0.55, 0.45, -0.7), 0xfff0b3));
  group.add(new THREE.HemisphereLight(0xfff0d1, 0x9c603e, 1.32));
  const sun = new THREE.DirectionalLight(0xfff4d6, 1.48);
  sun.position.set(36, 46, 36);
  group.add(sun);

  db.addCloud(-44, 48, -112, 2.5, 0xfff4e0);
  db.addCloud(34, 44, -124, 2.2, 0xffeacc);

  // 玩家伴行装甲狙击平台（钢制栏杆 + 沙漠补给）
  vb.addStanding(0, 0, 0.5, 11.4, 5.2, 6, 0x4b423b, { collide: true, kind: 'metal' });
  db.addBalustrade(-5.3, -2.2, 5.3, -2.2, 5.2, 0.8, 0x7a573e, 1.0);
  db.addCrateCluster(-4.1, 5.2, -0.9, 0x9e6a45, 0x7a4f31);

  // 广袤荒漠地面 + 碎石路基 + 双轨
  vb.addStanding(0, -1, -65, 300, 1.0, 240, 0xcf8f59);
  vb.addStanding(0, 0, -40, 260, 0.48, 8.2, 0x7d5a44);
  vb.addStanding(0, 0.48, -42.2, 260, 0.35, 0.42, 0x3a3d42, { kind: 'metal' });
  vb.addStanding(0, 0.48, -37.8, 260, 0.35, 0.42, 0x3a3d42, { kind: 'metal' });

  // ========= 高速向后掠过的枕木 + 电线杆 + 阶梯红岩峡谷 + 仙人掌 =========
  const tiesGroup = new THREE.Group();
  const tiesMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.68, 0.25, 6.6),
    new THREE.MeshLambertMaterial({ color: 0x4a3225 }),
    42
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 42; i++) {
    dummy.position.set(-74 + i * 3.6, 0.52, -40);
    dummy.updateMatrix();
    tiesMesh.setMatrixAt(i, dummy.matrix);
  }
  tiesGroup.add(tiesMesh);
  group.add(tiesGroup);

  const mesaList: THREE.Group[] = [];
  const mesaColors = [0xb8623e, 0x9e5134, 0xcf754a];
  for (let i = 0; i < 10; i++) {
    const mg = new THREE.Group();
    const h = 15 + (i % 4) * 7;
    const w = 13 + (i % 3) * 4;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.65, 9), new THREE.MeshLambertMaterial({ color: mesaColors[i % 3] }));
    base.position.y = h * 0.325;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.35, 7.6), new THREE.MeshLambertMaterial({ color: 0xd47d52 }));
    cap.position.y = h * 0.825;
    mg.add(base, cap);
    // 偶尔在岩台前伴生一棵仙人掌
    if (i % 2 === 0) {
      const cMat = new THREE.MeshLambertMaterial({ color: 0x3b8c54 });
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.7, 3.6, 0.7), cMat);
      stem.position.set(w * 0.65, 1.8, 22);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.6), cMat);
      arm.position.set(w * 0.65 + 0.8, 2.2, 22);
      mg.add(stem, arm);
    }
    mg.position.set(-96 + i * 20, 0, -76 - (i % 3) * 14);
    group.add(mg);
    mesaList.push(mg);
  }

  // ========= 疾驰精致重型蒸汽装甲专列（带旋转动轮！） =========
  const trainRoot = new THREE.Group();
  trainRoot.position.set(0, 0.85, -40);
  group.add(trainRoot);

  const ironMat = new THREE.MeshPhongMaterial({ color: 0x2a313b, shininess: 78 });
  const redTrimMat = new THREE.MeshPhongMaterial({ color: 0xc1121f, shininess: 70 });
  const brassMat = new THREE.MeshPhongMaterial({ color: 0xe6b450, shininess: 98, specular: 0xfff0c2 });
  const wheelMat = new THREE.MeshPhongMaterial({ color: 0x3d4652, shininess: 80 });
  const wheels: THREE.Mesh[] = [];
  const addWheelSet = (parent: THREE.Group, xs: number[], r = 0.82) => {
    for (const wx of xs) {
      const geo = new THREE.CylinderGeometry(r, r, 0.36, 12);
      geo.rotateX(Math.PI / 2);
      const w = new THREE.Mesh(geo, wheelMat);
      w.position.set(wx, r - 0.1, 1.98);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(r * 1.6, 0.22, 0.42), redTrimMat);
      w.add(rim);
      parent.add(w);
      wheels.push(w);
    }
  };

  // -- 车头 --
  const loco = new THREE.Group();
  loco.position.set(19, 0, 0);
  const boiler = new THREE.Mesh(new THREE.BoxGeometry(10.6, 4.2, 3.8), ironMat);
  boiler.position.set(0.8, 3.2, 0);
  for (const bx of [-2.0, 0.6, 3.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.35, 3.95), brassMat);
    band.position.set(bx, 3.2, 0);
    loco.add(band);
  }
  const cab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.5, 4.2), redTrimMat);
  cab.position.set(-4.2, 3.95, 0);
  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 4.32), new THREE.MeshBasicMaterial({ color: 0xffe8a3 }));
  cabWin.position.set(-4.2, 5.0, 0);
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.62, 2.9, 10), ironMat);
  chimney.position.set(4.5, 6.2, 0);
  const cowCatcher = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.8), redTrimMat);
  cowCatcher.position.set(6.6, 1.8, 0);
  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 1.1), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  headlight.position.set(6.2, 3.8, 0);
  addWheelSet(loco, [-4.0, -1.2, 1.8, 4.4], 0.96);
  loco.add(boiler, cab, cabWin, chimney, cowCatcher, headlight);
  trainRoot.add(loco);

  // -- 前段货车/炮车 --
  const frontCar = new THREE.Group();
  frontCar.position.set(6.5, 0, 0);
  const fcBase = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.65, 4.1), ironMat);
  fcBase.position.y = 1.65;
  const fcShield = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 0.55), ironMat);
  fcShield.position.set(1.5, 3.6, 1.72);
  addWheelSet(frontCar, [-3.8, 3.8], 0.78);
  frontCar.add(fcBase, fcShield);
  trainRoot.add(frontCar);

  // -- 中央豪华装甲指挥车 --
  const cmdCar = new THREE.Group();
  cmdCar.position.set(-6.0, 0, 0);
  const ccFloor = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.65, 4.2), ironMat);
  ccFloor.position.y = 1.65;
  const ccLower = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.6, 4.05), redTrimMat);
  ccLower.position.y = 2.95;
  const ccGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(11.75, 0.24, 4.18), brassMat);
  ccGoldTrim.position.y = 3.7;
  const ccRoof = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.85, 4.35), ironMat);
  ccRoof.position.y = 6.2;
  const ccBack = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.8, 0.5), new THREE.MeshLambertMaterial({ color: 0xe8d9c5 }));
  ccBack.position.set(0, 4.7, -1.75);
  for (const px of [-5.4, 0, 5.4]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.8, 0.58), ironMat);
    pillar.position.set(px, 4.7, 1.75);
    cmdCar.add(pillar);
  }
  addWheelSet(cmdCar, [-4.0, 4.0], 0.78);
  cmdCar.add(ccFloor, ccLower, ccGoldTrim, ccRoof, ccBack);
  trainRoot.add(cmdCar);

  const cmdGlassL = new THREE.Mesh(
    new THREE.BoxGeometry(4.7, 2.35, 0.16),
    new THREE.MeshPhongMaterial({ color: 0xa8f0ff, transparent: true, opacity: 0.30, depthWrite: false })
  );
  cmdGlassL.position.set(-2.7, 4.7, 1.82);
  const cmdGlassR = cmdGlassL.clone();
  cmdGlassR.position.x = 2.7;
  cmdCar.add(cmdGlassL, cmdGlassR);

  // -- 车尾燃料罐车 --
  const rearCar = new THREE.Group();
  rearCar.position.set(-19.0, 0, 0);
  const rcFloor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 1.65, 4.1), ironMat);
  rcFloor.position.y = 1.65;
  const rcTank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 7.2, 14),
    new THREE.MeshPhongMaterial({ color: 0xd62828, shininess: 90 })
  );
  rcTank.rotation.z = Math.PI / 2;
  rcTank.position.set(0, 3.65, 0);
  const rcStripe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.18, 3.18), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  rcStripe.position.set(0, 3.65, 0);
  addWheelSet(rearCar, [-3.8, 3.8], 0.78);
  rearCar.add(rcFloor, rcTank, rcStripe);
  trainRoot.add(rearCar);

  // ========= 机关 A：前车高压蒸汽阀（配铜管底座！） =========
  const valvePipe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.4, 0.45), brassMat);
  valvePipe.position.set(3.8, 3.05, 2.15);
  frontCar.add(valvePipe);
  const steamValve = new THREE.Mesh(new THREE.OctahedronGeometry(0.84, 0), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  steamValve.position.set(3.8, 4.05, 2.15);
  frontCar.add(steamValve);

  let steamActive = false;
  let guardFlushed = false;
  const steamHazard: HazardEntity = {
    id: 'express-steam',
    kind: 'steam-valve',
    label: '高压蒸汽管道阀',
    mesh: steamValve,
    collider: new THREE.Box3(),
    hitRadius: 1.0,
    active: true,
    trigger: (_pt, ctx) => {
      steamHazard.active = false;
      steamActive = true;
      guardFlushed = true;
      const wp = new THREE.Vector3();
      steamValve.getWorldPosition(wp);
      ctx.playSfx('steam', 1.25);
      ctx.spawnBurst(wp, 0xffd166, 18, 7, 0.14);
      ctx.spawnSmoke(wp, 0xf2f7fc, 22, 1.8, 2.6);
      ctx.onBanner('蒸汽喷涌', '装甲护卫长被迫走出掩体！');
      return { triggered: true, label: '蒸汽管道爆裂', forceKillCam: true, killCamFocus: wp };
    },
  };
  hazards.push(steamHazard);

  [cmdGlassL, cmdGlassR].forEach((gMesh, i) => {
    const hz: HazardEntity = {
      id: `express-glass-${i}`,
      kind: 'glass-pane',
      label: '装甲车窗碎裂穿透',
      mesh: gMesh,
      collider: new THREE.Box3(),
      hitRadius: 1.5,
      active: true,
      trigger: (pt, ctx) => {
        hz.active = false;
        gMesh.visible = false;
        ctx.playSfx('glass', 1.0);
        ctx.spawnBurst(pt, 0xc2f5ff, 20, 9, 0.16);
        return { triggered: true, label: '击穿装甲窗' };
      },
    };
    hazards.push(hz);
  });

  let rearDetached = false;
  let rearDetachOffset = 0;
  const fuelHazard: HazardEntity = {
    id: 'express-fuel',
    kind: 'fuel-car',
    label: '车尾液化油罐',
    mesh: rcTank,
    collider: new THREE.Box3(),
    hitRadius: 1.9,
    active: true,
    trigger: (_pt, ctx) => {
      fuelHazard.active = false;
      rearDetached = true;
      const wp = new THREE.Vector3();
      rcTank.getWorldPosition(wp);
      ctx.playSfx('explosion', 1.3);
      ctx.spawnBurst(wp, 0xff5a1f, 44, 14, 0.28);
      ctx.spawnSmoke(wp, 0x2b2624, 24, 2.5, 3.0);
      ctx.spawnRing(wp, new THREE.Vector3(0, 1, 0), 0xff9f2e, 7.5);
      ctx.onBanner('油罐爆轰', '尾节车厢脱节！铁道炮手被摧毁');
      for (const e of ctx.enemies) {
        const ep = new THREE.Vector3();
        e.root.getWorldPosition(ep);
        if (e.alive && ep.distanceTo(wp) < 6.5) {
          ctx.onAccidentKill(e, '油罐车厢爆破意外', wp);
        }
      }
      return { triggered: true, label: '列车油罐爆破', forceKillCam: true, killCamFocus: wp };
    },
  };
  hazards.push(fuelHazard);

  const vanguard = createVoxelEnemy({
    id: 'exp-vanguard',
    name: '装甲护卫长',
    role: 'target',
    required: true,
    coatColor: 0x3a404c,
    pantsColor: 0x1e222b,
    hatColor: 0x22262e,
    hatKind: 'helmet',
    accentColor: 0xffd166,
    waypoints: [new THREE.Vector3(0, 0, 0)],
    attachedTo: frontCar,
    localOffset: new THREE.Vector3(1.5, 2.45, 0.0),
    facingYaw: 0,
  });
  const marshal = createVoxelEnemy({
    id: 'exp-marshal',
    name: '沙漠铁帅',
    role: 'target',
    required: true,
    coatColor: 0x9b1c28,
    pantsColor: 0x1b1f27,
    hatColor: 0x1b1f27,
    hatKind: 'officer',
    accentColor: 0xffd166,
    waypoints: [new THREE.Vector3(0, 0, 0)],
    attachedTo: cmdCar,
    localOffset: new THREE.Vector3(-2.7, 3.65, 0.0),
    facingYaw: 0,
  });
  const cipher = createVoxelEnemy({
    id: 'exp-cipher',
    name: '密码官',
    role: 'target',
    required: true,
    coatColor: 0x2b3a67,
    pantsColor: 0x1b2033,
    hatColor: 0xf4f1de,
    hatKind: 'tophat',
    accentColor: 0x35d4ff,
    waypoints: [new THREE.Vector3(0, 0, 0)],
    attachedTo: cmdCar,
    localOffset: new THREE.Vector3(2.7, 3.65, 0.0),
    facingYaw: 0,
  });
  const gunner = createVoxelEnemy({
    id: 'exp-gunner',
    name: '铁道炮手',
    role: 'target',
    required: true,
    coatColor: 0x6b4423,
    pantsColor: 0x2f251f,
    hatColor: 0x4b3320,
    hatKind: 'visor',
    accentColor: 0xff6b35,
    waypoints: [new THREE.Vector3(0, 0, 0)],
    attachedTo: rearCar,
    localOffset: new THREE.Vector3(4.2, 2.45, 0.35),
    facingYaw: 0,
  });
  enemies.push(vanguard, marshal, cipher, gunner);

  group.add(vb.build(maxAnisotropy));

  let smokeTimer = 0;

  return {
    meta: EXPRESS_META,
    group,
    enemies,
    hazards,
    colliders: vb.colliders,
    update(dt: number, elapsed: number, ctx: LevelRuntimeContext) {
      tiesGroup.position.x = -((elapsed * 26) % 3.6);
      for (const m of mesaList) {
        m.position.x -= dt * 20;
        if (m.position.x < -104) m.position.x += 200;
      }
      for (const w of wheels) {
        w.rotation.z -= dt * 12;
      }

      trainRoot.position.y = 0.85 + Math.sin(elapsed * 14) * 0.08 + Math.sin(elapsed * 29) * 0.03;
      smokeTimer += dt;
      if (smokeTimer > 0.2) {
        smokeTimer = 0;
        const cp = new THREE.Vector3();
        chimney.getWorldPosition(cp);
        cp.y += 1.7;
        ctx.spawnSmoke(cp, 0xf2f4f7, 2, 1.45, 1.9);
      }
      if (guardFlushed && vanguard.alive) {
        vanguard.root.position.x = THREE.MathUtils.lerp(vanguard.root.position.x, -2.2, dt * 2.2);
      }
      if (steamActive) {
        const vp = new THREE.Vector3();
        steamValve.getWorldPosition(vp);
        if (Math.random() < 0.25) ctx.spawnSmoke(vp, 0xffffff, 1, 1.1, 1.2);
      }
      if (rearDetached) {
        rearDetachOffset = Math.min(24, rearDetachOffset + dt * 4.5);
        rearCar.position.x = -19.0 - rearDetachOffset;
        rearCar.rotation.z = Math.sin(elapsed * 12) * 0.025;
      }

      cmdGlassL.updateMatrixWorld(true);
      cmdGlassR.updateMatrixWorld(true);
    },
    getStatusText() {
      return fuelHazard.active ? '射破前车蒸汽阀 / 打爆尾油罐 / 穿碎指挥窗' : '尾车已脱节！肃清剩余车厢目标';
    },
    dispose() {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
    },
  };
}
