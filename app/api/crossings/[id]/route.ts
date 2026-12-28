import { getRunnerStart } from "@/lib/startGroups";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  MIN_CROSSING_GAP_MS,
  syncVideoLaps,
  whyNotALap,
} from "@/lib/videoLaps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

function conflict(error: string) {
  return NextResponse.json({ error }, { status: 409 });
}

const ALREADY_HANDLED = "Someone else already handled this one.";

/**
 * What an official does with a crossing:
 * - assign: they worked out the bib, so the runner gets the lap
 * - dismiss: it was not a runner
 * - restore: bring a dismissed crossing back to review
 * - undo: take back a lap
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { action, bib_number } = await req.json();

  const { data: crossing } = await supabaseAdmin
    .from("crossings")
    .select("*")
    .eq("id", id)
    .single();
  if (!crossing)
    return NextResponse.json({ error: "Detection not found" }, { status: 404 });

  // The status filter makes sure only one official can handle a crossing
  const move = async (from: string, changes: Record<string, unknown>) => {
    const { data, error } = await supabaseAdmin
      .from("crossings")
      .update(changes)
      .eq("id", id)
      .eq("status", from)
      .select("id");
    if (error) throw new Error(error.message);
    return data.length > 0;
  };

  if (action === "dismiss" || action === "restore") {
    const [from, to] =
      action === "dismiss" ? ["review", "dismissed"] : ["dismissed", "review"];
    if (!(await move(from, { status: to }))) return conflict(ALREADY_HANDLED);
    return NextResponse.json({ success: true });
  }

  const { data: race } = await supabaseAdmin
    .from("races")
    .select("*")
    .eq("id", crossing.race_id)
    .single();
  if (!race)
    return NextResponse.json({ error: "Race not found" }, { status: 404 });

  if (action === "assign") {
    if (!Number.isInteger(bib_number))
      return NextResponse.json(
        { error: "Type a bib number first." },
        { status: 400 },
      );

    const { data: participants, error } = await supabaseAdmin
      .from("participants")
      .select("*")
      .eq("race_id", crossing.race_id)
      .eq("bib_number", bib_number)
      .limit(2);
    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    if (participants.length === 0)
      return conflict(`Bib #${bib_number} is not in this race.`);
    if (participants.length > 1)
      return conflict(`Two participants have bib #${bib_number}.`);

    const participant = participants[0];
    const problem = await whyNotALap(race, participant, crossing.crossed_at);
    if (problem) return conflict(problem);

    const elapsedMs =
      Date.parse(crossing.crossed_at) - getRunnerStart(race, participant)!;
    if (elapsedMs < MIN_CROSSING_GAP_MS)
      return conflict(
        `#${bib_number} ${participant.name} was crossing the line at the start.`,
      );

    const assigned = await move("review", {
      status: "assigned",
      participant_id: participant.id,
      reviewed: true,
    });
    if (!assigned) return conflict(ALREADY_HANDLED);

    await syncVideoLaps(race, participant);
    return NextResponse.json({ success: true });
  }

  if (action === "undo") {
    const { data: participant } = await supabaseAdmin
      .from("participants")
      .select("*")
      .eq("id", crossing.participant_id)
      .single();
    if (!participant || !crossing.lap_id) return conflict(ALREADY_HANDLED);

    // A lap an official added goes back to review, so they can fix the bib
    const undone = await move("assigned", {
      status: crossing.reviewed ? "review" : "dismissed",
      participant_id: null,
      lap_id: null,
      reviewed: false,
    });
    if (!undone) return conflict(ALREADY_HANDLED);

    const { error: lapError } = await supabaseAdmin
      .from("laps")
      .delete()
      .eq("id", crossing.lap_id);
    if (lapError) throw new Error(lapError.message);

    // Otherwise a double crossing of the same bib would take its place
    const crossedAt = Date.parse(crossing.crossed_at);
    const { error } = await supabaseAdmin
      .from("crossings")
      .update({ status: "dismissed", participant_id: null })
      .eq("participant_id", participant.id)
      .eq("status", "assigned")
      .is("lap_id", null)
      .gt("crossed_at", new Date(crossedAt - MIN_CROSSING_GAP_MS).toISOString())
      .lt(
        "crossed_at",
        new Date(crossedAt + MIN_CROSSING_GAP_MS).toISOString(),
      );
    if (error) throw new Error(error.message);

    await syncVideoLaps(race, participant);
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
