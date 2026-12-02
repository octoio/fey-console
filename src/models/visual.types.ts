import { ModelAnchorPosition } from "./model.types";

// Presentation layer of a weapon, equipment item or monster (visual.atd).
export interface VisualLayer {
  layer: string;
  socket?: ModelAnchorPosition;
  sort: number;
}
