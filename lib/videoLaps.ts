import { getRunnerStart } from "@/lib/startGroups";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { Lap, Participant, Race } from "@/types";

// Two crossings of the same bib closer together than this are the same
// crossing. The race start counts as a crossing too.
export const MIN_CROSSING_GAP_MS = 30_000;

export const PHOTO_BUCKET = "crossing-photos";

const PAGE_SIZE = 1000;

// Supabase returns at most 1000 rows per request, and a race can have more laps
export async function getRaceLaps(raceId: string) {
  const laps: Lap[] = [];
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("laps")
      .select("*")
      .eq("race_id", raceId)
      .order("recorded_at", { ascending: true })
      .order("id", { ascending: true })
      .range(laps.length, laps.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    laps.push(...(data as Lap[]));
    if (data.length < PAGE_SIZE) return laps;
  }
}

type RaceTiming = Pick<
  Race,
  "id" | "laps_count" | "started_at" | "group_started_at"
>;

/**
 * Works out which of a runner's crossings count as laps, and makes the laps
 * table match. Everything is recalculated each time because reviewed crossings
 * arrive out of order: adding a missed lap can mean that a later crossing,
 * counted until now, was the runner walking back after finishing.
 *
 * Laps typed on the keypad have no crossing. They always count and are never
 * removed.
 */
export async function syncVideoLaps(
  race: RaceTiming,
  participant: Participant,
) {
  const startedAt = getRunnerStart(race, participant);
  if (startedAt === null) return;
  const targetLaps = participant.laps_count ?? race.laps_count;

  const [crossingsResult, lapsResult] = await Promise.all([
    supabaseAdmin
      .from("crossings")
      .select("id, crossed_at, lap_id")
      .eq("participant_id", participant.id)
      .eq("status", "assigned")
      .order("crossed_at", { ascending: true }),
    supabaseAdmin
      .from("laps")
      .select("id, lap_number, elapsed_ms")
      .eq("participant_id", participant.id),
  ]);
  if (crossingsResult.error) throw new Error(crossingsResult.error.message);
  if (lapsResult.error) throw new Error(lapsResult.error.message);

  const crossings = crossingsResult.data;
  const laps = lapsResult.data;
  const crossingLapIds = new Set(crossings.map((c) => c.lap_id));
  const keypadLaps = laps.filter((lap) => !crossingLapIds.has(lap.id));

  const counted: {
    elapsedMs: number;
    lapId: string | null;
    crossingId?: string;
  }[] = keypadLaps.map((lap) => ({
    elapsedMs: Number(lap.elapsed_ms),
    lapId: lap.id,
  }));
  const surplusLapIds: string[] = [];

  for (const crossing of crossings) {
    const elapsedMs = Date.parse(crossing.crossed_at) - startedAt;
    const counts =
      elapsedMs >= MIN_CROSSING_GAP_MS &&
      !counted.some(
        (lap) => Math.abs(lap.elapsedMs - elapsedMs) < MIN_CROSSING_GAP_MS,
      ) &&
      counted.filter((lap) => lap.elapsedMs < elapsedMs).length < targetLaps;

    if (counts)
      counted.push({
        elapsedMs,
        lapId: crossing.lap_id,
        crossingId: crossing.id,
      });
    else if (crossing.lap_id) surplusLapIds.push(crossing.lap_id);
  }

  if (surplusLapIds.length > 0) {
    const { error } = await supabaseAdmin
      .from("laps")
      .delete()
      .in("id", surplusLapIds);
    if (error) throw new Error(error.message);
  }

  counted.sort((a, b) => a.elapsedMs - b.elapsedMs);
  for (const [i, { elapsedMs, lapId, crossingId }] of counted.entries()) {
    const lapNumber = i + 1;

    if (lapId) {
      const lap = laps.find((l) => l.id === lapId);
      if (lap && lap.lap_number !== lapNumber) {
        const { error } = await supabaseAdmin
          .from("laps")
          .update({ lap_number: lapNumber })
          .eq("id", lapId);
        if (error) throw new Error(error.message);
      }
      continue;
    }

    const { data: lap, error } = await supabaseAdmin
      .from("laps")
      .insert({
        race_id: race.id,
        participant_id: participant.id,
        lap_number: lapNumber,
        elapsed_ms: elapsedMs,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Another request may have counted the same crossing at the same moment
    const { data: linked, error: linkError } = await supabaseAdmin
      .from("crossings")
      .update({ lap_id: lap.id })
      .eq("id", crossingId!)
      .eq("status", "assigned")
      .is("lap_id", null)
      .select("id");
    if (linkError || linked.length === 0)
      await supabaseAdmin.from("laps").delete().eq("id", lap.id);
    if (linkError) throw new Error(linkError.message);
  }
}

// Why an official can't give this crossing to this runner, or null if they can
export async function whyNotALap(
  race: RaceTiming,
  participant: Participant,
  crossedAt: string,
) {
  const label = `#${participant.bib_number} ${participant.name}`;
  const startedAt = getRunnerStart(race, participant);
  if (startedAt === null) return `${label} has not started yet.`;
  const elapsedMs = Date.parse(crossedAt) - startedAt;
  if (elapsedMs < 0) return `${label} had not started yet at this time.`;

  const { data, error } = await supabaseAdmin
    .from("laps")
    .select("elapsed_ms")
    .eq("participant_id", participant.id);
  if (error) throw new Error(error.message);

  const lapTimes = data.map((lap) => Number(lap.elapsed_ms));

  if (lapTimes.some((time) => Math.abs(time - elapsedMs) < MIN_CROSSING_GAP_MS))
    return `${label} already has a lap within ${MIN_CROSSING_GAP_MS / 1000} seconds of this.`;

  const targetLaps = participant.laps_count ?? race.laps_count;
  if (lapTimes.filter((time) => time < elapsedMs).length >= targetLaps)
    return `${label} had already finished.`;

  return null;
}

export async function countRacePhotos(raceId: string) {
  const { count, error } = await supabaseAdmin
    .from("crossings")
    .select("id", { count: "exact", head: true })
    .eq("race_id", raceId)
    .not("photo_path", "is", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function deleteRacePhotos(raceId: string) {
  while (true) {
    const { data, error } = await supabaseAdmin
      .from("crossings")
      .select("id, photo_path")
      .eq("race_id", raceId)
      .not("photo_path", "is", null)
      .limit(100);
    if (error) throw new Error(error.message);
    if (data.length === 0) return;

    const { error: removeError } = await supabaseAdmin.storage
      .from(PHOTO_BUCKET)
      .remove(data.map((crossing) => crossing.photo_path));
    if (removeError) throw new Error(removeError.message);

    const { error: updateError } = await supabaseAdmin
      .from("crossings")
      .update({ photo_path: null })
      .in(
        "id",
        data.map((crossing) => crossing.id),
      );
    if (updateError) throw new Error(updateError.message);
  }
}
