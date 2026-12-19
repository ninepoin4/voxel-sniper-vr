import type * as THREE from 'three';

export type QualityPreset = 'balanced' | 'sharp' | 'ultra';
export type KillCamMode = 'holo' | 'cinema' | 'off';
export type AssistMode = 'normal' | 'sim' | 'arcade';

export interface GameSettings {
  quality: QualityPreset;
  killCamMode: KillCamMode;
  assistMode: AssistMode;
}

export const QUALITY_CONFIG: Record<
  QualityPreset,
  {
    label: string;
    vrScale: number;
    foveation: number;
    scopeRes: number;
    killCamW: number;
    killCamH: number;
    maxDpr: number;
  }
> = {
  balanced: {
    label: '均衡 1.00×',
    vrScale: 1.0,
    foveation: 0.5,
    scopeRes: 768,
    killCamW: 720,
    killCamH: 405,
    maxDpr: 1.5,
  },
  sharp: {
    label: '锐利 1.18×',
    vrScale: 1.18,
    foveation: 0.35,
    scopeRes: 1024,
    killCamW: 960,
    killCamH: 540,
    maxDpr: 2.0,
  },
  ultra: {
    label: '极致 1.32×',
    vrScale: 1.32,
    foveation: 0.2,
    scopeRes: 1280,
    killCamW: 1024,
    killCamH: 576,
    maxDpr: 2.5,
  },
};

export type HitZone = 'head' | 'heart' | 'body' | 'limb' | 'hazard' | 'glass' | 'wall';

export interface HazardEntity {
  id: string;
  kind:
    | 'bell-rope'
    | 'chandelier-rope'
    | 'glass-pane'
    | 'spore-tank'
    | 'counterweight'
    | 'snow-bank'
    | 'power-box'
    | 'barrel'
    | 'crane-cable'
    | 'steam-valve'
    | 'fuel-car';
  label: string;
  mesh: THREE.Object3D;
  collider: THREE.Box3;
  active: boolean;
  hitRadius?: number;
  trigger: (impactPoint: THREE.Vector3, ctx: LevelRuntimeContext) => HazardTriggerResult;
}

export interface HazardTriggerResult {
  triggered: boolean;
  label: string;
  forceKillCam?: boolean;
  accentColor?: number;
  killCamFocus?: THREE.Vector3;
}

export interface EnemyTarget {
  id: string;
  name: string;
  role: 'target' | 'guard' | 'sniper';
  required: boolean;
  alive: boolean;
  alerted: boolean;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  xrayGroup: THREE.Group;
  heartMesh: THREE.Mesh;
  skinMeshes: THREE.Mesh[];
  markerMesh?: THREE.Mesh;
  laserLine?: THREE.Line;
  sniperCharge?: number;
  // 世界碰撞盒参数（相对于 root.position）
  speed: number;
  phase: number;
  waypoints: THREE.Vector3[];
  patrolIndex: number;
  waitTimer: number;
  facingYaw: number;
  hiddenBySmoke?: boolean;
  attachedTo?: THREE.Object3D;
  localOffset?: THREE.Vector3;
  // 倒地/击飞物理
  ragdollVel?: THREE.Vector3;
  ragdollRot?: THREE.Vector3;
  deathTimer: number;
  getWorldHeadCenter: (out: THREE.Vector3) => THREE.Vector3;
  getWorldHeartCenter: (out: THREE.Vector3) => THREE.Vector3;
  setXrayVisible: (on: boolean) => void;
  setSkinOpacity: (alpha: number) => void;
  kill: (zone: HitZone, reason: string, dir: THREE.Vector3) => void;
}

export interface LevelRuntimeContext {
  scene: THREE.Scene;
  enemies: EnemyTarget[];
  hazards: HazardEntity[];
  colliders: THREE.Box3[];
  soundMaskLevel: number; // 0~1，>0.55 时开火不惊动敌人
  wind: THREE.Vector3;
  playerHeadPos: THREE.Vector3;
  spawnBurst: (pos: THREE.Vector3, color: number, count: number, speed: number, size?: number) => void;
  spawnSmoke: (pos: THREE.Vector3, color: number, count: number, scale?: number, life?: number) => void;
  spawnRing: (pos: THREE.Vector3, dir: THREE.Vector3, color: number, scale?: number) => void;
  playSfx: (name: string, volume?: number, pitch?: number) => void;
  onAccidentKill: (enemy: EnemyTarget, reason: string, pos: THREE.Vector3) => void;
  onAlert: (msg: string) => void;
  onBanner: (tag: string, detail: string) => void;
  onPlayerDamaged: (amount: number) => void;
}

export interface LevelMeta {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  gimmick: string;
  skyColor: number;
  horizonColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  playerSpawn: THREE.Vector3;
  playerYaw: number;
  baseWind: THREE.Vector3;
  accentColor: number;
}

export interface BuiltLevel {
  meta: LevelMeta;
  group: THREE.Group;
  enemies: EnemyTarget[];
  hazards: HazardEntity[];
  colliders: THREE.Box3[];
  /** 可选动态玻璃/掩体：返回是否阻挡 */
  update: (dt: number, elapsed: number, ctx: LevelRuntimeContext) => void;
  dispose: () => void;
  /** 本关专属状态摘要 */
  getStatusText: () => string;
}

export interface LevelScoreStats {
  levelId: string;
  levelName: string;
  rank: 'S' | 'A' | 'B' | 'C';
  score: number;
  shotsFired: number;
  hits: number;
  headshots: number;
  accidents: number;
  maskedShots: number;
  maxDistance: number;
  elapsedSec: number;
}

export interface ShotOutcome {
  hitType: HitZone | 'miss';
  enemy?: EnemyTarget;
  hazard?: HazardEntity;
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  label: string;
  masked: boolean;
}
