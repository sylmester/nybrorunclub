import { getRunnerStart } from "@/lib/startGroups";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // crossed_at is only sent when the distances start at different times
  const { race_id, bib_number, crossed_at, ...body } = await req.json();
  let elapsed_ms = body.elapsed_ms;

  // Find the participant by bib number
  const { data: participant } = await supabaseAdmin
    .from("participants")
    .select("*")
    .eq("race_id", race_id)
    .eq("bib_number", bib_number)
    .single();

  if (!participant)
    return NextResponse.json(
      { error: "Participant not found" },
      { status: 404 },
    );

  if (crossed_at) {
    const { data: race, error: raceError } = await supabaseAdmin
      .from("races")
      .select("*")
      .eq("id", race_id)
      .single();
    if (raceError)
      return NextResponse.json({ error: raceError.message }, { status: 500 });

    const runnerStart = getRunnerStart(race, participant);
    elapsed_ms =
      runnerStart === null ? -1 : Date.parse(crossed_at) - runnerStart;
    if (elapsed_ms < 0)
      return NextResponse.json(
        { error: `#${bib_number} ${participant.name} has not started yet` },
        { status: 409 },
      );
  }

  // Count existing laps to determine lap number
  const { count } = await supabaseAdmin
    .from("laps")
    .select("*", { count: "exact", head: true })
    .eq("participant_id", participant.id);

  const lap_number = (count ?? 0) + 1;

  const { data, error } = await supabaseAdmin
    .from("laps")
    .insert({ race_id, participant_id: participant.id, lap_number, elapsed_ms })
    .select()
    .single();

  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ ...data, participant });
}
