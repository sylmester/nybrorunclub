import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { Participant } from "@/types";

// Nobody runs a lap faster than this, so two crossings of the same bib closer
// together than this are the same crossing, whether the camera or the keypad
// recorded them.
export const MIN_LAP_MS = 60_000;

export async function findParticipantByBib(raceId: string, bibNumber: number) {
  const { data } = await supabaseAdmin
    .from("participants")
    .select("*")
    .eq("race_id", raceId)
    .eq("bib_number", bibNumber)
    .single();

  return data as Participant | null;
}

export async function getLapTimes(participantId: string) {
  const { data, error } = await supabaseAdmin
    .from("laps")
    .select("elapsed_ms")
    .eq("participant_id", participantId);

  return { lapTimes: (data ?? []).map((lap) => Number(lap.elapsed_ms)), error };
}

export function isDoubleCrossing(lapTimes: number[], elapsedMs: number) {
  return lapTimes.some((time) => Math.abs(time - elapsedMs) < MIN_LAP_MS);
}

export async function insertLap(
  participant: Participant,
  lapNumber: number,
  elapsedMs: number,
) {
  return supabaseAdmin
    .from("laps")
    .insert({
      race_id: participant.race_id,
      participant_id: participant.id,
      lap_number: lapNumber,
      elapsed_ms: elapsedMs,
    })
    .select()
    .single();
}
