import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { syncVideoLaps } from "@/lib/videoLaps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

// Takes back a lap that was typed by hand. Laps from the camera are undone
// through their crossing instead.
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; lapId: string }> },
) {
  const { id, lapId } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: race } = await supabaseAdmin
    .from("races")
    .select("id, laps_count, started_at")
    .eq("id", id)
    .single();
  if (!race)
    return NextResponse.json({ error: "Race not found" }, { status: 404 });

  const { data: lap, error } = await supabaseAdmin
    .from("laps")
    .delete()
    .eq("id", lapId)
    .eq("race_id", id)
    .select("participant_id")
    .maybeSingle();
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  if (!lap)
    return NextResponse.json(
      { error: "Someone else already undid this lap." },
      { status: 409 },
    );

  const { data: participant } = await supabaseAdmin
    .from("participants")
    .select("*")
    .eq("id", lap.participant_id)
    .single();
  // If the camera saw the runner at the same moment, that crossing counts now
  if (participant) await syncVideoLaps(race, participant);

  return NextResponse.json({ success: true });
}
