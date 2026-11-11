export { part, model, hex } from "@/lib/gen/builder";
export type { Palette } from "@/lib/gen/builder";
import { hex } from "@/lib/gen/builder";
import type { Hex, NodeSpec } from "@/lib/types";

/** Billboard title text (same contract as world.billboardText, re-exported here to avoid cycles). */
export function billboardlessText(text: string, color: Hex): NodeSpec {
  return {
    className: "BillboardGui",
    name: "LabelGui",
    props: { sizeUDim2: [10, 0, 2.4, 0], studsOffset: [0, 2, 0], maxDistance: 90, alwaysOnTop: false },
    children: [{
      className: "TextLabel", name: "Text",
      props: { sizeUDim2: [1, 0, 1, 0], bgTransparency: 1, text, textColor: hex(color), textScaled: true, font: "SourceSansBold", textStrokeTransparency: 0.6, textStrokeColor: "101018" },
    }],
  };
}
