import { Participant, Race } from "@/types";

// Distances that start together
export interface StartGroup {
  laps: number[];
  plannedTime: string | null;
  startedAt: string | null;
}

export function distanceLabel(laps: number, lapDistanceM: number) {
  return `${Number(((laps * lapDistanceM) / 1000).toFixed(1))} km`;
}

export function groupLabel(group: StartGroup, lapDistanceM: number) {
  return group.laps
    .map((laps) => distanceLabel(laps, lapDistanceM))
    .join(" + ");
}

// The groups in starting order, or an empty list when everyone starts together
export function getStartGroups(race: Race): StartGroup[] {
  const planned = race.start_times ?? {};
  const started = race.group_started_at;

  if (!started) {
    const times = race.available_laps?.map((laps) => planned[laps]) ?? [];
    const startsTogether = times.includes(undefined) || new Set(times).size < 2;
    if (race.started_at || startsTogether) return [];
  }

  const distances = started
    ? Object.keys(started).map(Number)
    : race.available_laps;
  const groups = new Map<string, StartGroup>();
  for (const laps of [...distances].sort((a, b) => b - a)) {
    const plannedTime = planned[laps] ?? null;
    const startedAt = started?.[laps] ?? null;
    const key = `${plannedTime} ${startedAt}`;
    const group = groups.get(key) ?? { laps: [], plannedTime, startedAt };
    group.laps.push(laps);
    groups.set(key, group);
  }

  return [...groups.values()].sort(
    (a, b) =>
      (a.startedAt ? Date.parse(a.startedAt) : Infinity) -
        (b.startedAt ? Date.parse(b.startedAt) : Infinity) ||
      (a.plannedTime ?? "").localeCompare(b.plannedTime ?? ""),
  );
}

// The first start is the start of the race, so it can't be taken back
export function isFirstStart(race: Race, startedAt: string) {
  return Date.parse(startedAt) === Date.parse(race.started_at!);
}

type RaceStart = Pick<Race, "laps_count" | "started_at" | "group_started_at">;

// When this runner's clock started, or null while their group is waiting
export function getRunnerStart(
  race: RaceStart,
  participant: Pick<Participant, "laps_count">,
) {
  const laps = participant.laps_count ?? race.laps_count;
  const groupStart = race.group_started_at?.[laps];
  const startedAt = groupStart === undefined ? race.started_at : groupStart;
  return startedAt === null ? null : Date.parse(startedAt);
}
