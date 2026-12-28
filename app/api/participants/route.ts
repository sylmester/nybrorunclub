import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getServerSession } from "next-auth";
import { ensureRaceSegment, syncRaceSegmentContacts } from "@/lib/raceSegments";
import { addContactToSegment, resend } from "@/lib/resend";
import { confirmationEmail } from "@/lib/confirmationEmail";

export async function POST(req: Request) {
  const body = await req.json();
  const {
    race_id,
    name,
    email,
    gender,
    laps_count,
    birth_year,
    team,
    is_member,
    comments,
  } = body;

  if (!name || !email || !gender || !laps_count) {
    return NextResponse.json(
      { error: "Please fill in all required fields." },
      { status: 400 },
    );
  }

  let race: {
    name: string;
    date: string;
    lap_distance_m: number;
  } | null = null;
  let segmentId: string | null = null;

  if (race_id) {
    const { data: raceData, error: raceError } = await supabaseAdmin
      .from("races")
      .select("name, date, lap_distance_m")
      .eq("id", race_id)
      .single();

    if (raceError || !raceData) {
      return NextResponse.json(
        { error: raceError?.message ?? "Race not found." },
        { status: raceError ? 500 : 404 },
      );
    }

    race = raceData;
    const segment = await ensureRaceSegment(race_id);
    if (segment.error || !segment.segmentId) {
      return NextResponse.json(
        { error: segment.error ?? "Could not set up the race email segment." },
        { status: 502 },
      );
    }
    segmentId = segment.segmentId;

    if (segment.created) {
      const syncError = await syncRaceSegmentContacts(
        race_id,
        segment.segmentId,
      );
      if (syncError) {
        return NextResponse.json({ error: syncError }, { status: 502 });
      }
    }
  }

  const { data, error } = await supabaseAdmin
    .from("participants")
    .insert({
      race_id: race_id || null,
      name,
      email,
      gender,
      birth_year: birth_year || null,
      laps_count: laps_count || null,
      team: team || null,
      is_member: is_member ?? true,
      comments: comments || null,
      paid: false,
    })
    .select()
    .single();

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });

  if (segmentId) {
    const contactError = await addContactToSegment({ email, name, segmentId });

    if (contactError) {
      const { error: rollbackError } = await supabaseAdmin
        .from("participants")
        .delete()
        .eq("id", data.id);
      const rollbackMessage = rollbackError
        ? ` Your registration could not be rolled back: ${rollbackError.message}`
        : "";

      return NextResponse.json(
        {
          error: `Could not add your email to this race's mailing segment: ${contactError}.${rollbackMessage}`,
        },
        { status: 502 },
      );
    }
  }

  // Fetch race details for the email
  if (race) {
    const distanceKm = `${((laps_count * race.lap_distance_m) / 1000).toFixed(0)} km`;
    const raceDate = new Date(race.date).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    await resend.emails.send({
      from: "Nybro run club <loebeklubben@updates.nybrorunclub.dk>",
      to: email,
      subject: `You're signed up for ${race.name}!`,
      html: confirmationEmail({
        name,
        raceName: race.name,
        raceDate,
        distanceKm,
      }),
    });
  }

  return NextResponse.json(data);
}

export async function GET() {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabaseAdmin
    .from("participants")
    .select("*")
    .order("created_at", { ascending: false });

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
