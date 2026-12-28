import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { hasValidTimerKey } from "@/lib/timerKey";
import { NextResponse } from "next/server";

// Called by the bib detector every few seconds, so the timer page can show
// whether it is connected.
export async function POST(req: Request) {
  if (!hasValidTimerKey(req))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (typeof body?.race_id !== "string")
    return NextResponse.json({ error: "Invalid heartbeat" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("races")
    .update({ detector_seen_at: new Date().toISOString() })
    .eq("id", body.race_id)
    .select("id");

  if (error || data.length === 0)
    return NextResponse.json({ error: "Race not found" }, { status: 404 });
  return NextResponse.json({ status: "ok" });
}
