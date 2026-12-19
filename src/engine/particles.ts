import * as THREE from 'three';

interface CubeParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  rotVel: THREE.Vector3;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
  isSmoke: boolean;
}

interface RingParticle {
  active: boolean;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  maxScale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

/** 全 InstancedMesh 粒子与体素碎片池：开火、爆头、爆炸零 GC 顿挫，总计 3 DrawCall */
export class ParticlePool {
  public readonly group = new THREE.Group();

  private debrisMesh: THREE.InstancedMesh;
  private debrisData: CubeParticle[] = [];
  private debrisCursor = 0;
  private readonly maxDebris = 280;

  private smokeMesh: THREE.InstancedMesh;
  private smokeData: CubeParticle[] = [];
  private smokeCursor = 0;
  private readonly maxSmoke = 120;

  private ringMesh: THREE.InstancedMesh;
  private ringData: RingParticle[] = [];
  private ringCursor = 0;
  private readonly maxRings = 48;

  private dummy = new THREE.Object3D();
  private zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private upAxis = new THREE.Vector3(0, 0, 1);

  constructor() {
    const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
    const debrisMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.debrisMesh = new THREE.InstancedMesh(cubeGeo, debrisMat, this.maxDebris);
    this.debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debrisMesh.frustumCulled = false;

    const smokeGeo = new THREE.BoxGeometry(1, 1, 1);
    const smokeMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, this.maxSmoke);
    this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.smokeMesh.frustumCulled = false;

    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 20);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, this.maxRings);
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ringMesh.frustumCulled = false;

    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.maxDebris; i++) {
      this.debrisMesh.setMatrixAt(i, this.zeroMatrix);
      this.debrisMesh.setColorAt(i, white);
      this.debrisData.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        size: 0.1,
        life: 0,
        maxLife: 1,
        gravity: 16,
        color: new THREE.Color(),
        isSmoke: false,
      });
    }
    for (let i = 0; i < this.maxSmoke; i++) {
      this.smokeMesh.setMatrixAt(i, this.zeroMatrix);
      this.smokeMesh.setColorAt(i, white);
      this.smokeData.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        size: 0.4,
        life: 0,
        maxLife: 1,
        gravity: -1.5,
        color: new THREE.Color(),
        isSmoke: true,
      });
    }
    for (let i = 0; i < this.maxRings; i++) {
      this.ringMesh.setMatrixAt(i, this.zeroMatrix);
      this.ringMesh.setColorAt(i, white);
      this.ringData.push({
        active: false,
        pos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        scale: 0.1,
        maxScale: 1,
        life: 0,
        maxLife: 0.4,
        color: new THREE.Color(),
      });
    }

    this.group.add(this.debrisMesh, this.smokeMesh, this.ringMesh);
  }

  spawnBurst(pos: THREE.Vector3, colorHex: number, count: number, speed: number, size = 0.14): void {
    for (let i = 0; i < count; i++) {
      const p = this.debrisData[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % this.maxDebris;
      p.active = true;
      p.pos.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.78;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vel.set(
        Math.cos(theta) * Math.sin(phi) * spd,
        Math.abs(Math.cos(phi)) * spd + speed * 0.25,
        Math.sin(theta) * Math.sin(phi) * spd
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      p.size = size * (0.6 + Math.random() * 0.8);
      p.maxLife = 0.7 + Math.random() * 1.1;
      p.life = p.maxLife;
      p.gravity = 16;
      p.color.setHex(colorHex);
      this.debrisMesh.setColorAt(
        (this.debrisCursor + this.maxDebris - 1) % this.maxDebris,
        p.color
      );
    }
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
  }

  spawnSmoke(pos: THREE.Vector3, colorHex: number, count: number, scale = 0.65, life = 1.4): void {
    for (let i = 0; i < count; i++) {
      const idx = this.smokeCursor;
      const p = this.smokeData[idx];
      this.smokeCursor = (this.smokeCursor + 1) % this.maxSmoke;
      p.active = true;
      p.pos.set(
        pos.x + (Math.random() - 0.5) * scale,
        pos.y + (Math.random() - 0.5) * scale * 0.6,
        pos.z + (Math.random() - 0.5) * scale
      );
      p.vel.set(
        (Math.random() - 0.5) * 2.2,
        1.2 + Math.random() * 2.1,
        (Math.random() - 0.5) * 2.2
      );
      p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.rotVel.set((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.5);
      p.size = scale * (0.65 + Math.random() * 0.75);
      p.maxLife = life * (0.75 + Math.random() * 0.55);
      p.life = p.maxLife;
      p.gravity = -0.8;
      p.color.setHex(colorHex);
      this.smokeMesh.setColorAt(idx, p.color);
    }
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;
  }

  spawnRing(pos: THREE.Vector3, dir: THREE.Vector3, colorHex: number, maxScale = 1.4): void {
    const idx = this.ringCursor;
    const r = this.ringData[idx];
    this.ringCursor = (this.ringCursor + 1) % this.maxRings;
    r.active = true;
    r.pos.copy(pos);
    const n = dir.clone().normalize();
    if (n.lengthSq() < 0.001) n.set(0, 0, 1);
    r.quat.setFromUnitVectors(this.upAxis, n);
    r.scale = 0.06;
    r.maxScale = maxScale;
    r.maxLife = 0.36;
    r.life = r.maxLife;
    r.color.setHex(colorHex);
    this.ringMesh.setColorAt(idx, r.color);
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < this.maxDebris; i++) {
      this.debrisData[i].active = false;
      this.debrisMesh.setMatrixAt(i, this.zeroMatrix);
    }
    for (let i = 0; i < this.maxSmoke; i++) {
      this.smokeData[i].active = false;
      this.smokeMesh.setMatrixAt(i, this.zeroMatrix);
    }
    for (let i = 0; i < this.maxRings; i++) {
      this.ringData[i].active = false;
      this.ringMesh.setMatrixAt(i, this.zeroMatrix);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.ringMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number): void {
    let debrisDirty = false;
    for (let i = 0; i < this.maxDebris; i++) {
      const p = this.debrisData[i];
      if (!p.active) continue;
      debrisDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.debrisMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y *= -0.35;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
      }
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;
      const t = p.life / p.maxLife;
      const s = p.size * Math.min(1, t * 2.2);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.rot.x, p.rot.y, p.rot.z);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (debrisDirty) this.debrisMesh.instanceMatrix.needsUpdate = true;

    let smokeDirty = false;
    for (let i = 0; i < this.maxSmoke; i++) {
      const p = this.smokeData[i];
      if (!p.active) continue;
      smokeDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.smokeMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.pow(0.55, dt));
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      const t = 1 - p.life / p.maxLife;
      const s = p.size * (0.45 + t * 1.45) * (t > 0.72 ? (1 - t) / 0.28 : 1);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.rot.x, p.rot.y, 0);
      this.dummy.scale.setScalar(Math.max(0.001, s));
      this.dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (smokeDirty) this.smokeMesh.instanceMatrix.needsUpdate = true;

    let ringDirty = false;
    for (let i = 0; i < this.maxRings; i++) {
      const r = this.ringData[i];
      if (!r.active) continue;
      ringDirty = true;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        this.ringMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const s = r.scale + (r.maxScale - r.scale) * (1 - Math.pow(1 - t, 3));
      this.dummy.position.copy(r.pos);
      this.dummy.quaternion.copy(r.quat);
      this.dummy.scale.setScalar(s * (1 - t * 0.22));
      this.dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (ringDirty) this.ringMesh.instanceMatrix.needsUpdate = true;
  }
}
