import type { IntentSpec, NodeSpec } from "@/lib/types";
import type { MonetizationSpec } from "@/lib/gen/monet";

export interface BuildInput {
  intent: IntentSpec;
  seed: string;
}

export interface GameBuild {
  workspace: NodeSpec[];
  replicated: NodeSpec[]; // appended into ReplicatedStorage
  server: NodeSpec[]; // ServerScriptService
  serverStorage: NodeSpec[];
  starterPlayer: NodeSpec[]; // StarterPlayer > StarterPlayerScripts
  starterGui: NodeSpec[];
  soundService: NodeSpec[];
  lighting: NodeSpec[];
  monetization: MonetizationSpec;
  notes: string[]; // human-readable build notes for the final report
}
