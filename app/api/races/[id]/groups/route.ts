import { isFirstStart } from "@/lib/startGroups";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getRaceLaps } from "@/lib/videoLaps";
import { Race } from "@/types";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

const SAVE_ATTEMPTS = 5;

function conflict(error: string) {
  return NextResponse.json({ error }, { status: 409 });
}

async function hasLaps(race: Race, distances: number[]) {
  const { data, error } = await supabaseAdmin
    .from("participants")
    .select("id, laps_count")
    .eq("race_id", race.id);
  if (error) throw new Error(error.message);

  const runners = new Set(
    data
      .filter((p) => distances.includes(p.laps_count ?? race.laps_count))
      .map((p) => p.id),
  );
  const laps = await getRaceLaps(race.id);
  return laps.some((lap) => runners.has(lap.participant_id));
}

// Starts the distances that go later than the first one, or takes back a start
// that was pressed by mistake. Answers with the updated race.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const action = body?.action;
  const laps: unknown = body?.laps;
  const startedAt = Date.parse(body?.started_at);
  if (
    (action !== "start" && action !== "undo") ||
    !Array.isArray(laps) ||
    laps.length === 0 ||
    (action === "start" && Number.isNaN(startedAt))
  )
    return NextResponse.json({ error: "Invalid start" }, { status: 400 });

  for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt++) {
    const { data, error: raceError } = await supabaseAdmin
      .from("races")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (raceError)
      return NextResponse.json({ error: raceError.message }, { status: 500 });
    if (!data)
      return NextResponse.json({ error: "Race not found" }, { status: 404 });

    const race = data as Race;
    const current = race.group_started_at;
    if (race.status !== "active") return conflict("The race is not running.");
    if (!current || laps.some((l) => current[l] === undefined))
      return conflict("This distance does not have its own start.");

    // Someone else may have pressed first. Their start stands.
    const changing = laps.filter((l) =>
      action === "start" ? current[l] === null : current[l] !== null,
    );
    if (changing.length === 0) return NextResponse.json(race);

    if (action === "undo") {
      if (changing.some((l) => isFirstStart(race, current[l]!)))
        return conflict("The first start can't be undone.");
      if (await hasLaps(race, changing))
        return conflict("Runners in this group already have laps.");
    }

    const value = action === "start" ? new Date(startedAt).toISOString() : null;
    const { data: saved, error } = await supabaseAdmin
      .from("races")
      .update({
        group_started_at: {
          ...current,
          ...Object.fromEntries(changing.map((l) => [l, value])),
        },
      })
      .eq("id", id)
      // Two groups can be started at the same moment on different devices
      .eq("group_started_at", JSON.stringify(current))
      .select();
    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });
    if (saved.length > 0) return NextResponse.json(saved[0]);
  }

  return NextResponse.json({ error: "Please try again." }, { status: 503 });
}
