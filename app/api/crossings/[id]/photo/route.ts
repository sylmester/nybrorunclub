import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { PHOTO_BUCKET } from "@/lib/videoLaps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: crossing } = await supabaseAdmin
    .from("crossings")
    .select("photo_path")
    .eq("id", id)
    .single();
  if (!crossing?.photo_path)
    return NextResponse.json({ error: "No photo" }, { status: 404 });

  const { data: photo, error } = await supabaseAdmin.storage
    .from(PHOTO_BUCKET)
    .download(crossing.photo_path);
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  return new Response(photo, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
  });
}
