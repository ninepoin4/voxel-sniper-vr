import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type VoxelMatKind = 'matte' | 'metal' | 'emissive' | 'glass';

interface BoxEntry {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  color: THREE.Color;
  aoBottom: number; // 0..1 底部微压暗系数
  faceShade: boolean;
  uvScale: number;
}

const FACES: Array<{
  dir: [number, number, number];
  shade: number;
  corners: Array<[number, number, number, number, number]>; // x,y,z in 0..1, u,v
}> = [
  {
    // +Y top
    dir: [0, 1, 0],
    shade: 1.06,
    corners: [
      [0, 1, 1, 0, 0],
      [1, 1, 1, 1, 0],
      [1, 1, 0, 1, 1],
      [0, 1, 0, 0, 1],
    ],
  },
  {
    // -Y bottom
    dir: [0, -1, 0],
    shade: 0.62,
    corners: [
      [0, 0, 0, 0, 0],
      [1, 0, 0, 1, 0],
      [1, 0, 1, 1, 1],
      [0, 0, 1, 0, 1],
    ],
  },
  {
    // +X right
    dir: [1, 0, 0],
    shade: 0.92,
    corners: [
      [1, 0, 1, 0, 0],
      [1, 0, 0, 1, 0],
      [1, 1, 0, 1, 1],
      [1, 1, 1, 0, 1],
    ],
  },
  {
    // -X left
    dir: [-1, 0, 0],
    shade: 0.82,
    corners: [
      [0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0],
      [0, 1, 1, 1, 1],
      [0, 1, 0, 0, 1],
    ],
  },
  {
    // +Z front
    dir: [0, 0, 1],
    shade: 0.96,
    corners: [
      [0, 0, 1, 0, 0],
      [1, 0, 1, 1, 0],
      [1, 1, 1, 1, 1],
      [0, 1, 1, 0, 1],
    ],
  },
  {
    // -Z back
    dir: [0, 0, -1],
    shade: 0.76,
    corners: [
      [1, 0, 0, 0, 0],
      [0, 0, 0, 1, 0],
      [0, 1, 0, 1, 1],
      [1, 1, 0, 0, 1],
    ],
  },
];

let cachedGridTex: THREE.CanvasTexture | null = null;
let cachedMetalTex: THREE.CanvasTexture | null = null;

/** 生成锐利像素砖格微纹理：近看 crisp 体素边缘，远看 mipmap 防闪烁 */
export function getVoxelGridTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  if (cachedGridTex) return cachedGridTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, size, size);

  // 像素微颗粒与浅缝隙
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const n = ((x * 37 + y * 17) % 11) - 5;
      const v = 242 + n * 1.4;
      ctx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.09)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(3, size - 3);
  ctx.lineTo(3, 3);
  ctx.lineTo(size - 3, 3);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGridTex = tex;
  return tex;
}

export function getMetalTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  if (cachedMetalTex) return cachedMetalTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ebebeb';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, size, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(4, 4, 4, 4);
  ctx.fillRect(size - 8, 4, 4, 4);
  ctx.fillRect(4, size - 8, 4, 4);
  ctx.fillRect(size - 8, size - 8, 4, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMetalTex = tex;
  return tex;
}

/** 静态体素几何合批器：把成百上千个方块压缩进 <= 4 个 DrawCall */
export class VoxelBatch {
  private buckets: Record<VoxelMatKind, BoxEntry[]> = {
    matte: [],
    metal: [],
    emissive: [],
    glass: [],
  };
  public colliders: THREE.Box3[] = [];
  private tmpColor = new THREE.Color();

  /** 以中心点 (cx, cy, cz) 与尺寸 (w, h, d) 添加方块 */
  addBox(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    colorHex: number,
    opts?: {
      kind?: VoxelMatKind;
      collide?: boolean;
      aoBottom?: number;
      faceShade?: boolean;
      uvScale?: number;
    }
  ): THREE.Box3 {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const hd = d * 0.5;
    const minX = cx - hw;
    const maxX = cx + hw;
    const minY = cy - hh;
    const maxY = cy + hh;
    const minZ = cz - hd;
    const maxZ = cz + hd;
    const kind = opts?.kind ?? 'matte';
    const c = this.tmpColor.setHex(colorHex).clone();

    this.buckets[kind].push({
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ,
      color: c,
      aoBottom: opts?.aoBottom ?? 0.84,
      faceShade: opts?.faceShade ?? kind !== 'emissive',
      uvScale: opts?.uvScale ?? 0.45,
    });

    const box = new THREE.Box3(
      new THREE.Vector3(minX, minY, minZ),
      new THREE.Vector3(maxX, maxY, maxZ)
    );
    if (opts?.collide) {
      this.colliders.push(box);
    }
    return box;
  }

  /** 以底面中心 (x, yBottom, z) 向上添加方块 */
  addStanding(
    x: number,
    yBottom: number,
    z: number,
    w: number,
    h: number,
    d: number,
    colorHex: number,
    opts?: {
      kind?: VoxelMatKind;
      collide?: boolean;
      aoBottom?: number;
      uvScale?: number;
    }
  ): THREE.Box3 {
    return this.addBox(x, yBottom + h * 0.5, z, w, h, d, colorHex, opts);
  }

  /** 在 (x, y, z) 生成一棵体素松树/乔木 */
  addTree(x: number, y: number, z: number, height: number, leafColor: number, trunkColor = 0x5d4037): void {
    const th = height * 0.36;
    this.addStanding(x, y, z, 0.55, th, 0.55, trunkColor, { aoBottom: 0.72 });
    const layers = 3;
    for (let i = 0; i < layers; i++) {
      const s = (height * 0.58) * (1 - i * 0.24);
      const lh = height * 0.28;
      this.addStanding(x, y + th + i * lh * 0.75 - 0.15, z, s, lh, s, leafColor, { aoBottom: 0.8 });
    }
  }

  build(maxAnisotropy = 4): THREE.Group {
    const group = new THREE.Group();
    const kinds: VoxelMatKind[] = ['matte', 'metal', 'emissive', 'glass'];

    for (const kind of kinds) {
      const list = this.buckets[kind];
      if (!list.length) continue;

      const vertexCount = list.length * 24;
      const indexCount = list.length * 36;
      const positions = new Float32Array(vertexCount * 3);
      const normals = new Float32Array(vertexCount * 3);
      const colors = new Float32Array(vertexCount * 3);
      const uvs = new Float32Array(vertexCount * 2);
      const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

      let vOff = 0;
      let iOff = 0;

      for (const b of list) {
        const sx = b.maxX - b.minX;
        const sy = b.maxY - b.minY;
        const sz = b.maxZ - b.minZ;

        for (const f of FACES) {
          const baseV = vOff;
          const [nx, ny, nz] = f.dir;
          const fShade = b.faceShade ? f.shade : 1.0;

          let faceW = sx;
          let faceH = sy;
          if (Math.abs(ny) > 0.5) {
            faceW = sx;
            faceH = sz;
          } else if (Math.abs(nx) > 0.5) {
            faceW = sz;
            faceH = sy;
          }

          for (let ci = 0; ci < 4; ci++) {
            const [ux, uy, uz, u, v] = f.corners[ci];
            const px = ux ? b.maxX : b.minX;
            const py = uy ? b.maxY : b.minY;
            const pz = uz ? b.maxZ : b.minZ;

            positions[vOff * 3] = px;
            positions[vOff * 3 + 1] = py;
            positions[vOff * 3 + 2] = pz;

            normals[vOff * 3] = nx;
            normals[vOff * 3 + 1] = ny;
            normals[vOff * 3 + 2] = nz;

            // 烘培顶点底部微 AO，增强立体与体素层次感
            const ao = b.faceShade ? (uy ? 1.0 : b.aoBottom) : 1.0;
            const k = fShade * ao;
            colors[vOff * 3] = Math.min(1, b.color.r * k);
            colors[vOff * 3 + 1] = Math.min(1, b.color.g * k);
            colors[vOff * 3 + 2] = Math.min(1, b.color.b * k);

            uvs[vOff * 2] = u * Math.max(1, Math.round(faceW * b.uvScale));
            uvs[vOff * 2 + 1] = v * Math.max(1, Math.round(faceH * b.uvScale));
            vOff++;
          }

          indices[iOff++] = baseV;
          indices[iOff++] = baseV + 1;
          indices[iOff++] = baseV + 2;
          indices[iOff++] = baseV;
          indices[iOff++] = baseV + 2;
          indices[iOff++] = baseV + 3;
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      geo.computeBoundingSphere();

      let mat: THREE.Material;
      if (kind === 'matte') {
        mat = new THREE.MeshLambertMaterial({
          vertexColors: true,
          map: getVoxelGridTexture(maxAnisotropy),
        });
      } else if (kind === 'metal') {
        mat = new THREE.MeshPhongMaterial({
          vertexColors: true,
          map: getMetalTexture(maxAnisotropy),
          shininess: 68,
          specular: 0x6b7788,
        });
      } else if (kind === 'emissive') {
        mat = new THREE.MeshBasicMaterial({
          vertexColors: true,
          toneMapped: false,
        });
      } else {
        mat = new THREE.MeshPhongMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.34,
          shininess: 96,
          specular: 0xffffff,
          depthWrite: false,
        });
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
    }

    return group;
  }
}

/** 创建干净锐利的渐变天空球（零贴图、零糊感、单 DrawCall） */
export function createGradientSky(topHex: number, horizonHex: number, sunDir?: THREE.Vector3, sunHex = 0xfff2cc): THREE.Mesh {
  const geo = new THREE.SphereGeometry(260, 20, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uSunDir: { value: (sunDir ?? new THREE.Vector3(0.4, 0.55, -0.7)).clone().normalize() },
      uSunColor: { value: new THREE.Color(sunHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
        float sunAmt = max(dot(normalize(vDir), uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 42.0) * 0.55;
        col += uSunColor * smoothstep(0.996, 0.999, sunAmt) * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/** 生成柔和的假接触阴影（Blob Shadow），完全替代昂贵的 ShadowMap */
let cachedShadowTex: THREE.CanvasTexture | null = null;
export function createBlobShadow(radius = 0.65): THREE.Mesh {
  if (!cachedShadowTex) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(0,0,0,0.48)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    cachedShadowTex = new THREE.CanvasTexture(canvas);
  }
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: cachedShadowTex,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.03;
  return mesh;
}

/** 颜色微抖动工具：让大面积砖墙/屋瓦/集装箱呈现丰富手工体素质感 */
export function jitterHex(baseHex: number, amount = 0.07, seed = 1): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  const r = (s - Math.floor(s)) * 2 - 1;
  const c = new THREE.Color(baseHex);
  c.offsetHSL(r * amount * 0.15, r * amount * 0.35, r * amount);
  return c.getHex();
}

/** 为 VoxelBatch 扩展精致建筑模组（全部静态合批，0 额外 DrawCall！） */
export class VoxelDetailBuilder {
  constructor(private vb: VoxelBatch) {}

  /** 带层叠砖缝起伏色阶、凸檐与暖/暗窗格的欧式体素建筑 */
  addBuilding(
    cx: number,
    yBase: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    wallHex: number,
    roofHex: number,
    opts?: {
      winColor?: number;
      litChance?: number;
      floors?: number;
      seed?: number;
      chimney?: boolean;
      awningHex?: number;
      trimHex?: number;
      sideWindows?: boolean;
    }
  ): void {
    const seed = opts?.seed ?? (cx * 13 + cz * 7);
    const trimHex = opts?.trimHex ?? jitterHex(wallHex, -0.14, seed + 1);
    const winHex = opts?.winColor ?? 0xffd166;
    const darkWinHex = 0x223042;
    const litChance = opts?.litChance ?? 0.45;
    const floors = opts?.floors ?? Math.max(2, Math.floor(h / 4.2));

    // 主墙体与底座石裙
    this.vb.addStanding(cx, yBase, cz, w, 1.4, d, jitterHex(trimHex, -0.06, seed), { aoBottom: 0.65 });
    this.vb.addStanding(cx, yBase + 1.4, cz, w, h - 1.4, d, wallHex, { aoBottom: 0.85, uvScale: 0.65 });

    // 四角石隅角柱（极大幅度提升建筑剪影高级感！）
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.vb.addStanding(
          cx + sx * (w * 0.5 - 0.15),
          yBase,
          cz + sz * (d * 0.5 - 0.15),
          0.75,
          h,
          0.75,
          trimHex,
          { aoBottom: 0.72 }
        );
      }
    }

    // 凸出檐口腰线
    this.vb.addStanding(cx, yBase + h - 0.55, cz, w + 0.9, 0.75, d + 0.9, trimHex, { aoBottom: 0.72 });

    // 正面 (+Z) 精致窗格（窗框 + 发光/暗玻璃 + 窗台）
    const cols = Math.max(2, Math.floor((w - 1.8) / 2.8));
    for (let fl = 0; fl < floors; fl++) {
      const wy = yBase + 2.3 + fl * ((h - 3.4) / floors);
      for (let col = 0; col < cols; col++) {
        const wx = cx - ((cols - 1) * 0.5) * 2.4 + col * 2.4;
        const hash = Math.abs(Math.sin(seed + fl * 17.3 + col * 41.7));
        const isLit = hash < litChance;
        // 窗框底板
        this.vb.addBox(wx, wy, cz + d * 0.5 + 0.08, 1.38, 1.95, 0.24, trimHex);
        // 窗玻璃
        this.vb.addBox(
          wx,
          wy,
          cz + d * 0.5 + 0.18,
          1.02,
          1.55,
          0.12,
          isLit ? winHex : darkWinHex,
          { kind: isLit ? 'emissive' : 'matte' }
        );
        // 十字窗棂
        this.vb.addBox(wx, wy, cz + d * 0.5 + 0.26, 0.12, 1.55, 0.08, trimHex);
        this.vb.addBox(wx, wy + 0.12, cz + d * 0.5 + 0.26, 1.04, 0.12, 0.08, trimHex);
        // 窗台石板
        this.vb.addBox(wx, wy - 1.04, cz + d * 0.5 + 0.28, 1.65, 0.22, 0.42, trimHex);
      }
    }

    // 可选：侧面 (±X) 也开亮灯窗格，消除近景街道两侧大平墙感
    if (opts?.sideWindows) {
      const sCols = Math.max(2, Math.floor((d - 2.0) / 3.0));
      for (const sx of [-1, 1]) {
        for (let fl = 0; fl < floors; fl++) {
          const wy = yBase + 2.3 + fl * ((h - 3.4) / floors);
          for (let col = 0; col < sCols; col++) {
            const wz = cz - ((sCols - 1) * 0.5) * 2.6 + col * 2.6;
            const hash = Math.abs(Math.sin(seed + sx * 9 + fl * 23.1 + col * 19.7));
            const isLit = hash < litChance;
            this.vb.addBox(cx + sx * (w * 0.5 + 0.08), wy, wz, 0.22, 1.9, 1.32, trimHex);
            this.vb.addBox(
              cx + sx * (w * 0.5 + 0.17),
              wy,
              wz,
              0.12,
              1.5,
              0.98,
              isLit ? winHex : darkWinHex,
              { kind: isLit ? 'emissive' : 'matte' }
            );
            this.vb.addBox(cx + sx * (w * 0.5 + 0.25), wy, wz, 0.08, 1.5, 0.12, trimHex);
            this.vb.addBox(cx + sx * (w * 0.5 + 0.25), wy + 0.12, wz, 0.08, 0.12, 1.0, trimHex);
          }
        }
      }
    }

    // 层叠阶梯瓦屋顶 + 烟囱
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const shrink = i * 1.4;
      this.vb.addStanding(
        cx,
        yBase + h + 0.2 + i * 1.05,
        cz,
        Math.max(2, w + 1.0 - shrink),
        1.1,
        Math.max(2, d + 1.0 - shrink),
        jitterHex(roofHex, 0.05, seed + i * 3),
        { aoBottom: 0.78 }
      );
    }
    if (opts?.chimney) {
      this.vb.addStanding(cx + w * 0.28, yBase + h + 1.2, cz - d * 0.2, 1.25, 3.6, 1.25, 0x5f4339);
      this.vb.addStanding(cx + w * 0.28, yBase + h + 4.7, cz - d * 0.2, 1.65, 0.4, 1.65, 0x3b2c27);
    }
    if (opts?.awningHex !== undefined) {
      this.vb.addBox(cx, yBase + 2.6, cz + d * 0.5 + 0.85, w * 0.7, 0.28, 1.5, opts.awningHex);
    }
  }

  /** 带竖柱与扶手的真栏杆（替代挡视线的实心墙板！） */
  addBalustrade(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    yBase: number,
    height: number,
    colorHex: number,
    spacing = 0.85
  ): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const count = Math.max(2, Math.round(len / spacing));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      this.vb.addStanding(x1 + dx * t, yBase, z1 + dz * t, 0.18, height, 0.18, colorHex, { aoBottom: 0.74 });
    }
    // 扶手横梁与踢脚
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const isX = Math.abs(dx) >= Math.abs(dz);
    const bw = isX ? len + 0.24 : 0.28;
    const bd = isX ? 0.28 : len + 0.24;
    this.vb.addBox(cx, yBase + height + 0.08, cz, bw, 0.18, bd, jitterHex(colorHex, 0.06, cx + cz));
    this.vb.addBox(cx, yBase + 0.12, cz, bw, 0.22, bd, jitterHex(colorHex, -0.06, cx));
  }

  /** 经典罗马柱（柱础 + 柱身 + 柱头） */
  addPillar(x: number, yBase: number, z: number, height: number, width: number, colorHex: number): void {
    const trim = jitterHex(colorHex, 0.08, x + z);
    this.vb.addStanding(x, yBase, z, width * 1.32, 0.65, width * 1.32, trim, { aoBottom: 0.7 });
    this.vb.addStanding(x, yBase + 0.65, z, width, height - 1.3, width, colorHex, { aoBottom: 0.8 });
    this.vb.addStanding(x, yBase + height - 0.65, z, width * 1.36, 0.65, width * 1.36, trim, { aoBottom: 0.75 });
  }

  /** 体素拱门窗洞装饰 */
  addArchFrame(cx: number, yBase: number, cz: number, span: number, height: number, depth: number, colorHex: number): void {
    const pillarW = span * 0.18;
    this.vb.addStanding(cx - span * 0.5 + pillarW * 0.5, yBase, cz, pillarW, height * 0.72, depth, colorHex);
    this.vb.addStanding(cx + span * 0.5 - pillarW * 0.5, yBase, cz, pillarW, height * 0.72, depth, colorHex);
    // 阶梯拱券顶部
    for (let i = 0; i < 4; i++) {
      const f = i / 3;
      const y = yBase + height * 0.72 + i * (height * 0.075);
      const off = (span * 0.42) * (1 - f * 0.72);
      const segW = span * 0.24;
      this.vb.addBox(cx - off, y, cz, segW, height * 0.09, depth * 1.08, jitterHex(colorHex, 0.06, i));
      this.vb.addBox(cx + off, y, cz, segW, height * 0.09, depth * 1.08, jitterHex(colorHex, 0.06, i + 9));
    }
    this.vb.addBox(cx, yBase + height * 0.99, cz, span * 0.24, height * 0.14, depth * 1.2, 0xe8c170);
  }

  /** 经典体素路灯（带温暖光晕灯罩） */
  addStreetLamp(x: number, yBase: number, z: number, height = 4.6, glowHex = 0xffd166): void {
    this.vb.addStanding(x, yBase, z, 0.42, 0.5, 0.42, 0x2a313a, { kind: 'metal' });
    this.vb.addStanding(x, yBase + 0.5, z, 0.16, height - 0.8, 0.16, 0x222831, { kind: 'metal' });
    this.vb.addBox(x, yBase + height, z, 0.56, 0.62, 0.56, glowHex, { kind: 'emissive' });
    this.vb.addBox(x, yBase + height + 0.42, z, 0.72, 0.18, 0.72, 0x1d232c, { kind: 'metal' });
  }

  /** 立体堆叠体素云朵（蓬松多层轮廓，不死板） */
  addCloud(cx: number, cy: number, cz: number, scale = 1.0, tintHex = 0xfff5e8): void {
    this.vb.addBox(cx, cy - 0.55 * scale, cz, 5.2 * scale, 1.1 * scale, 2.8 * scale, jitterHex(tintHex, -0.04, cx), { aoBottom: 0.92 });
    this.vb.addBox(cx, cy, cz, 8.2 * scale, 1.5 * scale, 3.6 * scale, tintHex, { aoBottom: 0.94 });
    this.vb.addBox(cx - 1.7 * scale, cy + 1.0 * scale, cz + 0.3 * scale, 4.1 * scale, 1.3 * scale, 2.8 * scale, tintHex, { aoBottom: 0.96 });
    this.vb.addBox(cx + 1.9 * scale, cy + 0.8 * scale, cz - 0.2 * scale, 3.3 * scale, 1.1 * scale, 2.4 * scale, tintHex, { aoBottom: 0.96 });
    this.vb.addBox(cx - 0.6 * scale, cy + 1.8 * scale, cz + 0.1 * scale, 2.1 * scale, 0.9 * scale, 2.0 * scale, tintHex, { aoBottom: 0.98 });
  }

  /** 木箱与补给堆 */
  addCrateCluster(x: number, yBase: number, z: number, colorA = 0x9c6644, colorB = 0x7f5539): void {
    this.vb.addStanding(x, yBase, z, 1.2, 1.1, 1.2, colorA, { aoBottom: 0.7 });
    this.vb.addStanding(x + 1.25, yBase, z + 0.15, 0.95, 0.85, 0.95, colorB, { aoBottom: 0.7 });
    this.vb.addStanding(x + 0.1, yBase + 1.1, z - 0.05, 0.82, 0.75, 0.82, jitterHex(colorA, 0.08, x), { aoBottom: 0.75 });
  }

  /** 瓦楞波纹高精细集装箱（角件 + 条纹凹槽！） */
  addContainer(cx: number, yBase: number, cz: number, w: number, h: number, d: number, colorHex: number): void {
    const dark = jitterHex(colorHex, -0.14, cx + yBase);
    const light = jitterHex(colorHex, 0.08, cz);
    this.vb.addStanding(cx, yBase, cz, w, h, d, colorHex, { kind: 'metal', collide: true, aoBottom: 0.72 });
    // 上下钢框边沿
    this.vb.addBox(cx, yBase + 0.22, cz, w + 0.18, 0.42, d + 0.18, dark, { kind: 'metal' });
    this.vb.addBox(cx, yBase + h - 0.22, cz, w + 0.18, 0.42, d + 0.18, dark, { kind: 'metal' });
    // 正面竖向瓦楞凹凸筋
    const ribs = Math.floor(w / 0.85);
    for (let i = 0; i < ribs; i++) {
      const rx = cx - (w * 0.44) + (i / Math.max(1, ribs - 1)) * (w * 0.88);
      this.vb.addBox(rx, yBase + h * 0.5, cz + d * 0.5 + 0.07, 0.28, h - 0.7, 0.14, i % 2 === 0 ? light : dark, { kind: 'metal' });
    }
    // 亮色角件锁扣
    for (const sx of [-1, 1]) {
      this.vb.addBox(cx + sx * (w * 0.5 - 0.1), yBase + h - 0.18, cz + d * 0.5 + 0.1, 0.4, 0.4, 0.3, 0xe8edf2, { kind: 'metal' });
      this.vb.addBox(cx + sx * (w * 0.5 - 0.1), yBase + 0.18, cz + d * 0.5 + 0.1, 0.4, 0.4, 0.3, 0xe8edf2, { kind: 'metal' });
    }
  }

  /** 多层次体素松树（锯齿树冠 + 深浅双色针叶） */
  addPineTree(x: number, yBase: number, z: number, height: number, leafA = 0x1e5c4a, leafB = 0x2c7860): void {
    const trunkH = height * 0.28;
    this.vb.addStanding(x, yBase, z, 0.58, trunkH, 0.58, 0x5c3d2e, { aoBottom: 0.65 });
    const layers = 5;
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1);
      const w = height * (0.56 - t * 0.40);
      const lh = height * 0.19;
      this.vb.addStanding(x, yBase + trunkH + i * lh * 0.76 - 0.2, z, w, lh, w, i % 2 === 0 ? leafA : leafB, { aoBottom: 0.78 });
    }
  }
}

/** 创建带真正齿牙与辐条的动态 3D 黄铜齿轮 Group（内部几何合并为 1 个 DrawCall，PICO 4 极度省算力！） */
export function createDetailedGear(
  radius: number,
  teeth: number,
  thickness: number,
  colorHex: number
): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhongMaterial({ color: colorHex, shininess: 92, specular: 0xffe4a8 });
  const parts: THREE.BufferGeometry[] = [];
  const normalize = (geo: THREE.BufferGeometry): THREE.BufferGeometry => {
    const out = geo.index ? geo.toNonIndexed() : geo;
    if (!out.getAttribute('normal')) out.computeVertexNormals();
    // 统一删除 uv 以保证所有子几何体属性完全一致可 merge
    if (out.getAttribute('uv')) out.deleteAttribute('uv');
    return out;
  };

  const rim = new THREE.TorusGeometry(radius * 0.78, radius * 0.14, 6, teeth * 2);
  rim.scale(1, 1, thickness / (radius * 0.28));
  parts.push(normalize(rim));

  const hub = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, thickness * 1.35, 10);
  hub.rotateX(Math.PI / 2);
  parts.push(normalize(hub));

  const spokeCount = 6;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.BoxGeometry(radius * 1.48, radius * 0.14, thickness * 0.7);
    spoke.rotateZ(a);
    parts.push(normalize(spoke));
  }

  const toothW = (Math.PI * 2 * radius) / (teeth * 2.2);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const t = new THREE.BoxGeometry(toothW, radius * 0.28, thickness);
    t.rotateZ(a - Math.PI / 2);
    t.translate(Math.cos(a) * radius * 0.96, Math.sin(a) * radius * 0.96, 0);
    parts.push(normalize(t));
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (merged) {
    g.add(new THREE.Mesh(merged, mat));
  }
  return g;
}

/** 创建暖色丁达尔斜射体积光束（极低开销、无后处理糊感！） */
export function createGodRay(
  pos: THREE.Vector3,
  topR: number,
  bottomR: number,
  height: number,
  colorHex = 0xffdca2,
  opacity = 0.085
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(topR, bottomR, height, 10, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(pos);
  return m;
}

