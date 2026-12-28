import {
  findParticipantByBib,
  getLapTimes,
  insertLap,
  isDoubleCrossing,
  MIN_LAP_MS,
} from "@/lib/laps";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

function hasValidKey(req: Request) {
  const expected = process.env.TIMER_API_KEY;
  const received = req.headers.get("x-timer-key");
  if (!expected || !received) return false;

  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(expected), hash(received));
}

// The crossing was understood but is not a lap
function ignored(reason: string) {
  return NextResponse.json({ status: "ignored", reason });
}

// Called by the bib detector for every finish line crossing it sees. The
// detector only knows the time of day; deciding what counts as a lap is up to us.
export async function POST(req: Request) {
  if (!hasValidKey(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const race_id = body?.race_id;
  const bib_number = body?.bib_number ?? null;
  const crossedAt =
    typeof body?.crossed_at === "string" ? Date.parse(body.crossed_at) : NaN;

  if (
    typeof race_id !== "string" ||
    Number.isNaN(crossedAt) ||
    (bib_number !== null && !Number.isInteger(bib_number))
  )
    return NextResponse.json({ error: "Invalid crossing" }, { status: 400 });

  const { data: race } = await supabaseAdmin
    .from("races")
    .select("laps_count, started_at, ended_at")
    .eq("id", race_id)
    .single();

  if (!race)
    return NextResponse.json({ error: "Race not found" }, { status: 404 });

  if (bib_number === null) return ignored("Unreadable bib");
  if (!race.started_at) return ignored("Race has not started");

  const elapsedMs = crossedAt - Date.parse(race.started_at);
  if (elapsedMs < 0) return ignored("Before the race started");
  // Runners who line up behind the finish line cross it right after the start
  if (elapsedMs < MIN_LAP_MS) return ignored("Crossed the line at the start");
  if (race.ended_at && crossedAt > Date.parse(race.ended_at))
    return ignored("After the race ended");

  const participant = await findParticipantByBib(race_id, bib_number);
  if (!participant)
    return NextResponse.json(
      { error: "Participant not found" },
      { status: 404 },
    );

  const { lapTimes, error: lapsError } = await getLapTimes(participant.id);
  if (lapsError)
    return NextResponse.json({ error: lapsError }, { status: 500 });

  if (isDoubleCrossing(lapTimes, elapsedMs)) return ignored("Double crossing");

  // The last lap is the finish time, so a finisher walking back over the line
  // must not add another one
  if (lapTimes.length >= (participant.laps_count ?? race.laps_count))
    return ignored("Already finished");

  const { data: lap, error } = await insertLap(
    participant,
    lapTimes.length + 1,
    elapsedMs,
  );

  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ status: "recorded", lap });
}
