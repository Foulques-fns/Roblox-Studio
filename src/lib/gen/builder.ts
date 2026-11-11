import type { Hex, NodeSpec, Style, Vec3 } from "@/lib/types";

// ---------------------------------------------------------------------------
// Enum token tables (verified against Roblox enum dumps / real .rbxlx files)
// ---------------------------------------------------------------------------
export const MATERIAL_TOKENS: Record<string, number> = {
  Plastic: 256,
  SmoothPlastic: 272,
  Neon: 288,
  Wood: 512,
  WoodPlanks: 528,
  Marble: 784,
  Slate: 800,
  Concrete: 816,
  Granite: 832,
  Brick: 848,
  Pebble: 864,
  Cobblestone: 880,
  Rock: 896,
  Sandstone: 912,
  Basalt: 928,
  CorrodedMetal: 1040,
  DiamondPlate: 1056,
  Foil: 1072,
  Metal: 1088,
  Grass: 1280,
  LeafyGrass: 1284,
  Sand: 1296,
  Fabric: 1312,
  Snow: 1328,
  Mud: 1344,
  Ground: 1360,
  Asphalt: 1376,
  Salt: 1392,
  Ice: 1536,
  Glacier: 1552,
  Glass: 1568,
  ForceField: 1584,
};

export const MESH_TOKENS: Record<string, number> = {
  Head: 0,
  Torso: 1,
  Wedge: 2,
  Sphere: 3,
  Cylinder: 4,
  FileMesh: 5,
  Brick: 6,
  Prism: 7,
  Pyramid: 8,
  ParallelRamp: 9,
  RightAngleRamp: 10,
  CornerWedge: 11,
};

export const FONT_TOKENS: Record<string, number> = {
  Legacy: 0,
  Arial: 1,
  ArialBold: 2,
  SourceSans: 3,
  SourceSansBold: 4,
  SourceSansLight: 5,
  SourceSansItalic: 6,
};

// ---------------------------------------------------------------------------
// Visual palettes per art style
// ---------------------------------------------------------------------------
export interface Palette {
  primary: Hex;
  secondary: Hex;
  accent: Hex;
  ground: Hex;
  path: Hex;
  wall: Hex;
  roof: Hex;
  wood: Hex;
  foliage: Hex;
  trunk: Hex;
  water: Hex;
  rock: Hex;
  uiBg: Hex;
  uiPanel: Hex;
  uiAccent: Hex;
  uiText: Hex;
  groundMaterial: string;
  wallMaterial: string;
  foliageMaterial: string;
  atmosphere: { ambient: Hex; outdoor: Hex; fogColor: Hex; fogStart: number; fogEnd: number; clockTime: number };
}

const P = (o: Partial<Palette> & Pick<Palette, "primary" | "accent">): Palette => ({
  secondary: o.secondary ?? "2B303B",
  ground: o.ground ?? "5B8757",
  path: o.path ?? "8A8578",
  wall: o.wall ?? "E8E2D5",
  roof: o.roof ?? "B54434",
  wood: o.wood ?? "8F6B48",
  foliage: o.foliage ?? "6AA84F",
  trunk: o.trunk ?? "7A5C3D",
  water: o.water ?? "3B7ABD",
  rock: o.rock ?? "8B8D94",
  uiBg: o.uiBg ?? "12141C",
  uiPanel: o.uiPanel ?? "1B1F2B",
  uiAccent: o.uiAccent ?? o.accent,
  uiText: o.uiText ?? "F4F6FB",
  groundMaterial: o.groundMaterial ?? "Grass",
  wallMaterial: o.wallMaterial ?? "SmoothPlastic",
  foliageMaterial: o.foliageMaterial ?? "Grass",
  atmosphere: o.atmosphere ?? {
    ambient: "666A70",
    outdoor: "8B9096",
    fogColor: "C8CDD4",
    fogStart: 400,
    fogEnd: 1400,
    clockTime: 14.3,
  },
  ...o,
} as Palette);

export const PALETTES: Record<Style, Palette> = {
  stylized: P({
    primary: "7C5CFF",
    accent: "22D3EE",
    ground: "57A05A",
    wall: "F2E7D5",
    roof: "E4573D",
    uiAccent: "8B5CF6",
  }),
  realistic: P({
    primary: "6B7F59",
    accent: "C8995C",
    ground: "4F6B3F",
    groundMaterial: "Grass",
    wall: "C9C2B4",
    wallMaterial: "Concrete",
    roof: "5E5248",
    foliage: "3E6B34",
    rock: "77797F",
    uiAccent: "D0A85C",
    uiBg: "101310",
    uiPanel: "1A1F1A",
  }),
  cartoon: P({
    primary: "FFB020",
    accent: "FF5C8A",
    ground: "79C24C",
    wall: "FFF3DC",
    roof: "FF7B54",
    foliage: "5FBF4A",
    wood: "C98A4B",
    uiAccent: "FFB020",
    uiBg: "241B33",
    uiPanel: "32244A",
  }),
  lowpoly: P({
    primary: "3FA9A0",
    accent: "F2C14E",
    ground: "6E9E5A",
    wall: "EFE6D0",
    roof: "C9563C",
    foliage: "4E8F45",
    foliageMaterial: "Grass",
    rock: "9AA0A6",
    uiAccent: "F2C14E",
  }),
  scifi: P({
    primary: "31C4F3",
    accent: "B968FF",
    ground: "2C3440",
    groundMaterial: "Metal",
    wall: "B8C4D4",
    wallMaterial: "Metal",
    roof: "3C4656",
    foliage: "4FD8C9",
    trunk: "3A3F4A",
    wood: "4A5568",
    rock: "4C5563",
    uiAccent: "31C4F3",
    uiBg: "0A0E17",
    uiPanel: "121828",
    atmosphere: {
      ambient: "3A4A66",
      outdoor: "5C6E8C",
      fogColor: "1A2436",
      fogStart: 200,
      fogEnd: 1200,
      clockTime: 21.5,
    },
  }),
  horror: P({
    primary: "8A1E2D",
    accent: "B0BEC5",
    ground: "35382E",
    groundMaterial: "Grass",
    wall: "5A5148",
    wallMaterial: "Wood",
    roof: "2E2620",
    foliage: "3A4430",
    trunk: "40342A",
    rock: "4A4D52",
    uiAccent: "C62828",
    uiBg: "0C0B09",
    uiPanel: "161310",
    atmosphere: {
      ambient: "1A1418",
      outdoor: "241C22",
      fogColor: "0B0A08",
      fogStart: 40,
      fogEnd: 260,
      clockTime: 0.2,
    },
  }),
};

export function pal(style: string): Palette {
  return PALETTES[(style as Style) in PALETTES ? (style as Style) : "stylized"];
}

// ---------------------------------------------------------------------------
// NodeSpec constructors
// ---------------------------------------------------------------------------

export interface PartOpts {
  pos: Vec3;
  size: Vec3;
  rot?: Vec3; // degrees [x,y,z] (yaw applied for sync compatibility)
  color?: Hex;
  material?: string;
  anchored?: boolean;
  canCollide?: boolean;
  transparency?: number;
  reflectance?: number;
  shape?: "Block" | "Ball" | "Cylinder";
  mesh?: { type: string; scale?: Vec3; offset?: Vec3; textureId?: string };
  castShadow?: boolean;
  name?: string;
  children?: NodeSpec[];
  light?: { brightness?: number; range?: number; color?: Hex; shadows?: boolean; className?: string; angle?: number; face?: number };
  emitter?: EmitterProps;
  brickColor?: number;
  attr?: Record<string, string | number | boolean>;
}

export interface EmitterProps {
  texture?: string;
  rate: number;
  lifetime: [number, number];
  speed: [number, number];
  size?: [number, number][];
  transparency?: [number, number][];
  color?: [number, Hex][];
  spread?: [number, number];
  lightEmission?: number;
  rotSpeed?: [number, number];
  enabled?: boolean;
  drag?: number;
  windAffectsDrag?: boolean;
}

export const hex = (h: string): Hex => h.replace("#", "").toUpperCase();

export function folder(name: string, children: NodeSpec[] = []): NodeSpec {
  return { className: "Folder", name, children };
}

export function model(name: string, children: NodeSpec[] = []): NodeSpec {
  return { className: "Model", name, children };
}

export function part(o: PartOpts): NodeSpec {
  const props: Record<string, unknown> = {
    pos: o.pos,
    size: o.size,
    color: o.color ? hex(o.color) : undefined,
    material: o.material ?? "SmoothPlastic",
    anchored: o.anchored ?? true,
    canCollide: o.canCollide ?? true,
    transparency: o.transparency ?? 0,
    reflectance: o.reflectance ?? 0,
    shape: o.shape ?? "Block",
    castShadow: o.castShadow ?? true,
    brickColor: o.brickColor,
    attr: o.attr,
  };
  if (o.rot) props.rot = o.rot;
  for (const k of Object.keys(props)) if (props[k] === undefined) delete props[k];
  const children: NodeSpec[] = [...(o.children ?? [])];
  if (o.mesh) {
    children.push({
      className: "SpecialMesh",
      name: "Mesh",
      props: {
        meshType: o.mesh.type,
        scale: o.mesh.scale ?? [1, 1, 1],
        offset: o.mesh.offset ?? [0, 0, 0],
        textureId: o.mesh.textureId,
      },
    });
  }
  if (o.light) {
    children.push({
      className: o.light.className ?? "PointLight",
      name: "Light",
      props: {
        brightness: o.light.brightness ?? 2,
        range: o.light.range ?? 16,
        color: o.light.color ? hex(o.light.color) : "FFE8C0",
        shadows: o.light.shadows ?? false,
        angle: o.light.angle,
        face: o.light.face,
      },
    });
  }
  if (o.emitter) {
    children.push({
      className: "ParticleEmitter",
      name: "FX",
      props: {
        rate: o.emitter.rate,
        lifetime: o.emitter.lifetime,
        speed: o.emitter.speed,
        size: o.emitter.size ?? [[0, 1], [1, 0.2]],
        transparency: o.emitter.transparency,
        color: o.emitter.color,
        spread: o.emitter.spread ?? [15, 15],
        lightEmission: o.emitter.lightEmission ?? 0,
        rotSpeed: o.emitter.rotSpeed,
        enabled: o.emitter.enabled ?? true,
        drag: o.emitter.drag ?? 0,
        texture: o.emitter.texture,
      },
    });
  }
  return { className: "Part", name: o.name ?? "Part", props, children };
}

export function spawn(name: string, o: PartOpts & { neutral?: boolean }): NodeSpec {
  const base = part({ ...o, name });
  base.className = "SpawnLocation";
  base.props = { ...base.props, neutral: o.neutral ?? true, allowTeamSpawnOnTouch: false, duration: 0 };
  return base;
}

export function remote(kind: "RemoteEvent" | "RemoteFunction", name: string): NodeSpec {
  return { className: kind, name };
}

export function bindable(kind: "BindableEvent" | "BindableFunction", name: string): NodeSpec {
  return { className: kind, name };
}

export function script(
  kind: "Script" | "LocalScript" | "ModuleScript",
  name: string,
  source: string,
  children: NodeSpec[] = [],
): NodeSpec {
  return { className: kind, name, source, children };
}

export function sound(name: string, opts: { id?: string; volume?: number; looped?: boolean; playing?: boolean; speed?: number; maxDist?: number }): NodeSpec {
  return {
    className: "Sound",
    name,
    props: {
      soundId: opts.id ?? "",
      volume: opts.volume ?? 0.5,
      looped: opts.looped ?? false,
      playing: opts.playing ?? false,
      playbackSpeed: opts.speed ?? 1,
      rollOffMax: opts.maxDist ?? 10000,
    },
  };
}

// -- GUI constructors --------------------------------------------------------

export type UDim2Arr = [number, number, number, number]; // sx, ox, sy, oy

export function gui(name: string, opts: { resetOnSpawn?: boolean; displayOrder?: number; ignoreInset?: boolean; zBehavior?: number } = {}, children: NodeSpec[] = []): NodeSpec {
  return {
    className: "ScreenGui",
    name,
    props: {
      resetOnSpawn: opts.resetOnSpawn ?? false,
      displayOrder: opts.displayOrder ?? 0,
      ignoreInset: opts.ignoreInset ?? true,
      zBehavior: opts.zBehavior ?? 1, // Sibling
      enabled: true,
    },
    children,
  };
}

export function frame(name: string, p: Record<string, unknown>, children: NodeSpec[] = []): NodeSpec {
  return { className: "Frame", name, props: { visible: true, ...p }, children };
}

export function label(name: string, p: Record<string, unknown>, children: NodeSpec[] = []): NodeSpec {
  return { className: "TextLabel", name, props: { bgTransparency: 1, font: "SourceSansBold", textX: "Left", ...p }, children };
}

export function button(name: string, p: Record<string, unknown>, children: NodeSpec[] = []): NodeSpec {
  return { className: "TextButton", name, props: { font: "SourceSansBold", autoButtonColor: true, ...p }, children };
}

export function imageLabel(name: string, p: Record<string, unknown>, children: NodeSpec[] = []): NodeSpec {
  return { className: "ImageLabel", name, props: { bgTransparency: 1, scaleType: "Fit", ...p }, children };
}

export function imageButton(name: string, p: Record<string, unknown>, children: NodeSpec[] = []): NodeSpec {
  return { className: "ImageButton", name, props: { bgTransparency: 1, scaleType: "Fit", autoButtonColor: true, ...p }, children };
}

export function scrollFrame(name: string, p: Record<string, unknown>, children: NodeSpec[] = []): NodeSpec {
  return {
    className: "ScrollingFrame",
    name,
    props: { bgTransparency: 1, scrollBarThickness: 6, scrollingDirection: "Y", automaticCanvasSize: "Y", canvasSize: [0, 0, 0, 0], ...p },
    children,
  };
}

export function corner(r: number): NodeSpec {
  return { className: "UICorner", name: "Corner", props: { radius: r } };
}

export function stroke(color: Hex, thickness = 1, transparency = 0.6): NodeSpec {
  return { className: "UIStroke", name: "Stroke", props: { color: hex(color), thickness, transparency, applyMode: "Border" } };
}

export function gradient(c1: Hex, c2: Hex, rotation = 90): NodeSpec {
  return {
    className: "UIGradient",
    name: "Gradient",
    props: { color: [[0, hex(c1)], [1, hex(c2)]], rotation },
  };
}

export function listLayout(opts: { dir?: "Horizontal" | "Vertical"; pad?: number; hAlign?: string; vAlign?: string } = {}): NodeSpec {
  return {
    className: "UIListLayout",
    name: "Layout",
    props: {
      fillDirection: opts.dir ?? "Vertical",
      padding: opts.pad ?? 8,
      hAlign: opts.hAlign ?? "Left",
      vAlign: opts.vAlign ?? "Top",
    },
  };
}

export function padding(l = 12, t = 12, r = l, b = t): NodeSpec {
  return { className: "UIPadding", name: "Padding", props: { left: l, top: t, right: r, bottom: b } };
}

export function aspect(ratio: number): NodeSpec {
  return { className: "UIAspectRatioConstraint", name: "Aspect", props: { ratio } };
}

/** Standard full-frame frame props helper */
export const fill: Record<string, unknown> = { sizeUDim2: [1, 0, 1, 0] as UDim2Arr, bgTransparency: 1 };

// ---------------------------------------------------------------------------
// Geometry-first pipeline support.
// Geometry props define shape/placement; appearance props are applied in a later
// pipeline stage; finishing classes are created only in the lighting/finishing
// stage. This enforces: geometry -> validate -> textures -> lighting.
// ---------------------------------------------------------------------------
export const GEOMETRY_PROP_KEYS = new Set(["pos", "size", "rot", "shape", "mesh", "anchored", "canCollide", "attr"]);
export const FINISHING_CLASSES = new Set(["ParticleEmitter", "PointLight", "SpotLight", "SurfaceLight"]);

export function geometryPropsOnly(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (GEOMETRY_PROP_KEYS.has(k) || k === "__service") out[k] = v;
  }
  return out;
}

/** Deep clone keeping geometry only; finishing children (lights/emitters) are dropped. */
export function toGeometrySpec(n: NodeSpec): NodeSpec {
  const isPart = ["Part", "SpawnLocation", "VehicleSeat", "MeshPart", "WedgePart"].includes(n.className);
  return {
    className: n.className,
    name: n.name,
    props: isPart ? geometryPropsOnly(n.props ?? {}) : { ...(n.props ?? {}) },
    children: (n.children ?? []).filter((c) => !FINISHING_CLASSES.has(c.className)).map(toGeometrySpec),
  };
}

export function countNodes(n: NodeSpec): number {
  let c = 1;
  for (const ch of n.children ?? []) c += countNodes(ch);
  return c;
}

export function walkNodes(n: NodeSpec, fn: (n: NodeSpec, depth: number) => void, depth = 0): void {
  fn(n, depth);
  for (const ch of n.children ?? []) walkNodes(ch, fn, depth + 1);
}
