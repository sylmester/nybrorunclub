import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { addContactToSegment, resend } from "@/lib/resend";

export async function ensureRaceSegment(raceId: string) {
  const { data: race, error: raceError } = await supabaseAdmin
    .from("races")
    .select("id, name, date, resend_segment_id")
    .eq("id", raceId)
    .single();

  if (raceError || !race) {
    return {
      segmentId: null,
      error: raceError?.message ?? "Race not found.",
      created: false,
    };
  }

  if (race.resend_segment_id) {
    return { segmentId: race.resend_segment_id, error: null, created: false };
  }

  let created;
  try {
    created = await resend.segments.create({
      name: `${race.name} - ${race.date}`,
    });
  } catch (error) {
    return {
      segmentId: null,
      error:
        error instanceof Error
          ? error.message
          : "Could not connect to Resend to create a segment.",
      created: false,
    };
  }

  if (created.error || !created.data?.id) {
    return {
      segmentId: null,
      error: created.error?.message ?? "Resend did not return a segment ID.",
      created: false,
    };
  }

  const { data: updatedRace, error: updateError } = await supabaseAdmin
    .from("races")
    .update({ resend_segment_id: created.data.id })
    .eq("id", raceId)
    .is("resend_segment_id", null)
    .select("resend_segment_id")
    .maybeSingle();

  if (updateError) {
    const cleanupError = await removeRaceSegmentFromResend(created.data.id);
    const cleanupMessage = cleanupError
      ? ` Resend segment cleanup also failed: ${cleanupError}`
      : "";
    return {
      segmentId: null,
      error: `Could not save the Resend segment for this race: ${updateError.message}.${cleanupMessage}`,
      created: false,
    };
  }

  if (updatedRace?.resend_segment_id) {
    return {
      segmentId: updatedRace.resend_segment_id,
      error: null,
      created: true,
    };
  }

  const { data: latestRace, error: latestRaceError } = await supabaseAdmin
    .from("races")
    .select("resend_segment_id")
    .eq("id", raceId)
    .single();
  const cleanupError = await removeRaceSegmentFromResend(created.data.id);

  if (latestRaceError || !latestRace?.resend_segment_id) {
    const cleanupMessage = cleanupError
      ? ` Resend segment cleanup also failed: ${cleanupError}`
      : "";
    return {
      segmentId: null,
      error:
        `${latestRaceError?.message ?? "A Resend segment was created but could not be linked to this race."}${cleanupMessage}`,
      created: false,
    };
  }

  if (cleanupError) {
    return {
      segmentId: latestRace.resend_segment_id,
      error: `Another request created this race's segment, but the duplicate Resend segment could not be removed: ${cleanupError}`,
      created: false,
    };
  }

  return {
    segmentId: latestRace.resend_segment_id,
    error: null,
    created: false,
  };
}

export async function removeRaceSegmentFromResend(segmentId: string) {
  try {
    const { error } = await resend.segments.remove(segmentId);
    return error && error.statusCode !== 404 ? error.message : null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "Could not connect to Resend to delete the segment.";
  }
}

export async function syncRaceSegmentContacts(
  raceId: string,
  segmentId: string,
) {
  const { data: participants, error } = await supabaseAdmin
    .from("participants")
    .select("name, email")
    .eq("race_id", raceId)
    .not("email", "is", null);

  if (error) return `Could not load existing race participants: ${error.message}`;
  if (!participants?.length) return null;

  const errors = (
    await Promise.all(
      participants.map(async (participant) => {
        if (!participant.email) return null;
        return addContactToSegment({
          email: participant.email,
          name: participant.name,
          segmentId,
        });
      }),
    )
  ).filter((message): message is string => Boolean(message));

  return errors.length
    ? `Could not add ${errors.length} existing participant contact(s) to the Resend segment: ${errors[0]}`
    : null;
}
