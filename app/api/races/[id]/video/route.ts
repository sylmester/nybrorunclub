import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { countRacePhotos, getRaceLaps } from "@/lib/videoLaps";
import { VideoTimerState } from "@/types";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

function secondsSince(time: string | null | undefined) {
  if (!time) return null;
  return Math.max(0, Math.round((Date.now() - Date.parse(time)) / 1000));
}

// Everything on the video timer that changes during a race. The page asks for
// this every couple of seconds.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: race, error: raceError } = await supabaseAdmin
    .from("races")
    .select("*")
    .eq("id", id)
    .single();
  if (raceError)
    return NextResponse.json({ error: raceError.message }, { status: 404 });

  const [laps, review, lapCrossings, latest, photoCount] = await Promise.all([
    getRaceLaps(id),
    supabaseAdmin
      .from("crossings")
      .select("id, bib_number, crossed_at, photo_path")
      .eq("race_id", id)
      .eq("status", "review")
      .order("crossed_at", { ascending: true })
      .limit(200),
    supabaseAdmin
      .from("crossings")
      .select("id, lap_id, reviewed")
      .eq("race_id", id)
      .not("lap_id", "is", null)
      .order("crossed_at", { ascending: false })
      .limit(100),
    supabaseAdmin
      .from("crossings")
      .select("created_at")
      .eq("race_id", id)
      .order("created_at", { ascending: false })
      .limit(1),
    countRacePhotos(id),
  ]);

  const error = review.error ?? lapCrossings.error ?? latest.error;
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  const state: VideoTimerState = {
    race,
    laps,
    review: (review.data ?? []).map(({ photo_path, ...crossing }) => ({
      ...crossing,
      has_photo: photo_path !== null,
    })),
    lapCrossings: lapCrossings.data ?? [],
    photoCount,
    detectorSeenSecondsAgo: secondsSince(race.detector_seen_at),
    lastCrossingSecondsAgo: secondsSince(latest.data?.[0]?.created_at),
  };
  return NextResponse.json(state);
}
