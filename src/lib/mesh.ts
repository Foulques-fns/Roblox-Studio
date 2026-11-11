// OBJ mesh generator — real geometry. If a local Blender binary is configured
// (BLENDER_PATH), the caller should prefer it; these primitives are the honest,
// deterministic fallback that produces valid Wavefront OBJ data.

export interface MeshResult {
  name: string;
  obj: string;
  vertices: number;
  faces: number;
  engine: "blender" | "procedural";
  note: string;
}

function header(name: string): { v: string[]; f: string[]; push: (x: number, y: number, z: number) => number } {
  const v: string[] = [];
  const f: string[] = [];
  return {
    v,
    f,
    push: (x, y, z) => {
      v.push(`v ${r3(x)} ${r3(y)} ${r3(z)}`);
      return v.length; // 1-indexed vertex
    },
  };
}

const r3 = (n: number) => Math.round(n * 100000) / 100000;

export function objCrystal(size = 1): MeshResult {
  const g = header("Crystal");
  const s = size;
  const top = g.push(0, 2.2 * s, 0);
  const bot = g.push(0, -1.1 * s, 0);
  const ring: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ring.push(g.push(Math.cos(a) * s, 0, Math.sin(a) * s));
  }
  for (let i = 0; i < 6; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 6];
    g.f.push(`f ${top} ${a} ${b}`);
    g.f.push(`f ${bot} ${b} ${a}`);
  }
  const obj = `o Crystal\n${g.v.join("\n")}\n${g.f.join("\n")}\n`;
  return { name: "Crystal", obj, vertices: g.v.length, faces: g.f.length, engine: "procedural", note: "Hexagonal bipyramid crystal (12 faces)" };
}

export function objRock(size = 1, seed = 7): MeshResult {
  // Icosahedron with hash-perturbed vertices
  const t = (1 + Math.sqrt(5)) / 2;
  const base: [number, number, number][] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  const facesIdx = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const g = header("Rock");
  base.forEach(([x, y, z], i) => {
    const h = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) - 0.5) * 0.42;
    const len = Math.hypot(x, y, z);
    g.push((x / len) * size * k, (y / len) * size * k, (z / len) * size * k);
  });
  for (const [a, b, c] of facesIdx) g.f.push(`f ${a + 1} ${b + 1} ${c + 1}`);
  const obj = `o Rock\n${g.v.join("\n")}\n${g.f.join("\n")}\n`;
  return { name: "Rock", obj, vertices: g.v.length, faces: g.f.length, engine: "procedural", note: "Perturbed icosahedron boulder (20 faces)" };
}

export function objWedge(w = 4, h = 2, d = 4): MeshResult {
  const g = header("Wedge");
  const hw = w / 2, hd = d / 2;
  const a = g.push(-hw, 0, -hd);
  const b = g.push(hw, 0, -hd);
  const c = g.push(hw, 0, hd);
  const dd = g.push(-hw, 0, hd);
  const e = g.push(-hw, h, hd);
  const f = g.push(hw, h, hd);
  g.f.push(`f ${a} ${b} ${c} ${dd}`); // bottom
  g.f.push(`f ${dd} ${c} ${f} ${e}`); // slope
  g.f.push(`f ${a} ${dd} ${e}`);      // left tri
  g.f.push(`f ${b} ${f} ${c}`);       // right tri
  g.f.push(`f ${a} ${e} ${f} ${b}`);  // back
  const obj = `o Wedge\n${g.v.join("\n")}\n${g.f.join("\n")}\n`;
  return { name: "Wedge", obj, vertices: g.v.length, faces: g.f.length, engine: "procedural", note: "Ramp wedge prism" };
}

export function objLowPolyTree(h = 8): MeshResult {
  const g = header("LowPolyTree");
  const seg = 6;
  const trunkR = 0.35;
  let prev: number[] = [];
  for (let ring = 0; ring <= 1; ring++) {
    const y = ring * h * 0.45;
    const cur: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      cur.push(g.push(Math.cos(a) * trunkR, y, Math.sin(a) * trunkR));
    }
    if (ring > 0) for (let i = 0; i < seg; i++) g.f.push(`f ${prev[i]} ${prev[(i + 1) % seg]} ${cur[(i + 1) % seg]} ${cur[i]}`);
    prev = cur;
  }
  // canopy: two stacked cones
  for (let layer = 0; layer < 2; layer++) {
    const baseY = h * 0.45 + layer * h * 0.22;
    const radius = h * 0.34 - layer * h * 0.1;
    const apex = g.push(0, baseY + h * 0.3, 0);
    const ring: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      ring.push(g.push(Math.cos(a) * radius, baseY, Math.sin(a) * radius));
    }
    for (let i = 0; i < seg; i++) g.f.push(`f ${apex} ${ring[i]} ${ring[(i + 1) % seg]}`);
  }
  const obj = `o LowPolyTree\n${g.v.join("\n")}\n${g.f.join("\n")}\n`;
  return { name: "LowPolyTree", obj, vertices: g.v.length, faces: g.f.length, engine: "procedural", note: "Two-layer cone canopy over a segmented trunk" };
}

export function generateMesh(kind: string): MeshResult {
  switch (kind) {
    case "crystal": return objCrystal();
    case "rock": return objRock();
    case "wedge": return objWedge();
    case "tree": return objLowPolyTree();
    default: return objRock();
  }
}

export const MESH_KINDS = ["rock", "crystal", "wedge", "tree"] as const;
