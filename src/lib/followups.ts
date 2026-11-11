import type { TreeNode } from "@/lib/analysis";
import { rng as rngImpl } from "@/lib/gen/world";
import type { Palette } from "@/lib/gen/builder";

export const rng = rngImpl;

/** Find the Z where the winner pad sits so appended stages extend after it. */
export function obbyStageZProbe(nodes: TreeNode[]): { baseZ: number } {
  let minZ = -40;
  let maxStage = 0;
  for (const n of nodes) {
    const m = /^Checkpoint_(\d+)$/.exec(n.name);
    if (m) maxStage = Math.max(maxStage, Number(m[1]));
    if (n.name === "WinnerPad" && Array.isArray((n.props as Record<string, unknown>).pos)) {
      const pos = (n.props as Record<string, unknown>).pos as number[];
      minZ = Math.min(minZ, pos[2]);
    }
    if ((n.props as Record<string, unknown>)?.pos && Array.isArray((n.props as Record<string, unknown>).pos)) {
      const pz = ((n.props as Record<string, unknown>).pos as number[])[2];
      if (n.name.startsWith("CheckpointPad_") || n.name.startsWith("Stage")) {
        minZ = Math.min(minZ, pz);
      }
    }
  }
  return { baseZ: minZ - 30 };
}

export type { Palette };
