import { DamageKind } from "./effect.types";

// Presentation layer of a monster (visual.atd).
export interface VisualLayer {
  layer: string;
  sort: number;
}

// Presentation layer of a weapon or equipment item, and the element it shows on itself (visual.atd).
export interface ItemVisual extends VisualLayer {
  element?: Exclude<DamageKind, "Physical">;
}
