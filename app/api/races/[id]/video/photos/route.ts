import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { deleteRacePhotos } from "@/lib/videoLaps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

// Closes the review of a finished race: anything left in it is dismissed, and
// all photos are deleted.
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: race } = await supabaseAdmin
    .from("races")
    .select("status")
    .eq("id", id)
    .single();
  if (race?.status !== "finished")
    return NextResponse.json(
      { error: "The race has not ended yet." },
      { status: 409 },
    );

  const { error } = await supabaseAdmin
    .from("crossings")
    .update({ status: "dismissed" })
    .eq("race_id", id)
    .eq("status", "review");
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  await deleteRacePhotos(id);
  return NextResponse.json({ success: true });
}
