import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

// Without parameters: upcoming visible races.
// With ?race=<id> (a shared sign-up link): only that race, even while it is
// hidden, or an empty list if it doesn't exist or its date has passed.
export async function GET(req: NextRequest) {
  const today = new Date().toISOString().split("T")[0];
  const linkedRaceId = req.nextUrl.searchParams.get("race");

  const upcoming = supabaseAdmin
    .from("races")
    .select("id, name, date, lap_distance_m, available_laps")
    .gte("date", today);

  const { data, error } = linkedRaceId
    ? await upcoming.eq("id", linkedRaceId)
    : await upcoming.eq("is_visible", true).order("date", { ascending: true });

  if (error) {
    // 22P02: the id in the link is not a valid uuid, so no such race
    if (linkedRaceId && error.code === "22P02") return NextResponse.json([]);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}
