import type { EntityReference } from "@models/common.types";
import { ALL_DAMAGE_KINDS } from "@models/effect.types";
import type { Status } from "@models/status.types";
import { TriggerEffect, TriggerOn } from "@models/trigger.types";
import {
  effectsOf,
  ownedTriggers,
  type EntityJson,
} from "@utils/owned-triggers";

/**
 * The spread and imbue effects of a trigger (fey-rs#967), the same as fey-data's `validate_trigger_effect`,
 * `validate_trigger`, `validate_triggers` and `Status_check.imbue_error_messages`: a spread answers a Hit and has
 * scalers; an imbue answers a CastFinish and has marks, each a status of an element, no two the same, that does not end by
 * itself; an imbued hit has no kind of its own and an imbue beside it.
 */

const DOES = [
  "hit",
  "status",
  "skill",
  "summon",
  "echo",
  "spread",
  "imbue",
  "collapse",
  "gold",
] as const;

function effectProblems(on: TriggerOn, effect: TriggerEffect): string[] {
  const { hit, spread, imbue, imbued } = effect;
  const problems: string[] = [];
  if (
    (spread || imbue) &&
    DOES.filter((what) => effect[what] != null).length !== 1
  )
    problems.push("an effect does exactly one thing");
  if (spread && on !== TriggerOn.Hit)
    problems.push("a spread needs a Hit trigger");
  if (spread && !spread.scalers?.length)
    problems.push("a spread needs scalers");
  if (imbue && on !== TriggerOn.CastFinish)
    problems.push("an imbue needs a CastFinish trigger");
  const ids = (imbue?.marks ?? []).map((mark) => mark.id);
  if (imbue && (ids.length === 0 || new Set(ids).size !== ids.length))
    problems.push("an imbue needs marks, none twice");
  if (imbued && (!hit || hit.kind != null))
    problems.push("imbued needs a hit without a kind of its own");
  return problems;
}

/** Keep the marks until every status has been read. */
export class ImbueRules {
  private statuses: Record<string, Status> = {};
  private marks: { where: string; marks: EntityReference[] }[] = [];
  private found: string[] = [];

  collect(json: EntityJson) {
    const { type, id, entity } = json;
    if (type === "Status" && id && entity)
      this.statuses[id] = entity as unknown as Status;
    for (const { where, triggers } of ownedTriggers(json)) {
      const effects = triggers.flatMap(effectsOf);
      for (const trigger of triggers)
        for (const effect of effectsOf(trigger))
          this.found.push(
            ...effectProblems(trigger.on, effect).map(
              (problem) => `${where}: ${trigger.key}: ${problem}`,
            ),
          );
      if (
        effects.some(({ imbued }) => imbued) &&
        !effects.some(({ imbue }) => imbue)
      )
        this.found.push(`${where}: an imbued hit needs an imbue beside it`);
      for (const { imbue } of effects)
        if (imbue?.marks) this.marks.push({ where, marks: imbue.marks });
    }
  }

  private markProblems(marks: EntityReference[]): string[] {
    const known = marks.flatMap((mark) => {
      const status = this.statuses[mark.id];
      return status ? [{ key: mark.key, status }] : [];
    });
    return known.flatMap(({ key, status: { kind, duration, stack } }) => {
      if (!kind || kind === "Physical" || !ALL_DAMAGE_KINDS.includes(kind))
        return [`the mark ${key} has no element (its kind)`];
      if (known.filter((other) => other.status.kind === kind).length > 1)
        return [`the mark ${key} has the element of another mark`];
      return duration != null || stack?.decay === true
        ? [`the mark ${key} ends by itself`]
        : [];
    });
  }

  problems(): string[] {
    return [
      ...this.found,
      ...this.marks.flatMap(({ where, marks }) =>
        this.markProblems(marks).map((problem) => `${where}: ${problem}`),
      ),
    ];
  }
}
