import { describe, it, expect } from "vitest";
import {
  ModelAnchorPosition,
  ALL_MODEL_ANCHOR_POSITIONS,
  ModelVariant,
  ALL_MODEL_VARIANTS,
} from "@models/model.types";

describe("model.types", () => {
  describe("ModelAnchorPosition enum", () => {
    it("should have correct number of anchor positions", () => {
      expect(ALL_MODEL_ANCHOR_POSITIONS).toHaveLength(6);
    });

    it("should include all anchor positions", () => {
      const expectedPositions = [
        "BackAnchor",
        "HipLeftAnchor",
        "HipRightAnchor",
        "MainHandAnchor",
        "OffHandAnchor",
        "TwoHandAnchor",
      ];
      expect(ALL_MODEL_ANCHOR_POSITIONS).toEqual(expectedPositions);
    });

    it("should be sorted alphabetically", () => {
      const sortedPositions = [...ALL_MODEL_ANCHOR_POSITIONS].sort();
      expect(ALL_MODEL_ANCHOR_POSITIONS).toEqual(sortedPositions);
    });

    it("should have hand anchor positions", () => {
      expect(ModelAnchorPosition.MainHandAnchor).toBe("MainHandAnchor");
      expect(ModelAnchorPosition.OffHandAnchor).toBe("OffHandAnchor");
      expect(ModelAnchorPosition.TwoHandAnchor).toBe("TwoHandAnchor");
    });
  });

  describe("ModelVariant enum", () => {
    it("should have correct values", () => {
      expect(ModelVariant.Primary).toBe("Primary");
      expect(ModelVariant.Sheathed).toBe("Sheathed");
    });

    it("should have all values in ALL_MODEL_VARIANTS", () => {
      expect(ALL_MODEL_VARIANTS).toEqual([
        ModelVariant.Primary,
        ModelVariant.Sheathed,
      ]);
    });

    it("should have correct number of model variants", () => {
      expect(ALL_MODEL_VARIANTS).toHaveLength(2);
    });
  });

  describe("Constants validation", () => {
    it("should have consistent enum values and arrays", () => {
      // Verify that ALL_* arrays contain exactly the enum values
      const anchorPositionValues = Object.values(ModelAnchorPosition);
      const sortedAnchorValues = anchorPositionValues.sort();
      expect(ALL_MODEL_ANCHOR_POSITIONS).toEqual(sortedAnchorValues);

      const variantValues = Object.values(ModelVariant);
      expect(ALL_MODEL_VARIANTS).toEqual(variantValues);
    });

    it("should not have duplicate values in arrays", () => {
      const uniqueAnchorPositions = [...new Set(ALL_MODEL_ANCHOR_POSITIONS)];
      expect(uniqueAnchorPositions).toHaveLength(
        ALL_MODEL_ANCHOR_POSITIONS.length,
      );

      const uniqueVariants = [...new Set(ALL_MODEL_VARIANTS)];
      expect(uniqueVariants).toHaveLength(ALL_MODEL_VARIANTS.length);
    });
  });
});
