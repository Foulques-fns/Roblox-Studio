// Re-export hub to avoid circular imports between store/orchestrator and types.
export type { NodeSpec, PlanTask, StreamEvent, IntentSpec, SnapshotNode, ProjectSnapshot } from "@/lib/types";
export interface TreeLike {
  id: string;
  parentId: string | null;
  className: string;
  name: string;
}
