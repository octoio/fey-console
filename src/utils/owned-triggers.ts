import type { Trigger, TriggerEffect } from "@models/trigger.types";

export type EntityJson = { type?: string; id?: string; key?: string; entity?: Record<string, unknown> };

/** The triggers of one owner and what to call it in a problem. */
export type OwnedTriggers = { where: string; triggers: Trigger[]; item?: boolean };

type Passive = { key?: string; triggers?: unknown };

type Family = { kind?: string; weapon_triggers?: unknown; step_triggers?: unknown };

const listOf = <T>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);

export const effectsOf = ({ effects }: Trigger) => listOf<TriggerEffect>(effects);

/** Every owner of triggers in an entity: the entity itself, each passive of a Balance, and each of its prefix families
 * (as in fey-data's `validate_prefix`, the weapon and the step triggers of a family are one owner's). */
export function ownedTriggers({ type, key, entity }: EntityJson): OwnedTriggers[] {
  const where = `${type} ${key}`;
  const families = listOf<Family>((entity?.prefix as { families?: unknown } | undefined)?.families);
  return [
    { where, item: type === "Weapon" || type === "Equipment", triggers: listOf<Trigger>(entity?.triggers) },
    ...listOf<Passive>(entity?.passives).map(({ key: passive, triggers }) => ({
      where: `${where}: ${passive}`,
      item: true,
      triggers: listOf<Trigger>(triggers),
    })),
    ...families.map((family) => ({
      where: `${where}: ${family.kind}`,
      triggers: [...listOf<Trigger>(family.weapon_triggers), ...listOf<Trigger>(family.step_triggers)],
    })),
  ].filter(({ triggers }) => triggers.length > 0);
}
