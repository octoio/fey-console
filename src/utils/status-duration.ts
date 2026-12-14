/**
 * A status that owns its duration lasts that long whatever applies it (fey-rs #559): an application of it carries no
 * Chrono duration of its own, the same rule as fey-data's `Status_check.owned_duration_error_messages`.
 */

/** The seconds of every status that owns its duration, by status id, gathered by the scanner. */
export type StatusDurations = Record<string, number>;

/** Adds the duration `json` (one entity definition file) owns, if it is a status that owns one. */
export const collectStatusDurations = (
  durations: StatusDurations,
  json: { type?: string; id?: string; entity?: Record<string, unknown> },
): void => {
  const duration = json.entity?.duration;
  if (json.type === "Status" && json.id && typeof duration === "number") durations[json.id] = duration;
};
