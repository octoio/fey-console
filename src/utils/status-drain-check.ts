/**
 * The drain of a status application (#803), the same as fey-data's `validate_status_effect` and
 * `Status_check.drain_error_messages`: a share above 0 and at most 5, never on a dispel, and only on a status that ticks
 * damage, else there is nothing to drain.
 */

/** Whether each status of the scanned folder ticks damage, by status id. */
export type DamageTicks = Record<string, boolean>;

type Application = {
  where: string;
  status: { id: string; key?: string };
  drain: unknown;
  dispel?: unknown;
};

/** Keep the applications with a drain until every status has been read. */
export class StatusDrainRules {
  readonly damageTicks: DamageTicks = {};
  private applications: Application[] = [];

  collect({
    type,
    id,
    key,
    entity,
  }: {
    type?: string;
    id?: string;
    key?: string;
    entity?: Record<string, unknown>;
  }) {
    if (type === "Status" && id) {
      const mechanic = entity?.mechanic as
        | { type?: string; hit?: string }
        | undefined;
      this.damageTicks[id] =
        mechanic?.type === "HitOverTime" && mechanic.hit === "Damage";
    }
    this.find(`${type} ${key}`, entity);
  }

  private find(where: string, value: unknown) {
    if (!value || typeof value !== "object") return;
    const { status, drain, dispel } = value as Partial<Application>;
    if (drain != null && typeof status?.id === "string")
      this.applications.push({ where, status, drain, dispel });
    for (const child of Object.values(value)) this.find(where, child);
  }

  problems(): string[] {
    return this.applications.flatMap(({ where, status, drain, dispel }) => {
      const what = `${where}: its drain with status ${status.key ?? status.id}`;
      return [
        ...(typeof drain === "number" && drain > 0 && drain <= 5
          ? []
          : [`${what} is ${drain}, it must be above 0 and at most 5`]),
        ...(dispel === true
          ? [`${what} is on a dispel, which cannot drain`]
          : []),
        ...(this.damageTicks[status.id] === false
          ? [`${what} is on a status that ticks no damage`]
          : []),
      ];
    });
  }
}
