import { Resend } from "resend";

export const resend = new Resend(process.env.RESEND_API_KEY);

export async function addContactToSegment({
  email,
  name,
  segmentId,
}: {
  email: string;
  name: string;
  segmentId: string;
}) {
  try {
    const [firstName, ...lastNameParts] = name.trim().split(/\s+/);
    const created = await resend.contacts.create({
      email,
      firstName,
      lastName: lastNameParts.join(" ") || undefined,
      segments: [{ id: segmentId }],
    });

    if (!created.error) return null;

    const existing = await resend.contacts.get({ email });
    if (existing.error || !existing.data) {
      return `${created.error.message} Could not find an existing contact to add to the segment.`;
    }

    const added = await resend.contacts.segments.add({ email, segmentId });
    if (added.error) return added.error.message;

    return null;
  } catch (error) {
    return error instanceof Error
      ? error.message
      : "An unexpected error occurred while adding the contact to the segment.";
  }
}
