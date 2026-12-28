import { NextResponse } from "next/server";
import { resend } from "@/lib/resend";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getServerSession } from "next-auth";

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
    .from("participants")
    .update(body)
    .eq("id", id)
    .select()
    .single();

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: participant, error: participantError } = await supabaseAdmin
    .from("participants")
    .select("id, race_id, email")
    .eq("id", id)
    .single();

  if (participantError || !participant) {
    return NextResponse.json(
      { error: participantError?.message ?? "Participant not found." },
      { status: participantError ? 500 : 404 },
    );
  }

  if (participant.email && participant.race_id) {
    const { data: anotherParticipant, error: duplicateError } =
      await supabaseAdmin
        .from("participants")
        .select("id")
        .eq("race_id", participant.race_id)
        .eq("email", participant.email)
        .neq("id", id)
        .limit(1)
        .maybeSingle();

    if (duplicateError) {
      return NextResponse.json(
        { error: duplicateError.message },
        { status: 500 },
      );
    }

    if (!anotherParticipant) {
      const { data: race, error: raceError } = await supabaseAdmin
        .from("races")
        .select("resend_segment_id")
        .eq("id", participant.race_id)
        .single();

      if (raceError) {
        return NextResponse.json({ error: raceError.message }, { status: 500 });
      }

      if (race?.resend_segment_id) {
        try {
          const { error: removeError } =
            await resend.contacts.segments.remove({
              email: participant.email,
              segmentId: race.resend_segment_id,
            });

          if (removeError && removeError.statusCode !== 404) {
            return NextResponse.json(
              { error: removeError.message },
              { status: 502 },
            );
          }
        } catch (removeError) {
          return NextResponse.json(
            {
              error:
                removeError instanceof Error
                  ? removeError.message
                  : "Could not connect to Resend to remove the contact from the race segment.",
            },
            { status: 502 },
          );
        }
      }
    }
  }

  const { error } = await supabaseAdmin
    .from("participants")
    .delete()
    .eq("id", id);

  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
