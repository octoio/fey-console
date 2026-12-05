/**
 * The block's shares (#24), the same as fey-data's: a character's `block_chance` (stat_sheet, stat.atd) and the
 * Global balance's `block_taken` (balance.atd) are refused outside 0 to 1, with the messages below.
 */

/** Whether `x` is a share fey-data accepts: finite, from 0 to 1. */
export const isShare = (x: number): boolean =>
  Number.isFinite(x) && x >= 0 && x <= 1;

/** What is wrong with the block numbers of `json` (one entity definition file), one message each. */
export const blockShareProblems = (json: {
  type?: string;
  key?: string;
  entity?: Record<string, unknown>;
}): string[] => {
  const entity = json.entity;
  if (!entity) return [];
  if (json.type === "Character") {
    const sheet = entity.stat_sheet as { block_chance?: number } | undefined;
    const chance = sheet?.block_chance;
    return chance === undefined || isShare(chance)
      ? []
      : [`Character ${json.key}: its block_chance ${chance} is outside 0 to 1`];
  }
  if (json.type === "Balance") {
    const taken = entity.block_taken as number | undefined;
    return taken !== undefined && isShare(taken)
      ? []
      : [`Balance ${json.key}: its block_taken ${taken} is outside 0 to 1`];
  }
  return [];
};
