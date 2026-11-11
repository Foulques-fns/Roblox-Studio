// Real 3D urban geometry: skyscrapers with curtain-wall facades and setbacks,
// apartment blocks with balconies, sidewalks, bridges, tunnels, stairs, and
// parked vehicles. Everything is genuine multi-part geometry — never images.
import { part, model, type Palette } from "@/lib/gen/builder";
import { lampPost } from "@/lib/gen/world";
import type { NodeSpec } from "@/lib/types";

const R = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Skyscraper: lobby, curtain-wall body with window ribbon rows, setbacks, crown
// ---------------------------------------------------------------------------
export function skyscraper(p: Palette, x: number, z: number, rand: () => number, opts: { floors?: number; w?: number; d?: number; ruined?: boolean } = {}): NodeSpec {
  const floors = opts.floors ?? 10 + Math.floor(rand() * 8);
  const w = opts.w ?? 26;
  const d = opts.d ?? 26;
  const floorH = 7;
  const children: NodeSpec[] = [];
  const glass = rand() < 0.5 ? "9EC8DF" : "7FB2C9";
  const frame = p.secondary;

  // street slab + lobby podium
  children.push(part({ name: "Lot", pos: [x, 0.15, z], size: [w + 12, 0.3, d + 12], color: p.path, material: "Concrete", castShadow: false }));
  children.push(part({ name: "Podium", pos: [x, 5, z], size: [w + 4, 10, d + 4], color: frame, material: "Concrete" }));
  // lobby glass + entrance canopy
  children.push(part({ name: "LobbyGlass", pos: [x, 4.4, z + d / 2 + 2.06], size: [w - 6, 7.4, 0.3], color: glass, material: "Glass", transparency: 0.35 }));
  children.push(part({ name: "Canopy", pos: [x, 9.6, z + d / 2 + 4.6], size: [w - 4, 0.8, 5.4], color: frame, material: "Metal" }));
  children.push(part({ name: "DoorGlow", pos: [x, 3.4, z + d / 2 + 2.26], size: [6, 6, 0.2], color: p.accent, material: "Neon", castShadow: false }));

  // main tower with setback at 60% height
  const setbackFloor = Math.floor(floors * 0.62);
  const y0 = 10;
  for (let f = 0; f < floors; f++) {
    const isSetBack = f >= setbackFloor;
    const fw = isSetBack ? w * 0.72 : w;
    const fd = isSetBack ? d * 0.72 : d;
    const fy = y0 + f * floorH + floorH / 2;
    children.push(part({
      name: `Slab_${f}`,
      pos: [x, fy, z],
      size: [fw, floorH - 0.9, fd],
      color: glass,
      material: "Glass",
      transparency: opts.ruined ? 0.5 : 0.25,
    }));
    // concrete ribbon band around each floor
    children.push(part({ name: `Band_${f}`, pos: [x, fy + floorH / 2 - 0.35, z], size: [fw + 0.6, 0.7, fd + 0.6], color: frame, material: "Concrete" }));
    if (f === setbackFloor - 1) {
      children.push(part({ name: "SetbackDeck", pos: [x, fy + floorH / 2 + 0.25, z], size: [w + 1.5, 0.5, d + 1.5], color: p.path, material: "Concrete" }));
    }
    if (opts.ruined && f > floors - 4 && rand() < 0.4) {
      children.push(part({ name: "Rubble", pos: [x + (rand() - 0.5) * w, y0 + f * floorH + 1.4, z + (rand() - 0.5) * d], size: [4 + rand() * 4, 2.6, 3 + rand() * 3], color: "4A4D52", material: "Concrete", rot: [0, rand() * 360, rand() * 20 - 10] }));
    }
  }
  const roofY = y0 + floors * floorH;
  const topW = floors * 0.62 <= floors ? w * 0.72 : w;
  children.push(part({ name: "RoofCrown", pos: [x, roofY + 1.4, z], size: [topW + 1, 2.8, topW + 1], color: frame, material: "Metal" }));
  children.push(part({ name: "Antenna", pos: [x, roofY + 12, z], size: [0.8, 18, 0.8], color: "3A3F4A", material: "Metal" }));
  children.push(part({ name: "BeaconLight", pos: [x, roofY + 21.2, z], size: [1.6, 1.6, 1.6], color: "FF3B30", material: "Neon", shape: "Ball", castShadow: false }));
  return model(`Tower_${Math.round(x)}_${Math.round(z)}`, children);
}

// ---------------------------------------------------------------------------
// Apartment block with balconies + window grid + ground shops
// ---------------------------------------------------------------------------
export function apartment(p: Palette, x: number, z: number, rand: () => number, opts: { floors?: number; ruined?: boolean } = {}): NodeSpec {
  const floors = opts.floors ?? 3 + Math.floor(rand() * 4);
  const w = 30, d = 18, floorH = 8, wallT = 1;
  const children: NodeSpec[] = [];
  const totalH = 6 + floors * floorH;
  children.push(part({ name: "Lot", pos: [x, 0.15, z], size: [w + 14, 0.3, d + 14], color: p.path, material: "Concrete", castShadow: false }));
  // ground shopfront band
  children.push(part({ name: "ShopBand", pos: [x, 3, z], size: [w, 6, d], color: p.wall, material: p.wallMaterial }));
  children.push(part({ name: "ShopGlass", pos: [x, 2.8, z + d / 2 + 0.05], size: [w - 4, 4.4, 0.3], color: "BEE3F8", material: "Glass", transparency: 0.3 }));
  children.push(part({ name: "ShopFrameA", pos: [x - w / 3, 2.8, z + d / 2 + 0.4], size: [0.6, 5, 0.9], color: p.primary, material: "SmoothPlastic" }));
  children.push(part({ name: "ShopFrameB", pos: [x + w / 3, 2.8, z + d / 2 + 0.4], size: [0.6, 5, 0.9], color: p.primary, material: "SmoothPlastic" }));
  // body
  children.push(part({ name: "Body", pos: [x, 6 + totalH / 2, z], size: [w, totalH, d], color: opts.ruined ? "6E6A62" : p.wall, material: p.wallMaterial }));
  // windows + balconies per floor
  const cols = 5;
  for (let f = 0; f < floors; f++) {
    const wy = 6 + f * floorH + floorH * 0.55 + 3;
    for (let c = 0; c < cols; c++) {
      const wx = x - w / 2 + (c + 0.5) * (w / cols);
      children.push(part({ name: "Win", pos: [R(wx), R(wy), z + d / 2 + 0.06], size: [2.8, 3.4, 0.25], color: "BEE3F8", material: "Glass", transparency: opts.ruined ? 0.55 : 0.2 }));
      if (f > 0 && c % 2 === 1) {
        // balcony slab + thin rails
        children.push(part({ name: "Balcony", pos: [R(wx), R(wy - 2.2), z + d / 2 + 1.6], size: [4, 0.4, 2.8], color: p.path, material: "Concrete" }));
        children.push(part({ name: "BalconyRail", pos: [R(wx), R(wy - 1.2), z + d / 2 + 2.9], size: [4, 1.6, 0.18], color: "3A3F4A", material: "Metal" }));
      }
    }
  }
  // roof: parapet + water tank
  const roofY = 6 + totalH;
  children.push(part({ name: "Parapet", pos: [x, roofY + 0.6, z], size: [w + 0.8, 1.2, d + 0.8], color: p.roof, material: "Slate" }));
  children.push(part({ name: "RoofDeck", pos: [x, roofY + 0.1, z], size: [w - 0.6, 0.3, d - 0.6], color: p.path, material: "Concrete", castShadow: false }));
  children.push(part({ name: "WaterTank", pos: [x + w / 5, roofY + 3.6, z], size: [3.4, 4.4, 3.4], color: p.wood, material: "WoodPlanks", shape: "Cylinder" }));
  for (const [lx, lz] of [[-1, -1], [1, 1]] as const) {
    children.push(part({ name: "TankLeg", pos: [x + w / 5 + lx, roofY + 1.4, z + lz], size: [0.4, 2.8, 0.4], color: "3A3F4A", material: "Metal" }));
  }
  if (opts.ruined) {
    children.push(part({ name: "CrackStain", pos: [x + w / 2 + 0.06, 10, z + 3], size: [0.25, 16, 5], color: "2E2A26", material: "Concrete", rot: [0, 0, 6] }));
  }
  return model(`Apartment_${Math.round(x)}_${Math.round(z)}`, children);
}

// ---------------------------------------------------------------------------
// Sidewalk border for a rectangular lot
// ---------------------------------------------------------------------------
export function sidewalk(p: Palette, x: number, z: number, w: number, d: number): NodeSpec {
  const t = 2.2;
  return model("Sidewalk", [
    part({ name: "SW_N", pos: [x, 0.22, z - d / 2 + t / 2], size: [w, 0.35, t], color: "9AA0A6", material: "Concrete", castShadow: false }),
    part({ name: "SW_S", pos: [x, 0.22, z + d / 2 - t / 2], size: [w, 0.35, t], color: "9AA0A6", material: "Concrete", castShadow: false }),
    part({ name: "SW_W", pos: [x - w / 2 + t / 2, 0.22, z], size: [t, 0.35, d], color: "9AA0A6", material: "Concrete", castShadow: false }),
    part({ name: "SW_E", pos: [x + w / 2 - t / 2, 0.22, z], size: [t, 0.35, d], color: "9AA0A6", material: "Concrete", castShadow: false }),
  ]);
}

// ---------------------------------------------------------------------------
// Parked vehicle (decorative prop with real geometry)
// ---------------------------------------------------------------------------
export function parkedCar(x: number, z: number, yaw: number, color: string): NodeSpec {
  const rot: [number, number, number] = [0, yaw, 0];
  return model("ParkedCar", [
    part({ name: "Body", pos: [x, 1.35, z], size: [3.2, 1.3, 7], color, material: "Metal", rot }),
    part({ name: "Cabin", pos: [x, 2.35, z + 0.2], size: [2.8, 1.1, 3.4], color: "1E2430", material: "Glass", transparency: 0.25, rot }),
    part({ name: "WheelFL", pos: [x - 1.65, 0.75, z - 2.2], size: [1.5, 1.5, 0.7], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [rot[0], rot[1], 90] }),
    part({ name: "WheelFR", pos: [x + 1.65, 0.75, z - 2.2], size: [1.5, 1.5, 0.7], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [rot[0], rot[1], 90] }),
    part({ name: "WheelBL", pos: [x - 1.65, 0.75, z + 2.2], size: [1.5, 1.5, 0.7], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [rot[0], rot[1], 90] }),
    part({ name: "WheelBR", pos: [x + 1.65, 0.75, z + 2.2], size: [1.5, 1.5, 0.7], color: "12141C", material: "Plastic", shape: "Cylinder", rot: [rot[0], rot[1], 90] }),
    part({ name: "HeadlightL", pos: [x - 1, 1.5, z - 3.55], size: [0.9, 0.4, 0.15], color: "FFF7CC", material: "Neon", castShadow: false, rot }),
    part({ name: "HeadlightR", pos: [x + 1, 1.5, z - 3.55], size: [0.9, 0.4, 0.15], color: "FFF7CC", material: "Neon", castShadow: false, rot }),
    part({ name: "TaillightL", pos: [x - 1, 1.5, z + 3.55], size: [0.9, 0.4, 0.15], color: "FF3B30", material: "Neon", castShadow: false, rot }),
  ]);
}

// ---------------------------------------------------------------------------
// Stairs (real steps), bridge with piers + truss rails, tunnel with arch rings
// ---------------------------------------------------------------------------
export function stairs(p: Palette, x: number, z: number, yaw: number, steps = 8): NodeSpec {
  const children: NodeSpec[] = [];
  const stepH = 1, stepD = 1.6, width = 8;
  for (let i = 0; i < steps; i++) {
    const az = z - i * stepD;
    children.push(part({ name: `Step_${i}`, pos: [x, (i + 0.5) * stepH, az], size: [width, stepH, stepD], color: p.path, material: "Concrete", rot: [0, yaw, 0] }));
  }
  for (const side of [-1, 1]) {
    children.push(part({ name: "Rail", pos: [x + side * (width / 2 + 0.2), steps * stepH / 2 + 1.2, z - (steps * stepD) / 2], size: [0.25, 2.2, steps * stepD], color: "3A3F4A", material: "Metal", rot: [Math.atan2(steps * stepH, steps * stepD) * (180 / Math.PI), yaw, 0] }));
  }
  return model("Stairs", children);
}

export function bridge(p: Palette, x: number, z: number, length: number, yaw = 0): NodeSpec {
  const rot: [number, number, number] = [0, yaw, 0];
  const children: NodeSpec[] = [
    part({ name: "Deck", pos: [x, 8, z], size: [14, 1.6, length], color: p.secondary, material: "Asphalt", rot }),
    part({ name: "PierA", pos: [x, 3.6, z - length / 3], size: [10, 7.2, 3], color: "5A6378", material: "Concrete", rot }),
    part({ name: "PierB", pos: [x, 3.6, z + length / 3], size: [10, 7.2, 3], color: "5A6378", material: "Concrete", rot }),
  ];
  for (const side of [-1, 1]) {
    children.push(part({ name: "Rail" + side, pos: [x + side * 6.8, 9.6, z], size: [0.4, 1.6, length], color: "3A3F4A", material: "Metal", rot }));
    const n = Math.floor(length / 8);
    for (let i = 0; i <= n; i++) {
      children.push(part({ name: "Truss", pos: [x + side * 6.8, 9.0, z - length / 2 + i * (length / n)], size: [0.4, 2.6, 0.4], color: "3A3F4A", material: "Metal", rot }));
    }
  }
  return model("Bridge", children);
}

export function tunnel(p: Palette, x: number, z: number, length: number, yaw = 0): NodeSpec {
  const rot: [number, number, number] = [0, yaw, 0];
  const children: NodeSpec[] = [
    part({ name: "RoadBed", pos: [x, 0.14, z], size: [12, 0.28, length], color: p.secondary, material: "Asphalt", rot, castShadow: false }),
    part({ name: "WallL", pos: [x - 6.5, 4.5, z], size: [1.5, 9, length], color: "4A4D52", material: "Concrete", rot }),
    part({ name: "WallR", pos: [x + 6.5, 4.5, z], size: [1.5, 9, length], color: "4A4D52", material: "Concrete", rot }),
    part({ name: "Ceiling", pos: [x, 9.6, z], size: [14.5, 1.6, length], color: "4A4D52", material: "Concrete", rot }),
  ];
  const n = Math.floor(length / 10);
  for (let i = 0; i <= n; i++) {
    children.push(part({ name: "LightStrip", pos: [x, 8.6, z - length / 2 + i * (length / n)], size: [1.2, 0.3, 3], color: "FFE9B8", material: "Neon", castShadow: false, rot }));
  }
  return model("Tunnel", children);
}

// ---------------------------------------------------------------------------
// City district: a street grid of mixed lots
// ---------------------------------------------------------------------------
export function cityDistrict(p: Palette, cx: number, cz: number, rand: () => number, opts: { blocks?: number; ruined?: boolean } = {}): NodeSpec {
  const ruined = opts.ruined ?? false;
  const blocks = opts.blocks ?? 6;
  const cols = Math.ceil(Math.sqrt(blocks * 1.6));
  const lot = 64;
  const children: NodeSpec[] = [];
  const carColors = ["5B6B7C", "8A2E2E", "2E5A8A", "B8912E", "3A3F4A"];

  let i = 0;
  for (let gx = 0; gx < cols && i < blocks; gx++) {
    for (let gz = 0; gz < Math.ceil(blocks / cols) && i < blocks; gz++, i++) {
      const lx = cx + (gx - (cols - 1) / 2) * lot;
      const lz = cz + (gz - Math.ceil(blocks / cols) / 2) * lot;
      children.push(sidewalk(p, lx, lz, lot - 8, lot - 8));
      const roll = rand();
      if (roll < 0.34) children.push(skyscraper(p, lx, lz, rand, { ruined }));
      else if (roll < 0.62) children.push(apartment(p, lx, lz, rand, { ruined }));
      else {
        children.push(part({ name: "ParkPad", pos: [lx, 0.28, lz], size: [lot - 10, 0.55, lot - 10], color: p.ground, material: p.groundMaterial, castShadow: false }));
        children.push(lampPost(p, lx - 16, lz - 16));
        children.push(lampPost(p, lx + 16, lz + 16));
      }
      if (rand() < 0.7) {
        children.push(parkedCar(lx + (rand() - 0.5) * 30, lz + lot / 2 - 4, rand() < 0.5 ? 0 : 180, carColors[Math.floor(rand() * carColors.length)]));
      }
    }
  }
  return model(ruined ? "RuinedDistrict" : "CityDistrict", children);
}
