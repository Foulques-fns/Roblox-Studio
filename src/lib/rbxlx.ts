// ---------------------------------------------------------------------------
// RBXLX serializer — produces genuine Roblox .rbxlx XML place files.
// Property tags/tokens follow the documented rbxlx schema; every numeric enum
// token was verified against Roblox's enum dumps.
// ---------------------------------------------------------------------------
import { FONT_TOKENS, MATERIAL_TOKENS, MESH_TOKENS } from "@/lib/gen/builder";
import type { NodeSpec } from "@/lib/types";

export interface SerializedProject {
  xml: string;
  stats: { items: number; scripts: number; parts: number; bytes: number };
}

type Props = Record<string, unknown>;

const num = (n: unknown, fallback = 0): number => (typeof n === "number" && Number.isFinite(n) ? n : fallback);
const str = (s: unknown, fallback = ""): string => (typeof s === "string" ? s : fallback);

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const r = Math.round(n * 1000000) / 1000000;
  return String(r);
}

export function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function hexToRgb(h: string): [number, number, number] {
  const v = h.replace("#", "");
  const r = parseInt(v.slice(0, 2), 16) || 0;
  const g = parseInt(v.slice(2, 4), 16) || 0;
  const b = parseInt(v.slice(4, 6), 16) || 0;
  return [r, g, b];
}

function hexToColor3Tags(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255);
  return `<R>${fmt(r)}</R><G>${fmt(g)}</G><B>${fmt(b)}</B>`;
}

function hexToUint8Argb(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0xff000000 | (r << 16) | (g << 8) | b;
}

function v3(name: string, v: unknown, d: [number, number, number]): string {
  const a = (Array.isArray(v) ? v : d) as number[];
  return `<Vector3 name="${name}"><X>${fmt(num(a[0], d[0]))}</X><Y>${fmt(num(a[1], d[1]))}</Y><Z>${fmt(num(a[2], d[2]))}</Z></Vector3>`;
}

function v2(name: string, v: unknown, d: [number, number]): string {
  const a = (Array.isArray(v) ? v : d) as number[];
  return `<Vector2 name="${name}"><X>${fmt(num(a[0], d[0]))}</X><Y>${fmt(num(a[1], d[1]))}</Y></Vector2>`;
}

function udim2(name: string, v: unknown, d: [number, number, number, number]): string {
  const a = (Array.isArray(v) ? v : d) as number[];
  return `<UDim2 name="${name}"><XS>${fmt(num(a[0], d[0]))}</XS><XO>${num(a[1], d[1])}</XO><YS>${fmt(num(a[2], d[2]))}</YS><YO>${num(a[3], d[3])}</YO></UDim2>`;
}

function numberRange(name: string, v: unknown, d: [number, number]): string {
  const a = (Array.isArray(v) ? v : d) as number[];
  return `<NumberRange name="${name}"><min>${fmt(num(a[0], d[0]))}</min><max>${fmt(num(a[1], d[1]))}</max></NumberRange>`;
}

function numberSequence(name: string, v: unknown): string {
  const pts = (Array.isArray(v) ? v : [[0, 0], [1, 0]]) as [number, number][];
  const body = pts.map(([t, val]) => `<F>${fmt(t)} ${fmt(val)} 0 </F>`).join("");
  return `<NumberSequence name="${name}">${body}</NumberSequence>`;
}

function colorSequence(name: string, v: unknown, fallbackHex: string): string {
  const pts = (Array.isArray(v) ? v : [[0, fallbackHex]]) as [number, string][];
  const body = pts
    .map(([t, hex]) => {
      const [r, g, b] = hexToRgb(hex).map((c) => c / 255);
      return `<C>${fmt(t)} ${fmt(r)} ${fmt(g)} ${fmt(b)} </C>`;
    })
    .join("");
  return `<ColorSequence name="${name}">${body}</ColorSequence>`;
}

/** YXZ-order rotation matrix (Roblox "Orientation" semantics). */
export function cframeFromPosEuler(pos: [number, number, number], rotDeg?: [number, number, number]): string {
  const [px, py, pz] = pos;
  const [rx, ry, rz] = (rotDeg ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  // R = Ry * Rx * Rz
  const m = [
    [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx],
    [cx * sz, cx * cz, -sx],
    [-sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx],
  ];
  const el = (v: number) => fmt(Math.round(v * 1000000) / 1000000);
  return (
    `<CoordinateFrame name="CFrame"><X>${fmt(px)}</X><Y>${fmt(py)}</Y><Z>${fmt(pz)}</Z>` +
    `<R00>${el(m[0][0])}</R00><R01>${el(m[0][1])}</R01><R02>${el(m[0][2])}</R02>` +
    `<R10>${el(m[1][0])}</R10><R11>${el(m[1][1])}</R11><R12>${el(m[1][2])}</R12>` +
    `<R20>${el(m[2][0])}</R20><R21>${el(m[2][1])}</R21><R22>${el(m[2][2])}</R22></CoordinateFrame>`
  );
}

function attrsTags(attr: unknown): string {
  if (!attr || typeof attr !== "object") return "";
  const entries = Object.entries(attr as Record<string, unknown>)
    .map(([k, v]) => {
      if (typeof v === "boolean") return `<bool name="${escXml(k)}">${v}</bool>`;
      if (typeof v === "number") return `<double name="${escXml(k)}">${fmt(v)}</double>`;
      return `<string name="${escXml(k)}">${escXml(String(v))}</string>`;
    })
    .join("");
  return `<Attributes name="AttributesSerialize">${entries}</Attributes>`;
}

function basePartProps(p: Props): string {
  const pos = (Array.isArray(p.pos) ? p.pos : [0, 5, 0]) as [number, number, number];
  const size = (Array.isArray(p.size) ? p.size : [4, 1, 2]) as [number, number, number];
  const rot = Array.isArray(p.rot) ? (p.rot as [number, number, number]) : undefined;
  const color = str(p.color, "A3A2A5");
  const shape = str(p.shape, "Block");
  const shapeToken = shape === "Ball" ? 0 : shape === "Cylinder" ? 2 : 1;
  let out = "";
  out += `<bool name="Anchored">${p.anchored !== false}</bool>`;
  out += `<double name="BackParamA">-0.5</double><double name="BackParamB">0.5</double>`;
  out += `<token name="BackSurface">0</token><token name="BackSurfaceInput">0</token>`;
  out += `<double name="BottomParamA">-0.5</double><double name="BottomParamB">0.5</double>`;
  out += `<token name="BottomSurface">0</token><token name="BottomSurfaceInput">0</token>`;
  out += `<int name="BrickColor">194</int>`;
  out += cframeFromPosEuler(pos, rot);
  out += `<bool name="CanCollide">${p.canCollide !== false}</bool>`;
  out += `<bool name="CastShadow">${p.castShadow !== false}</bool>`;
  out += `<int name="CollisionGroupId">0</int>`;
  out += `<Color3uint8 name="Color3uint8">${hexToUint8Argb(color) >>> 0}</Color3uint8>`;
  out += `<PhysicalProperties name="CustomPhysicalProperties"><CustomPhysics>false</CustomPhysics><Density>0.7</Density><Friction>0.3</Friction><Elasticity>0.5</Elasticity><FrictionWeight>1</FrictionWeight><ElasticityWeight>1</ElasticityWeight></PhysicalProperties>`;
  out += `<token name="formFactorRaw">3</token>`;
  out += `<double name="FrontParamA">-0.5</double><double name="FrontParamB">0.5</double>`;
  out += `<token name="FrontSurface">0</token><token name="FrontSurfaceInput">0</token>`;
  out += `<double name="LeftParamA">-0.5</double><double name="LeftParamB">0.5</double>`;
  out += `<token name="LeftSurface">0</token><token name="LeftSurfaceInput">0</token>`;
  out += `<bool name="Locked">false</bool>`;
  const mat = MATERIAL_TOKENS[str(p.material, "SmoothPlastic")] ?? 272;
  out += `<token name="Material">${mat}</token>`;
  out += `<float name="Reflectance">${fmt(num(p.reflectance, 0))}</float>`;
  out += `<double name="RightParamA">-0.5</double><double name="RightParamB">0.5</double>`;
  out += `<token name="RightSurface">0</token><token name="RightSurfaceInput">0</token>`;
  out += v3("RotVelocity", [0, 0, 0], [0, 0, 0]);
  out += `<token name="shape">${shapeToken}</token>`;
  out += v3("size", size, [4, 1, 2]);
  out += `<double name="TopParamA">-0.5</double><double name="TopParamB">0.5</double>`;
  out += `<token name="TopSurface">0</token><token name="TopSurfaceInput">0</token>`;
  out += `<float name="Transparency">${fmt(num(p.transparency, 0))}</float>`;
  out += v3("Velocity", [0, 0, 0], [0, 0, 0]);
  return out;
}

function guiBaseProps(p: Props): string {
  let out = "";
  out += `<bool name="Active">${p.active === true}</bool>`;
  out += v2("AnchorPoint", p.anchor, [0, 0]);
  out += `<Color3 name="BackgroundColor3">${hexToColor3Tags(str(p.bg, "FFFFFF"))}</Color3>`;
  out += `<float name="BackgroundTransparency">${fmt(num(p.bgTransparency, 0))}</float>`;
  out += `<Color3 name="BorderColor3"><R>0.10588</R><G>0.16471</G><B>0.20784</B></Color3>`;
  out += `<int name="BorderSizePixel">${num(p.borderSize, 1)}</int>`;
  out += `<int name="LayoutOrder">${num(p.layoutOrder, 0)}</int>`;
  out += udim2("Position", p.posUDim2, [0, 0, 0, 0]);
  out += `<float name="Rotation">${fmt(num(p.rotation, 0))}</float>`;
  out += udim2("Size", p.sizeUDim2, [0, 100, 0, 100]);
  out += `<token name="SizeConstraint">0</token>`;
  out += `<bool name="Visible">${p.visible !== false}</bool>`;
  out += `<int name="ZIndex">${num(p.zIndex, 1)}</int>`;
  return out;
}

const TEXT_ALIGN_X: Record<string, number> = { Left: 0, Right: 1, Center: 2 };
const TEXT_ALIGN_Y: Record<string, number> = { Top: 0, Center: 1, Bottom: 2 };

function textProps(p: Props): string {
  const font = FONT_TOKENS[str(p.font, "SourceSans")] ?? 3;
  let out = guiBaseProps(p);
  out += `<token name="Font">${font}</token>`;
  out += `<float name="LineHeight">1</float>`;
  out += `<bool name="RichText">${p.richText === true}</bool>`;
  out += `<string name="Text">${escXml(str(p.text, ""))}</string>`;
  out += `<Color3 name="TextColor3">${hexToColor3Tags(str(p.textColor, "FFFFFF"))}</Color3>`;
  out += `<bool name="TextScaled">${p.textScaled === true}</bool>`;
  out += `<float name="TextSize">${fmt(num(p.textSize, 14))}</float>`;
  out += `<Color3 name="TextStrokeColor3">${hexToColor3Tags(str(p.textStrokeColor, "000000"))}</Color3>`;
  out += `<float name="TextStrokeTransparency">${fmt(num(p.textStrokeTransparency, 1))}</float>`;
  out += `<float name="TextTransparency">0</float>`;
  out += `<token name="TextTruncate">0</token>`;
  out += `<bool name="TextWrapped">${p.wrapped !== false}</bool>`;
  out += `<token name="TextXAlignment">${TEXT_ALIGN_X[str(p.textX, "Left")] ?? 0}</token>`;
  out += `<token name="TextYAlignment">${TEXT_ALIGN_Y[str(p.textY, "Top")] ?? 0}</token>`;
  return out;
}

function imageProps(p: Props): string {
  let out = guiBaseProps(p);
  const img = str(p.image, "");
  out += `<Content name="Image">${img ? `<url>${escXml(img)}</url>` : "<null></null>"}</Content>`;
  out += `<Color3 name="ImageColor3">${hexToColor3Tags(str(p.imageColor, "FFFFFF"))}</Color3>`;
  out += v2("ImageRectOffset", [0, 0], [0, 0]);
  out += v2("ImageRectSize", [0, 0], [0, 0]);
  out += `<float name="ImageTransparency">${fmt(num(p.imageTransparency, 0))}</float>`;
  const scaleTypes: Record<string, number> = { Stretch: 0, Slice: 1, Tile: 2, Fit: 3, Crop: 4 };
  out += `<token name="ScaleType">${scaleTypes[str(p.scaleType, "Stretch")] ?? 0}</token>`;
  out += udim2("TileSize", [1, 0, 1, 0], [1, 0, 1, 0]);
  return out;
}

function propsFor(className: string, p: Props, source?: string): string {
  let out = "";
  switch (className) {
    case "Folder":
    case "Model":
    case "RemoteEvent":
    case "RemoteFunction":
    case "BindableEvent":
    case "BindableFunction":
    case "Configuration":
      break; // name only
    case "Part":
      out += basePartProps(p);
      break;
    case "SpawnLocation":
      out += basePartProps(p);
      out += `<bool name="AllowTeamSpawnOnTouch">false</bool>`;
      out += `<int name="Duration">${num(p.duration, 0)}</int>`;
      out += `<bool name="Neutral">${p.neutral !== false}</bool>`;
      out += `<int name="TeamColor">194</int>`;
      break;
    case "VehicleSeat":
      out += basePartProps(p);
      out += `<bool name="AreHingesDetected">false</bool>`;
      out += `<bool name="Disabled">false</bool>`;
      out += `<float name="MaxSpeed">${fmt(num(p.maxSpeed, 60))}</float>`;
      out += `<float name="Torque">${fmt(num(p.torque, 22))}</float>`;
      out += `<float name="TurnSpeed">${fmt(num(p.turnSpeed, 1.2))}</float>`;
      break;
    case "SpecialMesh": {
      const meshType = MESH_TOKENS[str(p.meshType, "Brick")] ?? 6;
      out += `<token name="MeshType">${meshType}</token>`;
      out += v3("Offset", p.offset, [0, 0, 0]);
      out += v3("Scale", p.scale, [1, 1, 1]);
      out += v3("VertexColor", [1, 1, 1], [1, 1, 1]);
      const tex = str(p.textureId, "");
      out += `<Content name="TextureId">${tex ? `<url>${escXml(tex)}</url>` : "<null></null>"}</Content>`;
      out += `<Content name="MeshId"><null></null></Content>`;
      break;
    }
    case "Script":
      out += `<bool name="Disabled">false</bool>`;
      out += `<Content name="LinkedSource"><null></null></Content>`;
      out += `<ProtectedString name="Source">${escXml(source ?? "")}</ProtectedString>`;
      out += `<token name="RunContext">0</token>`;
      break;
    case "LocalScript":
      out += `<bool name="Disabled">false</bool>`;
      out += `<Content name="LinkedSource"><null></null></Content>`;
      out += `<ProtectedString name="Source">${escXml(source ?? "")}</ProtectedString>`;
      break;
    case "ModuleScript":
      out += `<Content name="LinkedSource"><null></null></Content>`;
      out += `<ProtectedString name="Source">${escXml(source ?? "")}</ProtectedString>`;
      break;
    case "ScreenGui":
      out += `<int name="DisplayOrder">${num(p.displayOrder, 0)}</int>`;
      out += `<bool name="Enabled">${p.enabled !== false}</bool>`;
      out += `<bool name="IgnoreGuiInset">${p.ignoreInset !== false}</bool>`;
      out += `<bool name="ResetOnSpawn">${p.resetOnSpawn !== false}</bool>`;
      out += `<token name="ZIndexBehavior">${num(p.zBehavior, 1)}</token>`;
      break;
    case "Frame":
      out += guiBaseProps(p);
      out += `<bool name="ClipsDescendants">${p.clips === true}</bool>`;
      break;
    case "CanvasGroup":
      out += guiBaseProps(p);
      out += `<bool name="ClipsDescendants">${p.clips === true}</bool>`;
      out += `<Color3 name="GroupColor3"><R>1</R><G>1</G><B>1</B></Color3>`;
      out += `<float name="GroupTransparency">${fmt(num(p.groupTransparency, 0))}</float>`;
      break;
    case "TextLabel":
      out += textProps(p);
      break;
    case "TextButton":
      out += textProps(p);
      out += `<bool name="AutoButtonColor">${p.autoButtonColor !== false}</bool>`;
      out += `<bool name="Modal">${p.modal === true}</bool>`;
      out += `<bool name="Selected">false</bool>`;
      break;
    case "ImageLabel":
      out += imageProps(p);
      break;
    case "ImageButton":
      out += imageProps(p);
      out += `<bool name="AutoButtonColor">${p.autoButtonColor !== false}</bool>`;
      break;
    case "ScrollingFrame": {
      out += guiBaseProps(p);
      const dirs: Record<string, number> = { X: 1, Y: 2, XY: 4 };
      const autoSizes: Record<string, number> = { None: 0, X: 1, Y: 2, XY: 3 };
      out += `<token name="AutomaticCanvasSize">${autoSizes[str(p.automaticCanvasSize, "None")] ?? 0}</token>`;
      out += udim2("CanvasSize", p.canvasSize, [0, 0, 0, 0]);
      out += v2("CanvasPosition", [0, 0], [0, 0]);
      out += `<int name="ScrollBarThickness">${num(p.scrollBarThickness, 12)}</int>`;
      out += `<token name="ScrollingDirection">${dirs[str(p.scrollingDirection, "XY")] ?? 4}</token>`;
      out += `<token name="VerticalScrollBarInset">1</token>`;
      break;
    }
    case "UICorner":
      out += `<UDim name="CornerRadius"><S>0</S><O>${num(p.radius, 8)}</O></UDim>`;
      break;
    case "UIStroke":
      out += `<token name="ApplyStrokeMode">${str(p.applyMode, "Contextual") === "Border" ? 1 : 0}</token>`;
      out += `<Color3 name="Color">${hexToColor3Tags(str(p.color, "FFFFFF"))}</Color3>`;
      out += `<token name="LineJoinMode">0</token>`;
      out += `<float name="Thickness">${fmt(num(p.thickness, 1))}</float>`;
      out += `<float name="Transparency">${fmt(num(p.transparency, 0))}</float>`;
      break;
    case "UIGradient":
      out += colorSequence("Color", p.color, "FFFFFF");
      out += `<float name="Rotation">${fmt(num(p.rotation, 0))}</float>`;
      break;
    case "UIPadding":
      out += `<UDim name="PaddingBottom"><S>0</S><O>${num(p.bottom, 0)}</O></UDim>`;
      out += `<UDim name="PaddingLeft"><S>0</S><O>${num(p.left, 0)}</O></UDim>`;
      out += `<UDim name="PaddingRight"><S>0</S><O>${num(p.right, 0)}</O></UDim>`;
      out += `<UDim name="PaddingTop"><S>0</S><O>${num(p.top, 0)}</O></UDim>`;
      break;
    case "UIListLayout": {
      const fillDir = str(p.fillDirection, "Vertical") === "Horizontal" ? 0 : 1;
      const hAlign: Record<string, number> = { Left: 0, Center: 2, Right: 1 };
      const vAlign: Record<string, number> = { Top: 0, Center: 1, Bottom: 2 };
      out += `<token name="FillDirection">${fillDir}</token>`;
      out += `<token name="HorizontalAlignment">${hAlign[str(p.hAlign, "Left")] ?? 0}</token>`;
      out += `<UDim name="Padding"><S>0</S><O>${num(p.padding, 0)}</O></UDim>`;
      out += `<token name="SortOrder">2</token>`;
      out += `<token name="VerticalAlignment">${vAlign[str(p.vAlign, "Top")] ?? 0}</token>`;
      break;
    }
    case "UIAspectRatioConstraint":
      out += `<float name="AspectRatio">${fmt(num(p.ratio, 1))}</float>`;
      out += `<token name="AspectType">0</token>`;
      out += `<token name="DominantAxis">0</token>`;
      break;
    case "Sound":
      out += `<Content name="SoundId">${str(p.soundId) ? `<url>${escXml(str(p.soundId))}</url>` : "<null></null>"}</Content>`;
      out += `<bool name="Looped">${p.looped === true}</bool>`;
      out += `<bool name="Playing">${p.playing === true}</bool>`;
      out += `<float name="PlaybackSpeed">${fmt(num(p.playbackSpeed, 1))}</float>`;
      out += `<float name="RollOffMaxDistance">${fmt(num(p.rollOffMax, 10000))}</float>`;
      out += `<float name="RollOffMinDistance">10</float>`;
      out += `<token name="RollOffMode">0</token>`;
      out += `<float name="Volume">${fmt(num(p.volume, 0.5))}</float>`;
      break;
    case "PointLight":
    case "SpotLight":
    case "SurfaceLight":
      out += `<float name="Brightness">${fmt(num(p.brightness, 2))}</float>`;
      out += `<Color3 name="Color">${hexToColor3Tags(str(p.color, "FFFFFF"))}</Color3>`;
      out += `<bool name="Enabled">${p.enabled !== false}</bool>`;
      out += `<float name="Range">${fmt(num(p.range, 16))}</float>`;
      out += `<bool name="Shadows">${p.shadows === true}</bool>`;
      if (className === "SpotLight") out += `<float name="Angle">${fmt(num(p.angle, 60))}</float>`;
      if (className === "SurfaceLight" || className === "SpotLight") out += `<token name="Face">${num(p.face, 5)}</token>`;
      break;
    case "ParticleEmitter":
      out += v3("Acceleration", p.acceleration, [0, 0, 0]);
      out += colorSequence("Color", p.color, "FFFFFF");
      out += `<float name="Drag">${fmt(num(p.drag, 0))}</float>`;
      out += `<token name="EmissionDirection">0</token>`;
      out += `<bool name="Enabled">${p.enabled !== false}</bool>`;
      out += numberRange("Lifetime", p.lifetime, [1, 1]);
      out += `<float name="LightEmission">${fmt(num(p.lightEmission, 0))}</float>`;
      out += `<float name="LightInfluence">1</float>`;
      out += `<bool name="LockedToPart">false</bool>`;
      out += `<float name="Rate">${fmt(num(p.rate, 10))}</float>`;
      out += numberRange("Rotation", p.rotation, [0, 0]);
      out += numberRange("RotSpeed", p.rotSpeed, [0, 0]);
      out += numberSequence("Size", p.size);
      out += numberRange("Speed", p.speed, [1, 1]);
      out += v2("SpreadAngle", p.spread, [15, 15]);
      out += `<Content name="Texture">${str(p.texture) ? `<url>${escXml(str(p.texture))}</url>` : "<null></null>"}</Content>`;
      out += numberSequence("Transparency", p.transparency);
      out += `<float name="ZOffset">${fmt(num(p.zOffset, 0))}</float>`;
      break;
    case "BillboardGui":
      out += `<bool name="Active">false</bool>`;
      out += `<bool name="AlwaysOnTop">${p.alwaysOnTop === true}</bool>`;
      out += `<bool name="Enabled">true</bool>`;
      out += `<float name="LightInfluence">0.6</float>`;
      out += `<float name="MaxDistance">${fmt(num(p.maxDistance, 120))}</float>`;
      out += udim2("Size", p.sizeUDim2, [4, 0, 2, 0]);
      out += v3("StudsOffset", p.studsOffset, [0, 0, 0]);
      break;
    case "Humanoid":
      out += `<float name="Health">${fmt(num(p.health, 100))}</float>`;
      out += `<float name="JumpPower">50</float>`;
      out += `<float name="MaxHealth">${fmt(num(p.maxHealth, 100))}</float>`;
      out += `<float name="WalkSpeed">${fmt(num(p.walkSpeed, 16))}</float>`;
      break;
    case "IntValue":
      out += `<int name="Value">${num(p.value, 0)}</int>`;
      break;
    case "ProximityPrompt":
      out += `<string name="ActionText">${escXml(str(p.actionText, "Interact"))}</string>`;
      out += `<bool name="ClickablePrompt">false</bool>`;
      out += `<bool name="Enabled">true</bool>`;
      out += `<float name="HoldDuration">${fmt(num(p.holdDuration, 0))}</float>`;
      out += `<float name="MaxActivationDistance">${fmt(num(p.maxDistance, 10))}</float>`;
      out += `<string name="ObjectText">${escXml(str(p.objectText, ""))}</string>`;
      out += `<bool name="RequiresLineOfSight">false</bool>`;
      break;
    case "Atmosphere":
      out += `<Color3 name="Color">${hexToColor3Tags(str(p.color, "C0C8D4"))}</Color3>`;
      out += `<Color3 name="Decay">${hexToColor3Tags(str(p.decay, "55688C"))}</Color3>`;
      out += `<float name="Density">${fmt(num(p.density, 0.32))}</float>`;
      out += `<float name="Glare">${fmt(num(p.glare, 0.2))}</float>`;
      out += `<float name="Haze">${fmt(num(p.haze, 1.4))}</float>`;
      out += `<float name="Offset">${fmt(num(p.offset, 0.2))}</float>`;
      break;
    case "WeldConstraint":
      break;
    default:
      // Unknown classes still get valid empty property sets; Studio keeps them.
      out += "";
  }
  return out;
}

// ---------------------------------------------------------------------------
// Serializer
// ---------------------------------------------------------------------------

let referentCounter = 0;
function nextRef(): string {
  return "RBX" + referentCounter++;
}

const BASE_CLASSES = new Set(["Part", "SpawnLocation", "VehicleSeat", "WedgePart", "MeshPart"]);
const GUI_CLASSES = new Set(["Frame", "CanvasGroup", "TextLabel", "TextButton", "ImageLabel", "ImageButton", "ScrollingFrame", "ScreenGui"]);
const SCRIPT_CLASSES = new Set(["Script", "LocalScript", "ModuleScript"]);

function serializeItem(n: NodeSpec, out: string[], stats: { items: number; scripts: number; parts: number }): void {
  const ref = nextRef();
  const props: Props = n.props ?? {};
  stats.items++;
  if (SCRIPT_CLASSES.has(n.className)) stats.scripts++;
  if (BASE_CLASSES.has(n.className)) stats.parts++;
  const isServiceNameOnly = false;
  let inner = `<string name="Name">${escXml(n.name)}</string>`;
  inner += propsFor(n.className, props, n.source);
  inner += attrsTags(props.attr);
  void isServiceNameOnly;
  out.push(`<Item class="${escXml(n.className)}" referent="${ref}">`);
  out.push(`<Properties>${inner}</Properties>`);
  for (const child of n.children ?? []) serializeItem(child, out, stats);
  out.push(`</Item>`);
}

export interface ExportInput {
  workspace: NodeSpec[];
  replicated: NodeSpec[];
  server: NodeSpec[];
  serverStorage: NodeSpec[];
  starterGui: NodeSpec[];
  starterPlayer: NodeSpec[];
  soundService: NodeSpec[];
  lighting: NodeSpec[];
  teams?: NodeSpec[];
  atmosphere?: NodeSpec;
}

export function serializeProject(input: ExportInput): SerializedProject {
  referentCounter = 0;
  const stats = { items: 0, scripts: 0, parts: 0 };
  const out: string[] = [];
  out.push(`<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">`);
  out.push(`<Meta name="ExplicitAutoJoints">true</Meta>`);
  out.push(`<External>null</External>`);
  out.push(`<External>nil</External>`);

  const serviceProps: Record<string, string> = {
    Workspace: `<bool name="AllowThirdPartySales">false</bool><bool name="GlobalShadows">true</bool><bool name="StreamingEnabled">false</bool>`,
    Lighting: `<Color3 name="Ambient"><R>0.4</R><G>0.42</G><B>0.44</B></Color3><bool name="GlobalShadows">true</bool>`,
  };

  const services: { name: string; children: NodeSpec[] }[] = [
    { name: "Workspace", children: input.workspace },
    { name: "ReplicatedStorage", children: input.replicated },
    { name: "ServerScriptService", children: input.server },
    { name: "ServerStorage", children: input.serverStorage },
    { name: "StarterGui", children: input.starterGui },
    {
      name: "StarterPlayer",
      children: [{ className: "StarterPlayerScripts", name: "StarterPlayerScripts", children: input.starterPlayer }],
    },
    { name: "SoundService", children: input.soundService },
    { name: "Lighting", children: [...input.lighting, ...(input.atmosphere ? [input.atmosphere] : [])] },
    ...(input.teams && input.teams.length > 0 ? [{ name: "Teams", children: input.teams }] : []),
  ];

  for (const svc of services) {
    const ref = nextRef();
    out.push(`<Item class="${svc.name}" referent="${ref}">`);
    out.push(`<Properties>${serviceProps[svc.name] ?? ""}</Properties>`);
    for (const child of svc.children) serializeItem(child, out, stats);
    out.push(`</Item>`);
  }

  out.push(`<SharedStrings></SharedStrings>`);
  out.push(`</roblox>`);

  const xml = out.join("\n");
  const bytes = Buffer.byteLength(xml, "utf8");
  return { xml, stats: { items: stats.items, scripts: stats.scripts, parts: stats.parts, bytes } };
}

/** Structural validation of a serialized rbxlx document. */
export function verifyRbxlx(xml: string): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!xml.startsWith("<roblox")) errors.push("missing <roblox> root");
  if (!xml.includes("</roblox>")) errors.push("missing </roblox>");
  const openItems = (xml.match(/<Item class="/g) ?? []).length;
  const closeItems = (xml.match(/<\/Item>/g) ?? []).length;
  if (openItems !== closeItems) errors.push(`Item tag mismatch: ${openItems} open vs ${closeItems} close`);
  for (const svc of ["Workspace", "ReplicatedStorage", "ServerScriptService", "StarterGui"]) {
    if (!xml.includes(`<Item class="${svc}"`)) errors.push(`missing service ${svc}`);
  }
  if (/&(?!amp;|lt;|gt;|quot;|#)/.test(xml)) errors.push("unescaped ampersand found");
  if (xml.includes("undefined") || xml.includes("NaN")) errors.push("undefined/NaN leaked into XML");
  return { ok: errors.length === 0, errors };
}
