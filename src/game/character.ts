import * as THREE from 'three';
import { createBlobShadow } from '../engine/voxel';
import type { EnemyTarget, HitZone } from '../engine/types';

export interface CharacterStyle {
  id: string;
  name: string;
  role: 'target' | 'guard' | 'sniper';
  required: boolean;
  coatColor: number;
  pantsColor: number;
  skinColor?: number;
  hatColor?: number;
  hatKind?: 'helmet' | 'officer' | 'tophat' | 'hood' | 'visor';
  accentColor?: number;
  waypoints: THREE.Vector3[];
  speed?: number;
  phase?: number;
  facingYaw?: number;
  attachedTo?: THREE.Object3D;
  localOffset?: THREE.Vector3;
}

/**
 * 构建方块/像素风格角色：
 * - 外皮：锐利色块 + 头盔/帽饰 + 服装配色，远距离剪影极其清晰
 * - 内核：隐藏的 X-Ray 骨骼（颅骨、脊柱、肋骨、骨盆、跃动红心），子弹时间激活时瞬间高亮
 */
export function createVoxelEnemy(style: CharacterStyle): EnemyTarget {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinHex = style.skinColor ?? 0xf1c29b;
  const accentHex = style.accentColor ?? (style.role === 'target' ? 0xff4757 : 0x35d4ff);

  const skinMeshes: THREE.Mesh[] = [];
  const makePart = (w: number, h: number, d: number, color: number, px = 0, py = 0, pz = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshLambertMaterial({ color });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    skinMeshes.push(m);
    return m;
  };

  // 双腿（枢轴在髋部 y=0.78）
  const leftLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.78, 0.24),
    new THREE.MeshLambertMaterial({ color: style.pantsColor })
  );
  leftLeg.geometry.translate(0, -0.39, 0);
  leftLeg.position.set(-0.14, 0.78, 0);
  skinMeshes.push(leftLeg);

  const rightLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.78, 0.24),
    new THREE.MeshLambertMaterial({ color: style.pantsColor })
  );
  rightLeg.geometry.translate(0, -0.39, 0);
  rightLeg.position.set(0.14, 0.78, 0);
  skinMeshes.push(rightLeg);

  // 躯干 + 军装腰带铜扣 + 双肩肩章 + 高对比领带/饰带
  const torsoMesh = makePart(0.54, 0.68, 0.30, style.coatColor, 0, 1.12, 0);
  const badge = makePart(0.14, 0.34, 0.32, accentHex, 0, 0.04, 0.01);
  const belt = makePart(0.56, 0.09, 0.32, 0x22262c, 0, -0.26, 0);
  const buckle = makePart(0.12, 0.11, 0.34, 0xffd166, 0, -0.26, 0.01);
  const shoulderL = makePart(0.18, 0.08, 0.32, accentHex, -0.22, 0.32, 0);
  const shoulderR = makePart(0.18, 0.08, 0.32, accentHex, 0.22, 0.32, 0);
  torsoMesh.add(badge, belt, buckle, shoulderL, shoulderR);

  // 战靴细节
  const bootL = makePart(0.24, 0.16, 0.29, 0x1a1d22, 0, -0.72, 0.03);
  const bootR = makePart(0.24, 0.16, 0.29, 0x1a1d22, 0, -0.72, 0.03);
  leftLeg.add(bootL);
  rightLeg.add(bootR);

  // 双臂
  const leftArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.62, 0.18),
    new THREE.MeshLambertMaterial({ color: style.coatColor })
  );
  leftArm.geometry.translate(0, -0.26, 0);
  leftArm.position.set(-0.37, 1.4, 0);
  skinMeshes.push(leftArm);

  const rightArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.62, 0.18),
    new THREE.MeshLambertMaterial({ color: style.coatColor })
  );
  rightArm.geometry.translate(0, -0.26, 0);
  rightArm.position.set(0.37, 1.4, 0);
  skinMeshes.push(rightArm);

  // 目标头顶小手掌细节
  const handL = makePart(0.16, 0.14, 0.16, skinHex, 0, -0.52, 0);
  const handR = makePart(0.16, 0.14, 0.16, skinHex, 0, -0.52, 0);
  leftArm.add(handL);
  rightArm.add(handR);

  // 如果是反狙击手，给右手加一把带微光的步枪模型
  if (style.role === 'sniper') {
    const gun = makePart(0.08, 0.09, 0.95, 0x1e242b, 0, -0.26, 0.38);
    rightArm.add(gun);
    rightArm.rotation.x = -1.35;
  }

  // 头部 + 像素双眼
  const headMesh = makePart(0.42, 0.42, 0.42, skinHex, 0, 1.70, 0);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x14181f });
  const eyeGeo = new THREE.BoxGeometry(0.07, 0.06, 0.04);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.1, 0.02, 0.21);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.1, 0.02, 0.21);
  headMesh.add(eyeL, eyeR);

  // 帽子 / 头盔造型区分目标身份
  const hatColor = style.hatColor ?? (style.role === 'target' ? 0x22222c : 0x3b4856);
  if (style.hatKind === 'officer') {
    const cap = makePart(0.48, 0.14, 0.52, hatColor, 0, 0.22, 0.03);
    const band = makePart(0.49, 0.05, 0.53, accentHex, 0, 0.18, 0.02);
    headMesh.add(cap, band);
  } else if (style.hatKind === 'tophat') {
    const brim = makePart(0.62, 0.05, 0.62, hatColor, 0, 0.21, 0);
    const top = makePart(0.40, 0.32, 0.40, hatColor, 0, 0.38, 0);
    const ribbon = makePart(0.42, 0.07, 0.42, accentHex, 0, 0.26, 0);
    headMesh.add(brim, top, ribbon);
  } else if (style.hatKind === 'visor') {
    const helm = makePart(0.46, 0.22, 0.46, hatColor, 0, 0.14, 0);
    const visor = makePart(0.40, 0.1, 0.08, 0xff3b30, 0, 0.02, 0.22);
    headMesh.add(helm, visor);
  } else if (style.hatKind === 'hood') {
    const hood = makePart(0.5, 0.48, 0.48, hatColor, 0, 0.04, -0.02);
    headMesh.add(hood);
  } else {
    const helm = makePart(0.48, 0.2, 0.48, hatColor, 0, 0.17, 0);
    headMesh.add(helm);
  }

  // 接触阴影
  const shadow = createBlobShadow(0.52);
  root.add(shadow);

  bodyGroup.add(leftLeg, rightLeg, torsoMesh, leftArm, rightArm, headMesh);

  // ========= 内部 X-Ray 透视骨骼与红心 =========
  const xrayGroup = new THREE.Group();
  xrayGroup.visible = false;
  const boneMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    depthTest: true,
  });
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), boneMat);
  skull.position.set(0, 1.70, 0);
  // 眼窝黑点
  const sockGeo = new THREE.BoxGeometry(0.06, 0.06, 0.05);
  const sockMat = new THREE.MeshBasicMaterial({ color: 0x051821 });
  const sockL = new THREE.Mesh(sockGeo, sockMat);
  sockL.position.set(-0.07, 0.02, 0.14);
  const sockR = new THREE.Mesh(sockGeo, sockMat);
  sockR.position.set(0.07, 0.02, 0.14);
  skull.add(sockL, sockR);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.09), boneMat);
  spine.position.set(0, 1.2, -0.03);

  const ribs = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.36 - i * 0.03, 0.055, 0.18), boneMat);
    rib.position.set(0, 1.38 - i * 0.11, 0.02);
    ribs.add(rib);
  }
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.18), boneMat);
  pelvis.position.set(0, 0.80, 0);

  const legBoneL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), boneMat);
  legBoneL.position.set(-0.14, 0.42, 0);
  const legBoneR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), boneMat);
  legBoneR.position.set(0.14, 0.42, 0);

  const heartMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
  const heartMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), heartMat);
  heartMesh.position.set(0.04, 1.22, 0.04);

  xrayGroup.add(skull, spine, ribs, pelvis, legBoneL, legBoneR, heartMesh);
  bodyGroup.add(xrayGroup);

  // ========= 远距目标菱形标记（仅主目标与反狙击手显示） =========
  let markerMesh: THREE.Mesh | undefined;
  if (style.required || style.role === 'sniper') {
    const mGeo = new THREE.OctahedronGeometry(0.22, 0);
    const mMat = new THREE.MeshBasicMaterial({
      color: style.role === 'sniper' ? 0xffaa00 : 0xff3b30,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
    });
    markerMesh = new THREE.Mesh(mGeo, mMat);
    markerMesh.position.set(0, 2.55, 0);
    root.add(markerMesh);
  }

  // ========= 反狙击手红激光指示线 =========
  let laserLine: THREE.Line | undefined;
  if (style.role === 'sniper') {
    const lGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.6, 0),
      new THREE.Vector3(0, 1.6, 10),
    ]);
    const lMat = new THREE.LineBasicMaterial({
      color: 0xff2a3a,
      transparent: true,
      opacity: 0.75,
    });
    laserLine = new THREE.Line(lGeo, lMat);
    laserLine.frustumCulled = false;
  }

  // 初始位置
  const firstPos = style.waypoints[0] ?? new THREE.Vector3();
  if (style.attachedTo && style.localOffset) {
    style.attachedTo.add(root);
    root.position.copy(style.localOffset);
  } else {
    root.position.copy(firstPos);
  }
  const initYaw = style.facingYaw ?? 0;
  root.rotation.y = initYaw;

  const tmpHead = new THREE.Vector3();
  const tmpHeart = new THREE.Vector3();

  const enemy: EnemyTarget = {
    id: style.id,
    name: style.name,
    role: style.role,
    required: style.required,
    alive: true,
    alerted: false,
    root,
    bodyGroup,
    headMesh,
    torsoMesh,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    xrayGroup,
    heartMesh,
    skinMeshes,
    markerMesh,
    laserLine,
    sniperCharge: 0,
    speed: style.speed ?? 1.8,
    phase: style.phase ?? Math.random() * Math.PI * 2,
    waypoints: style.waypoints.map((p) => p.clone()),
    patrolIndex: 0,
    waitTimer: 0,
    facingYaw: initYaw,
    attachedTo: style.attachedTo,
    localOffset: style.localOffset?.clone(),
    deathTimer: 0,
    getWorldHeadCenter(out: THREE.Vector3) {
      headMesh.getWorldPosition(out);
      return out;
    },
    getWorldHeartCenter(out: THREE.Vector3) {
      heartMesh.getWorldPosition(out);
      return out;
    },
    setXrayVisible(on: boolean) {
      xrayGroup.visible = on;
    },
    setSkinOpacity(alpha: number) {
      for (const m of skinMeshes) {
        const mat = m.material as THREE.MeshLambertMaterial;
        if (alpha < 0.99) {
          mat.transparent = true;
          mat.opacity = alpha;
          mat.depthWrite = false;
          mat.color.setHex(0x13425c);
        } else {
          // 这里不覆盖原色，只由死亡/特写前调用
          mat.transparent = false;
          mat.opacity = 1;
          mat.depthWrite = true;
        }
      }
    },
    kill(_zone: HitZone, _reason: string, dir: THREE.Vector3) {
      if (!enemy.alive) return;
      enemy.alive = false;
      if (markerMesh) markerMesh.visible = false;
      if (laserLine) laserLine.visible = false;
      shadow.visible = false;
      enemy.ragdollVel = dir.clone().normalize().multiplyScalar(5.5);
      enemy.ragdollVel.y = 3.2;
      enemy.ragdollRot = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 4
      );
      enemy.deathTimer = 0;
    },
  };

  // 保存初始世界参考点（用于快速检测）
  void tmpHead;
  void tmpHeart;
  return enemy;
}

/** 更新像素人巡逻、四肢摆动、菱形标记呼吸及倒地翻滚 */
export function updateEnemies(enemies: EnemyTarget[], dt: number, elapsed: number): void {
  const targetPos = new THREE.Vector3();
  for (const e of enemies) {
    if (!e.alive) {
      e.deathTimer += dt;
      if (e.deathTimer < 1.35 && e.ragdollVel && e.ragdollRot) {
        e.ragdollVel.y -= 14 * dt;
        e.bodyGroup.position.addScaledVector(e.ragdollVel, dt * 0.25);
        if (e.bodyGroup.position.y < -0.55) {
          e.bodyGroup.position.y = -0.55;
          e.ragdollVel.y = 0;
          e.ragdollVel.x *= 0.6;
          e.ragdollVel.z *= 0.6;
        }
        e.bodyGroup.rotation.x += e.ragdollRot.x * dt * 1.4;
        e.bodyGroup.rotation.z += e.ragdollRot.z * dt * 1.2;
      }
      continue;
    }

    // 心脏搏动（X-Ray 开启时极具视觉张力）
    if (e.xrayGroup.visible) {
      const pulse = 1 + Math.sin(elapsed * 16) * 0.24;
      e.heartMesh.scale.setScalar(pulse);
    }

    // 菱形目标标记上下浮动
    if (e.markerMesh) {
      e.markerMesh.position.y = 2.55 + Math.sin(elapsed * 3.2 + e.phase) * 0.14;
      e.markerMesh.rotation.y = elapsed * 2.1 + e.phase;
    }

    // 挂载在移动载具（缆车/火车）上的敌人只做微动姿态
    if (e.attachedTo) {
      e.bodyGroup.position.y = Math.sin(elapsed * 2.5 + e.phase) * 0.025;
      continue;
    }

    // 巡逻路线逻辑
    if (e.waypoints.length >= 2) {
      if (e.waitTimer > 0) {
        e.waitTimer -= dt;
        e.leftLeg.rotation.x *= 0.85;
        e.rightLeg.rotation.x *= 0.85;
        e.leftArm.rotation.x *= 0.85;
        if (e.role !== 'sniper') e.rightArm.rotation.x *= 0.85;
        continue;
      }
      targetPos.copy(e.waypoints[e.patrolIndex]);
      const dx = targetPos.x - e.root.position.x;
      const dz = targetPos.z - e.root.position.z;
      const dist = Math.hypot(dx, dz);
      const spd = e.alerted ? e.speed * 1.65 : e.speed;
      if (dist < 0.18) {
        e.patrolIndex = (e.patrolIndex + 1) % e.waypoints.length;
        e.waitTimer = 0.8 + (Math.sin(e.phase + e.patrolIndex) * 0.5 + 0.5) * 1.4;
      } else {
        const step = Math.min(dist, spd * dt);
        e.root.position.x += (dx / dist) * step;
        e.root.position.z += (dz / dist) * step;
        const desiredYaw = Math.atan2(dx, dz);
        e.root.rotation.y = desiredYaw;
        const swing = Math.sin(elapsed * (e.alerted ? 12 : 7.5) + e.phase) * 0.58;
        e.leftLeg.rotation.x = swing;
        e.rightLeg.rotation.x = -swing;
        e.leftArm.rotation.x = -swing * 0.7;
        if (e.role !== 'sniper') e.rightArm.rotation.x = swing * 0.7;
      }
    } else {
      // 静止站岗轻微呼吸
      e.bodyGroup.position.y = Math.sin(elapsed * 2.0 + e.phase) * 0.02;
    }
  }
}
