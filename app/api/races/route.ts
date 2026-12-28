import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { ensureRaceSegment } from "@/lib/raceSegments";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabaseAdmin
    .from("races")
    .select("*")
    .order("created_at", { ascending: false });

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { data, error } = await supabaseAdmin
    .from("races")
    .insert({
      name: body.name,
      date: body.date,
      laps_count: body.laps_count,
      lap_distance_m: body.lap_distance_m,
      available_laps: body.available_laps ?? [],
      description: body.description ?? null,
      status: "pending",
      is_visible: body.is_visible ?? false,
      ...(body.start_times ? { start_times: body.start_times } : {}),
    })
    .select()
    .single();

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  const { segmentId, error: segmentError } = await ensureRaceSegment(data.id);
  if (segmentError || !segmentId) {
    const { error: deleteError } = await supabaseAdmin
      .from("races")
      .delete()
      .eq("id", data.id);
    const cleanupMessage = deleteError
      ? ` The incomplete race could not be removed: ${deleteError.message}`
      : "";

    return NextResponse.json(
      {
        error: `${segmentError ?? "Could not create a Resend segment."}${cleanupMessage}`,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({ ...data, resend_segment_id: segmentId });
}
