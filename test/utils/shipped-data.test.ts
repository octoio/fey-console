import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GENERATOR_ATD, SHIPPED_JSON_DIR, siblingCandidates } from "@test-utils/shipped-data";

describe("siblingCandidates", () => {
  it("siblingCandidates gives the classic sibling, the worktree of the same name, then the main checkout", () => {
    const root = join("/w", "worktrees", "fey-console", "abc");
    expect(siblingCandidates(root, "fey-rs", "data/json")).toEqual([
      join("/w", "worktrees", "fey-console", "fey-rs", "data/json"),
      join("/w", "worktrees", "fey-rs", "abc", "data/json"),
      join("/w", "fey-rs", "data/json"),
    ]);
  });

  const root = resolve(__dirname, "../..");
  const hasMainCheckout =
    existsSync(resolve(root, "../../..", "fey-rs")) ||
    existsSync(resolve(root, "../../..", "fey-data"));

  it.skipIf(!hasMainCheckout)(
    "from a worktree the shipped data is found",
    () => {
      expect(SHIPPED_JSON_DIR).toBeDefined();
      expect(GENERATOR_ATD).toBeDefined();
    },
  );
});
