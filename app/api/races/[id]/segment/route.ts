import {
  ensureRaceSegment,
  removeRaceSegmentFromResend,
  syncRaceSegmentContacts,
} from "@/lib/raceSegments";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { segmentId, error } = await ensureRaceSegment(id);

  if (error || !segmentId) {
    return NextResponse.json(
      { error: error ?? "Could not create the Resend segment." },
      { status: 502 },
    );
  }

  const syncError = await syncRaceSegmentContacts(id, segmentId);
  if (syncError) {
    return NextResponse.json({ error: syncError, segmentId }, { status: 502 });
  }

  return NextResponse.json({ segmentId });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { data: race, error: raceError } = await supabaseAdmin
    .from("races")
    .select("resend_segment_id")
    .eq("id", id)
    .single();

  if (raceError || !race) {
    return NextResponse.json(
      { error: raceError?.message ?? "Race not found." },
      { status: raceError ? 500 : 404 },
    );
  }

  if (!race.resend_segment_id) {
    return NextResponse.json({ error: "This race has no Resend segment." }, { status: 409 });
  }

  const removeError = await removeRaceSegmentFromResend(
    race.resend_segment_id,
  );
  if (removeError) {
    return NextResponse.json({ error: removeError }, { status: 502 });
  }

  const { error: updateError } = await supabaseAdmin
    .from("races")
    .update({ resend_segment_id: null })
    .eq("id", id);

  if (updateError) {
    return NextResponse.json(
      {
        error: `The Resend segment was deleted, but its ID could not be cleared from the race: ${updateError.message}`,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true });
}
