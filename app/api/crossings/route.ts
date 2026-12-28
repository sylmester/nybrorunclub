import { getRunnerStart } from "@/lib/startGroups";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { hasValidTimerKey } from "@/lib/timerKey";
import {
  MIN_CROSSING_GAP_MS,
  PHOTO_BUCKET,
  syncVideoLaps,
} from "@/lib/videoLaps";
import { Participant } from "@/types";
import { NextResponse } from "next/server";

const MAX_PHOTO_BYTES = 1024 * 1024;

// The crossing was understood, but nobody needs to see it
function ignored(reason: string) {
  return NextResponse.json({ status: "ignored", reason });
}

function decodeJpeg(photo: unknown) {
  if (typeof photo !== "string") return null;
  const bytes = Buffer.from(photo, "base64");
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return isJpeg && bytes.length <= MAX_PHOTO_BYTES ? bytes : null;
}

// Called by the bib detector for every finish line crossing it sees. The
// detector only knows the time of day; deciding what counts as a lap is up to us.
export async function POST(req: Request) {
  if (!hasValidTimerKey(req))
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
    .select("*")
    .eq("id", race_id)
    .single();

  if (!race)
    return NextResponse.json({ error: "Race not found" }, { status: 404 });

  if (!race.started_at) return ignored("Race has not started");
  if (race.timer_mode !== "video") return ignored("Race is timed manually");

  const elapsedMs = crossedAt - Date.parse(race.started_at);
  if (elapsedMs < 0) return ignored("Before the race started");
  // Runners who line up behind the finish line cross it right after the start
  if (elapsedMs < MIN_CROSSING_GAP_MS)
    return ignored("Crossed the line at the start");
  if (race.ended_at && crossedAt > Date.parse(race.ended_at))
    return ignored("After the race ended");

  let participant: Participant | null = null;
  if (bib_number !== null) {
    const { data, error } = await supabaseAdmin
      .from("participants")
      .select("*")
      .eq("race_id", race_id)
      .eq("bib_number", bib_number)
      .limit(2);
    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    // If two runners share a bib, an official has to look at it
    if (data.length === 1) participant = data[0];
  }

  const crossing = {
    race_id,
    bib_number,
    crossed_at: new Date(crossedAt).toISOString(),
  };

  if (participant) {
    // Their distance can start later than the race
    const runnerStart = getRunnerStart(race, participant);
    if (runnerStart === null || crossedAt < runnerStart)
      return ignored("Before the runner's distance started");
    if (crossedAt - runnerStart < MIN_CROSSING_GAP_MS)
      return ignored("Crossed the line at the start");

    const { data, error } = await supabaseAdmin
      .from("crossings")
      .insert({
        ...crossing,
        participant_id: participant.id,
        status: "assigned",
      })
      .select("id")
      .single();
    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });

    await syncVideoLaps(race, participant);

    const { data: saved } = await supabaseAdmin
      .from("crossings")
      .select("lap_id")
      .eq("id", data.id)
      .single();
    return saved?.lap_id
      ? NextResponse.json({ status: "recorded" })
      : ignored("Double crossing or already finished");
  }

  // Only crossings that need an official keep their photo
  let photo_path: string | null = null;
  const photo = decodeJpeg(body.photo);
  if (photo) {
    const path = `${race_id}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabaseAdmin.storage
      .from(PHOTO_BUCKET)
      .upload(path, photo, { contentType: "image/jpeg" });
    // The crossing time matters more than the photo, so carry on without it
    if (error) console.error("Could not save crossing photo:", error.message);
    else photo_path = path;
  }

  const { error } = await supabaseAdmin
    .from("crossings")
    .insert({ ...crossing, status: "review", photo_path });
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ status: "review" });
}
