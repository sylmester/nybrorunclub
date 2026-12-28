import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { syncVideoLaps, whyNotALap } from "@/lib/videoLaps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

function conflict(error: string) {
  return NextResponse.json({ error }, { status: 409 });
}

// Allows for a small difference between the official's clock and the server's
const CLOCK_TOLERANCE_MS = 10_000;

// An official adds a lap by hand during a video race, for a runner the camera
// missed. Like a lap from the manual timer it has no crossing, so a camera
// crossing of the same runner at the same moment does not count again.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const bib_number = body?.bib_number;
  const elapsed_ms = body?.elapsed_ms;
  if (
    !Number.isInteger(bib_number) ||
    !Number.isInteger(elapsed_ms) ||
    elapsed_ms <= 0
  )
    return NextResponse.json(
      { error: "Type a bib number and a valid time." },
      { status: 400 },
    );

  const { data: race } = await supabaseAdmin
    .from("races")
    .select("id, laps_count, started_at, ended_at, timer_mode")
    .eq("id", id)
    .single();
  if (!race)
    return NextResponse.json({ error: "Race not found" }, { status: 404 });
  if (!race.started_at || race.timer_mode !== "video")
    return conflict("This race is not timed with video.");

  const crossedAt = Date.parse(race.started_at) + elapsed_ms;
  if (crossedAt > Date.now() + CLOCK_TOLERANCE_MS)
    return conflict("That time has not been reached yet.");
  if (race.ended_at && crossedAt > Date.parse(race.ended_at))
    return conflict("That time is after the race ended.");

  const { data: participants, error } = await supabaseAdmin
    .from("participants")
    .select("*")
    .eq("race_id", id)
    .eq("bib_number", bib_number)
    .limit(2);
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  if (participants.length === 0)
    return conflict(`Bib #${bib_number} is not in this race.`);
  if (participants.length > 1)
    return conflict(`Two participants have bib #${bib_number}.`);

  const participant = participants[0];
  const problem = await whyNotALap(
    race,
    participant,
    new Date(crossedAt).toISOString(),
  );
  if (problem) return conflict(problem);

  const { count } = await supabaseAdmin
    .from("laps")
    .select("*", { count: "exact", head: true })
    .eq("participant_id", participant.id);

  const { error: lapError } = await supabaseAdmin.from("laps").insert({
    race_id: id,
    participant_id: participant.id,
    lap_number: (count ?? 0) + 1,
    elapsed_ms,
  });
  if (lapError)
    return NextResponse.json({ error: lapError.message }, { status: 500 });

  // Puts the lap in the right order when the time is earlier than other laps
  await syncVideoLaps(race, participant);
  return NextResponse.json({ success: true });
}
