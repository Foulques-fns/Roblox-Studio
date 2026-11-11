import { part, spawn, folder, model, hex, type PartOpts, pal, type Palette } from "@/lib/gen/builder";
import type { Hex, NodeSpec, Vec3 } from "@/lib/types";

/** Deterministic RNG (mulberry32) so builds are reproducible per project. */
export function rng(seedStr: string): () => number {
  let a = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    a ^= seedStr.charCodeAt(i);
    a = Math.imul(a, 16777619);
  }
  return function () {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const V = (x: number, y: number, z: number): Vec3 => [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100];

// ---------------------------------------------------------------------------
// Terrain / ground
// ---------------------------------------------------------------------------

export function ground(p: Palette, centerX: number, centerZ: number, size: number, opts: { name?: string; thickness?: number } = {}): NodeSpec {
  const th = opts.thickness ?? 2;
  return part({
    name: opts.name ?? "Ground",
    pos: V(centerX, -th / 2, centerZ),
    size: V(size, th, size),
    color: p.ground,
    material: p.groundMaterial,
  });
}

export function waterBasin(p: Palette, x: number, z: number, w: number, d: number): NodeSpec {
  return model("Lake", [
    part({ name: "Water", pos: V(x, 0.4, z), size: V(w, 1.2, d), color: p.water, material: "Glass", transparency: 0.35, canCollide: true }),
    part({ name: "Basin", pos: V(x, -1.6, z), size: V(w + 2, 4, d + 2), color: "3A4A5A", material: "Rock" }),
  ]);
}

/** Ring of large rock/sphere mountains around map edge. */
export function mountainRing(p: Palette, r: number, cx: number, cz: number, count: number, rand: () => number): NodeSpec {
  const parts: NodeSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + rand() * 0.3;
    const dist = r + rand() * 40;
    const h = 40 + rand() * 70;
    const w = 50 + rand() * 50;
    const x = cx + Math.cos(ang) * dist;
    const z = cz + Math.sin(ang) * dist;
    parts.push(part({
      name: "Mountain",
      pos: V(x, h * 0.18, z),
      size: V(w, h, w),
      color: p.rock,
      material: "Slate",
      shape: "Ball",
      rot: [0, Math.floor(rand() * 360), 0],
    }));
    parts.push(part({
      name: "SnowCap",
      pos: V(x, h * 0.18 + h / 2 - 4, z),
      size: V(w * 0.5, h * 0.3, w * 0.5),
      color: "F2F4F7",
      material: "Snow",
      shape: "Ball",
    }));
  }
  return model("Mountains", parts);
}

// ---------------------------------------------------------------------------
// Vegetation
// ---------------------------------------------------------------------------

export function tree(p: Palette, x: number, z: number, kind: "oak" | "pine" | "blobs", rand: () => number): NodeSpec {
  const s = 0.8 + rand() * 0.7;
  const trunkH = 7 * s;
  const children: NodeSpec[] = [
    part({ name: "Trunk", pos: V(x, trunkH / 2, z), size: V(1.6 * s, trunkH, 1.6 * s), color: p.trunk, material: "Wood" }),
  ];
  if (kind === "pine") {
    for (let i = 0; i < 3; i++) {
      const w = (9 - i * 2.4) * s;
      children.push(part({
        name: "Foliage" + i,
        pos: V(x, trunkH + i * 3.2 * s, z),
        size: V(w, 5 * s, w),
        color: p.foliage,
        material: p.foliageMaterial,
        mesh: { type: "Pyramid" },
      }));
    }
  } else {
    const blobs = kind === "blobs" ? 4 : 3;
    for (let i = 0; i < blobs; i++) {
      const bw = (7.5 - i * 1.2) * s;
      children.push(part({
        name: "Foliage" + i,
        pos: V(x + (rand() - 0.5) * 2.5, trunkH + 1.5 * s + i * 2.2 * s, z + (rand() - 0.5) * 2.5),
        size: V(bw, bw * 0.85, bw),
        color: p.foliage,
        material: p.foliageMaterial,
        shape: "Ball",
      }));
    }
  }
  return model("Tree", children);
}

export function bush(p: Palette, x: number, z: number, rand: () => number): NodeSpec {
  const s = 1.6 + rand() * 1.6;
  return part({ name: "Bush", pos: V(x, s * 0.4, z), size: V(s * 1.4, s * 0.9, s * 1.4), color: p.foliage, material: p.foliageMaterial, shape: "Ball" });
}

export function flowers(p: Palette, x: number, z: number, rand: () => number): NodeSpec[] {
  const cols = ["FF6FA5", "FFD94F", "FF8A5C", "C978FF", "FFFFFF"];
  const out: NodeSpec[] = [];
  for (let i = 0; i < 3; i++) {
    out.push(part({
      name: "Flower",
      pos: V(x + (rand() - 0.5) * 3, 0.9, z + (rand() - 0.5) * 3),
      size: V(0.5, 0.5, 0.5),
      color: cols[Math.floor(rand() * cols.length)],
      material: "Neon",
      shape: "Ball",
      canCollide: false,
    }));
  }
  return out;
}

/** Scatter vegetation around a ring avoiding a radius inner clearing. */
export function vegetation(p: Palette, cx: number, cz: number, inner: number, outer: number, count: number, rand: () => number, treeKind: "oak" | "pine" | "blobs" = "oak"): NodeSpec {
  const children: NodeSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = inner + rand() * (outer - inner);
    const x = cx + Math.cos(ang) * dist;
    const z = cz + Math.sin(ang) * dist;
    const roll = rand();
    if (roll < 0.5) children.push(tree(p, x, z, treeKind, rand));
    else if (roll < 0.8) children.push(bush(p, x, z, rand));
    else children.push(...flowers(p, x, z, rand));
  }
  return folder("Vegetation", children);
}

// ---------------------------------------------------------------------------
// Roads & paths
// ---------------------------------------------------------------------------

export interface RoadOpts { from: Vec3; to: Vec3; width?: number; markings?: boolean; curbs?: boolean }

export function road(p: Palette, o: RoadOpts): NodeSpec {
  const [x1, , z1] = o.from;
  const [x2, , z2] = o.to;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const w = o.width ?? 12;
  const yaw = (Math.atan2(dx, dz) * 180) / Math.PI; // rotate around Y so local Z follows direction
  const mid: Vec3 = V((x1 + x2) / 2, 0.11, (z1 + z2) / 2);
  const children: NodeSpec[] = [
    part({ name: "Asphalt", pos: mid, size: V(w, 0.22, len), color: p.secondary, material: "Asphalt", rot: [0, yaw, 0] }),
  ];
  if (o.markings !== false) {
    const dashes = Math.floor(len / 10);
    for (let i = 0; i < dashes; i++) {
      const t = (i + 0.5) / dashes;
      children.push(part({
        name: "LaneMark",
        pos: V(x1 + dx * t, 0.245, z1 + dz * t),
        size: V(0.6, 0.05, 4),
        color: "F7F3E3",
        material: "SmoothPlastic",
        rot: [0, yaw, 0],
        castShadow: false,
      }));
    }
  }
  if (o.curbs !== false) {
    for (const side of [-1, 1]) {
      children.push(part({
        name: "Curb",
        pos: V((x1 + x2) / 2 + Math.cos(yaw * Math.PI / 180) * side * (w / 2 + 0.6), 0.25, (z1 + z2) / 2 - Math.sin(yaw * Math.PI / 180) * side * (w / 2 + 0.6)),
        size: V(1.2, 0.5, len),
        color: p.path,
        material: "Concrete",
        rot: [0, yaw, 0],
      }));
    }
  }
  return model("Road", children);
}

// ---------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  name: string;
  yaw?: number; // 0/90/180/270 for door orientation
  sign?: string;
  interior?: boolean;
}

function windowGrid(p: Palette, spec: BuildingSpec, wallY: number, wallH: number): NodeSpec[] {
  const out: NodeSpec[] = [];
  const yawRad = ((spec.yaw ?? 0) * Math.PI) / 180;
  const rot: Vec3 = [0, spec.yaw ?? 0, 0];
  const place = (lx: number, ly: number, lz: number): Vec3 => {
    const c = Math.cos(yawRad);
    const s = Math.sin(yawRad);
    return [Math.round((spec.x + lx * c + lz * s) * 100) / 100, ly, Math.round((spec.z - lx * s + lz * c) * 100) / 100];
  };
  // windows on +Z and -Z faces (local space)
  const cols = Math.max(2, Math.floor(spec.w / 6));
  for (let f = 0; f < spec.floors; f++) {
    const wy = wallY + f * wallH + wallH * 0.55;
    for (let c = 0; c < cols; c++) {
      const wx = -spec.w / 2 + (c + 0.5) * (spec.w / cols);
      for (const side of [1, -1]) {
        const wp = place(wx, wy, (side * spec.d) / 2 + side * 0.06);
        out.push(part({
          name: "Window",
          pos: wp,
          size: V(3.2, 3.6, 0.25),
          color: "BEE3F8",
          material: "Glass",
          transparency: 0.25,
          rot,
        }));
        // sill
        out.push(part({ name: "Sill", pos: place(wx, wy - 2.05, (side * spec.d) / 2 + side * 0.35), size: V(3.8, 0.5, 0.9), color: "F5F0E4", material: "Concrete", rot }));
      }
    }
  }
  return out;
}

export function building(p: Palette, spec: BuildingSpec): NodeSpec {
  const floorH = 9;
  const totalH = spec.floors * floorH;
  const wallT = 1;
  const baseY = 0.5;
  const yaw = spec.yaw ?? 0;
  const rot: Vec3 = [0, yaw, 0];
  const children: NodeSpec[] = [];

  // Foundation + main walls (4 slabs + corner columns for definition)
  children.push(part({ name: "Foundation", pos: V(spec.x, 0.25, spec.z), size: V(spec.w + 2, 0.5, spec.d + 2), color: p.path, material: "Concrete", rot }));
  const cy = baseY + totalH / 2;
  children.push(part({ name: "WallN", pos: V(spec.x, cy, spec.z - spec.d / 2 + wallT / 2), size: V(spec.w, totalH, wallT), color: p.wall, material: p.wallMaterial, rot }));
  children.push(part({ name: "WallS", pos: V(spec.x, cy, spec.z + spec.d / 2 - wallT / 2), size: V(spec.w, totalH, wallT), color: p.wall, material: p.wallMaterial, rot }));
  children.push(part({ name: "WallW", pos: V(spec.x - spec.w / 2 + wallT / 2, cy, spec.z), size: V(wallT, totalH, spec.d - wallT * 2), color: p.wall, material: p.wallMaterial, rot }));
  children.push(part({ name: "WallE", pos: V(spec.x + spec.w / 2 - wallT / 2, cy, spec.z), size: V(wallT, totalH, spec.d - wallT * 2), color: p.wall, material: p.wallMaterial, rot }));
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    children.push(part({
      name: "CornerTrim",
      pos: V(spec.x + (cx * spec.w) / 2, cy, spec.z + (cz * spec.d) / 2),
      size: V(1.8, totalH + 0.5, 1.8),
      color: p.primary,
      material: "SmoothPlastic",
      rot,
    }));
  }
  // Floor slabs + interior when requested
  for (let f = 1; f < spec.floors; f++) {
    children.push(part({ name: "Floor" + f, pos: V(spec.x, baseY + f * floorH, spec.z), size: V(spec.w - wallT * 2, 0.6, spec.d - wallT * 2), color: p.wood, material: "WoodPlanks", rot }));
  }
  children.push(part({ name: "GroundFloor", pos: V(spec.x, baseY + 0.15, spec.z), size: V(spec.w - wallT * 2, 0.6, spec.d - wallT * 2), color: p.wood, material: "WoodPlanks", rot }));

  // Door on local +Z face
  const yawRad = (yaw * Math.PI) / 180;
  const c = Math.cos(yawRad);
  const s = Math.sin(yawRad);
  const doorLocal: Vec3 = [0, baseY + 3.2, spec.d / 2 + 0.05];
  const doorPos = V(spec.x + doorLocal[0] * c + doorLocal[2] * s, doorLocal[1], spec.z - doorLocal[0] * s + doorLocal[2] * c);
  children.push(part({ name: "Door", pos: doorPos, size: V(4.6, 6.4, 0.5), color: p.wood, material: "Wood", rot }));
  children.push(part({ name: "DoorFrame", pos: V(doorPos[0], baseY + 3.4, doorPos[2]), size: V(5.4, 6.9, 0.35), color: p.primary, material: "SmoothPlastic", rot }));
  children.push(part({ name: "Awning", pos: V(doorPos[0], baseY + 7.4, doorPos[2] + Math.cos(yawRad) * 2.2), size: V(7, 0.4, 4.4), color: p.primary, material: "Fabric", rot: [0, yaw, 0] }));

  children.push(...windowGrid(p, spec, baseY, floorH));

  // Roof: flat slab + gable wedges
  const roofY = baseY + totalH + 0.6;
  children.push(part({ name: "RoofSlab", pos: V(spec.x, roofY, spec.z), size: V(spec.w + 1.6, 1.2, spec.d + 1.6), color: p.roof, material: "Slate", rot }));
  const gableH = Math.min(spec.d, spec.w) * 0.35;
  children.push(part({
    name: "RoofGableL",
    pos: V(spec.x - spec.w / 4 - (yaw % 180 === 0 ? 0 : 0), roofY + gableH / 2 + 0.6, spec.z),
    size: V(spec.w / 2 + 0.8, 1.2, spec.d + 1.2),
    color: p.roof,
    material: "Slate",
    rot: [0, yaw, -deg(gableH, spec.w / 2)],
  }));
  children.push(part({
    name: "RoofGableR",
    pos: V(spec.x + spec.w / 4, roofY + gableH / 2 + 0.6, spec.z),
    size: V(spec.w / 2 + 0.8, 1.2, spec.d + 1.2),
    color: p.roof,
    material: "Slate",
    rot: [0, yaw, deg(gableH, spec.w / 2)],
  }));

  if (spec.sign) {
    const signPos = V(doorPos[0], baseY + 8.8, doorPos[2] + Math.cos(yawRad) * 0.6);
    children.push(part({
      name: "Sign",
      pos: signPos,
      size: V(10, 2.6, 0.5),
      color: p.uiPanel,
      material: "SmoothPlastic",
      rot,
      children: [billboardText(spec.sign, p.uiText)],
    }));
  }

  if (spec.interior) {
    children.push(...interiorFurniture(p, spec, floorH));
  }
  return model(spec.name, children);
}

function deg(h: number, run: number): number {
  return (Math.atan2(h, run) * 180) / Math.PI;
}

function interiorFurniture(p: Palette, spec: BuildingSpec, floorH: number): NodeSpec[] {
  const y = 1.4;
  const items: NodeSpec[] = [];
  items.push(part({ name: "Counter", pos: V(spec.x, y + 1.1, spec.z - spec.d / 2 + 4), size: V(8, 2.2, 2.4), color: p.wood, material: "Wood" }));
  items.push(part({ name: "CounterTop", pos: V(spec.x, y + 2.3, spec.z - spec.d / 2 + 4), size: V(8.6, 0.4, 3), color: "F0E6D2", material: "Marble" }));
  items.push(part({ name: "Table", pos: V(spec.x + spec.w / 4, y + 1.5, spec.z + 2), size: V(3.4, 0.4, 3.4), color: p.wood, material: "WoodPlanks", shape: "Cylinder" as PartOpts["shape"] }));
  items.push(part({ name: "TableLeg", pos: V(spec.x + spec.w / 4, y + 0.7, spec.z + 2), size: V(0.5, 1.6, 0.5), color: p.trunk, material: "Wood" }));
  for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]] as const) {
    items.push(part({ name: "Chair", pos: V(spec.x + spec.w / 4 + dx, y + 0.85, spec.z + 2 + dz), size: V(1.6, 0.35, 1.6), color: p.roof, material: "Fabric" }));
  }
  items.push(part({ name: "Shelf", pos: V(spec.x - spec.w / 2 + 2.4, 3.4, spec.z - spec.d / 2 + 3), size: V(4.5, 5.4, 1.4), color: p.wood, material: "Wood" }));
  items.push(part({ name: "Rug", pos: V(spec.x, 1.35, spec.z), size: V(6, 0.1, 5), color: p.primary, material: "Fabric", castShadow: false }));
  void floorH;
  return items;
}

export function billboardText(text: string, color: Hex): NodeSpec {
  return {
    className: "BillboardGui",
    name: "LabelGui",
    props: { sizeUDim2: [16, 0, 3, 0], studsOffset: [0, 1.5, 0], maxDistance: 120, alwaysOnTop: false },
    children: [{
      className: "TextLabel",
      name: "Text",
      props: {
        sizeUDim2: [1, 0, 1, 0],
        bgTransparency: 1,
        text,
        textColor: hex(color),
        textScaled: true,
        font: "SourceSansBold",
        textStrokeTransparency: 0.6,
        textStrokeColor: "101018",
      },
    }],
  };
}

// ---------------------------------------------------------------------------
// Street props
// ---------------------------------------------------------------------------

export function lampPost(p: Palette, x: number, z: number): NodeSpec {
  return model("LampPost", [
    part({ name: "Post", pos: V(x, 5, z), size: V(0.5, 10, 0.5), color: "3A3F4A", material: "Metal" }),
    part({
      name: "Bulb",
      pos: V(x, 10.4, z),
      size: V(1.8, 1.2, 1.8),
      color: "FFE9B8",
      material: "Neon",
      light: { brightness: 2.2, range: 22, color: "FFDFA0", shadows: false },
    }),
  ]);
}

export function fenceRun(p: Palette, from: Vec3, to: Vec3): NodeSpec {
  const [x1, , z1] = from;
  const [x2, , z2] = to;
  const len = Math.hypot(x2 - x1, z2 - z1);
  const yaw = (Math.atan2(x2 - x1, z2 - z1) * 180) / Math.PI;
  const posts: NodeSpec[] = [];
  const n = Math.max(2, Math.floor(len / 6));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    posts.push(part({ name: "Post", pos: V(x1 + (x2 - x1) * t, 1.6, z1 + (z2 - z1) * t), size: V(0.6, 3.2, 0.6), color: p.trunk, material: "Wood" }));
  }
  for (const h of [1.4, 2.6]) {
    posts.push(part({ name: "Rail", pos: V((x1 + x2) / 2, h, (z1 + z2) / 2), size: V(0.3, 0.35, len), color: p.trunk, material: "Wood", rot: [0, yaw, 0] }));
  }
  return model("Fence", posts);
}

export function crate(p: Palette, x: number, z: number, s = 2.4): NodeSpec {
  return part({ name: "Crate", pos: V(x, 0.5 + s / 2, z), size: V(s, s, s), color: p.wood, material: "WoodPlanks" });
}

export function barrel(p: Palette, x: number, z: number): NodeSpec {
  return part({ name: "Barrel", pos: V(x, 1.6, z), size: V(2, 3.2, 2), color: p.secondary, material: "Wood", shape: "Cylinder", rot: [0, 0, 90] });
}

export function portal(p: Palette, x: number, z: number, labelText: string, color: Hex): NodeSpec {
  return model("Portal_" + labelText, [
    part({ name: "Base", pos: V(x, 0.6, z), size: V(10, 1.2, 10), color: p.uiPanel, material: "SmoothPlastic", shape: "Cylinder" }),
    part({ name: "PillarL", pos: V(x - 4, 5.5, z), size: V(1, 10, 1), color, material: "Neon" }),
    part({ name: "PillarR", pos: V(x + 4, 5.5, z), size: V(1, 10, 1), color, material: "Neon" }),
    part({ name: "Beam", pos: V(x, 10.6, z), size: V(9, 1.2, 1.4), color, material: "Neon" }),
    part({ name: "Field", pos: V(x, 5, z), size: V(6.6, 8.4, 0.4), color, material: "ForceField", transparency: 0.45, canCollide: false, castShadow: false }),
    part({ name: "LabelAnchor", pos: V(x, 12.4, z), size: V(1, 1, 1), transparency: 1, canCollide: false, castShadow: false, children: [billboardText(labelText, color)] }),
  ]);
}

export function statue(p: Palette, x: number, z: number): NodeSpec {
  return model("Statue", [
    part({ name: "Pedestal", pos: V(x, 1.5, z), size: V(6, 3, 6), color: p.path, material: "Marble" }),
    part({ name: "Body", pos: V(x, 5.8, z), size: V(3, 5.6, 2), color: p.accent, material: "Marble" }),
    part({ name: "Head", pos: V(x, 9.6, z), size: V(2.2, 2.2, 2.2), color: p.accent, material: "Marble", shape: "Ball" }),
    part({ name: "ArmL", pos: V(x - 2.2, 6.4, z), size: V(1, 4, 1), color: p.accent, material: "Marble", rot: [0, 0, 24] }),
    part({ name: "ArmR", pos: V(x + 2.2, 6.4, z), size: V(1, 4, 1), color: p.accent, material: "Marble", rot: [0, 0, -24] }),
    part({
      name: "Base", pos: V(x, 0.3, z), size: V(10, 0.6, 10), color: p.secondary, material: "Concrete",
      emitter: { rate: 6, lifetime: [2, 3.5], speed: [1, 2], size: [[0, 0.6], [1, 0.1]], transparency: [[0, 0.4], [1, 1]], color: [[0, p.accent], [1, "FFFFFF"]], spread: [80, 80], lightEmission: 0.6 },
    }),
  ]);
}

export function spawnPad(p: Palette, x: number, z: number): NodeSpec {
  return spawn("SpawnPoint", {
    pos: V(x, 0.75, z),
    size: V(8, 1.5, 8),
    color: "9AF2A0",
    material: "Neon",
    neutral: true,
  });
}

/** Central plaza with fountain/statue, lamp ring and path cross. */
export function plaza(p: Palette, cx: number, cz: number, radius: number, rand: () => number): NodeSpec {
  const children: NodeSpec[] = [
    part({ name: "PlazaFloor", pos: V(cx, 0.14, cz), size: V(radius * 2, 0.28, radius * 2), color: p.path, material: "Cobblestone", shape: "Cylinder" }),
    part({ name: "PlazaRing", pos: V(cx, 0.22, cz), size: V(radius * 2 + 4, 0.16, radius * 2 + 4), color: p.primary, material: "SmoothPlastic", shape: "Cylinder", castShadow: false }),
    statue(p, cx, cz),
  ];
  const lamps = Math.max(4, Math.floor(radius / 7));
  for (let i = 0; i < lamps; i++) {
    const a = (i / lamps) * Math.PI * 2;
    children.push(lampPost(p, cx + Math.cos(a) * (radius - 1.5), cz + Math.sin(a) * (radius - 1.5)));
  }
  void rand;
  return model("Plaza", children);
}
