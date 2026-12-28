import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { deleteRacePhotos } from "@/lib/videoLaps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { data, error } = await supabaseAdmin
    .from("races")
    .update(body)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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

  if (race.resend_segment_id) {
    return NextResponse.json(
      {
        error:
          "Delete this race's Resend segment from its participant page before deleting the race.",
      },
      { status: 409 },
    );
  }

  await deleteRacePhotos(id);

  const { error } = await supabaseAdmin.from("races").delete().eq("id", id);

  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ success: true });
}
