import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { resend } from "@/lib/resend";
import { getServerSession } from "next-auth";

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { race_id, subject, message } = await req.json();

  if (
    typeof race_id !== "string" ||
    typeof subject !== "string" ||
    !subject.trim() ||
    typeof message !== "string" ||
    !message.trim()
  ) {
    return NextResponse.json(
      { error: "Race, subject, and message are required." },
      { status: 400 },
    );
  }

  const { data: race, error: raceError } = await supabaseAdmin
    .from("races")
    .select("name, resend_segment_id")
    .eq("id", race_id)
    .single();

  if (raceError || !race) {
    return NextResponse.json(
      { error: raceError?.message ?? "Race not found." },
      { status: raceError ? 500 : 404 },
    );
  }

  if (!race.resend_segment_id) {
    return NextResponse.json(
      {
        error:
          "This race does not have a Resend segment. Create its segment before broadcasting.",
      },
      { status: 409 },
    );
  }

  try {
    const { data, error } = await resend.broadcasts.create({
      segmentId: race.resend_segment_id,
      name: `${race.name} - ${subject.trim()}`,
      from: "Nybro run club <loebeklubben@updates.nybrorunclub.dk>",
      subject: subject.trim(),
      html: broadcastEmail({ raceName: race.name, message: message.trim() }),
      send: true,
    });

    if (error || !data?.id) {
      return NextResponse.json(
        { error: error?.message ?? "Resend did not return a broadcast ID." },
        { status: 502 },
      );
    }

    return NextResponse.json({ id: data.id });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not connect to Resend to send the broadcast.",
      },
      { status: 502 },
    );
  }
}

function broadcastEmail({
  raceName,
  message,
}: {
  raceName: string;
  message: string;
}) {
  const escapedMessage = escapeHtml(message).replace(/\r?\n/g, "<br>");

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#000000;padding:32px 40px;">
              <p style="margin:0;color:#ffffff;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;">Nybrogård Løbeklub</p>
              <h1 style="margin:8px 0 0;color:#ffffff;font-size:24px;font-weight:600;">${escapeHtml(raceName)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 40px;">
              <p style="margin:0 0 16px;color:#374151;font-size:15px;">Hi <strong>{{{FIRST_NAME|there}}}</strong>,</p>
              <div style="color:#374151;font-size:15px;line-height:1.7;">${escapedMessage}</div>
              <br>
              <div style="margin:0 0 4px;color:#374151;font-size:15px;">Best regards,</div>
              <div style="color:#374151;font-size:15px;"><strong>The run club team</strong></div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 40px;border-top:1px solid #f3f4f6;">
              <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.6;">
                Nybrogård Løbeklub · nybrorunclub.dk<br>
                <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" rel="noopener noreferrer nofollow" ses:no-track="true" style="color:#0670DB;text-decoration-line:none;text-decoration:underline" target="_blank">Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
