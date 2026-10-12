import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { Contact } from "resend";
import Link from "next/link";
import { resend } from "@/lib/resend";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export default async function CommunicationReceiversPage({
  params,
}: {
  params: Promise<{ raceId: string }>;
}) {
  const session = await getServerSession();
  if (!session) redirect("/login");

  const { raceId } = await params;
  const { data: race, error: raceError } = await supabaseAdmin
    .from("races")
    .select("name, date, resend_segment_id")
    .eq("id", raceId)
    .single();

  if (raceError || !race) notFound();

  const contacts: Contact[] = [];
  let contactsError: string | null = null;

  if (race?.resend_segment_id) {
    let after: string | undefined;
    while (true) {
      try {
        const result = await resend.contacts.list({
          segmentId: race.resend_segment_id,
          limit: 100,
          ...(after ? { after } : {}),
        });

        if (result.error) {
          contactsError = result.error.message;
          break;
        }

        contacts.push(...result.data.data);
        if (!result.data.has_more) break;
        after = result.data.data.at(-1)?.id;
        if (!after) {
          contactsError =
            "Resend reported more contacts but did not provide a pagination cursor.";
          break;
        }
      } catch (error) {
        contactsError =
          error instanceof Error
            ? error.message
            : "Could not load contacts from Resend.";
        break;
      }
    }
  }

  return (
    <main className="min-h-screen p-4 sm:p-8 max-w-4xl mx-auto">
      <Link
        href="/admin/dashboard"
        className="text-sm text-gray-400 hover:text-gray-600 mb-6 inline-block"
      >
        ← Dashboard
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-medium">{race.name}</h1>
        <p className="mt-1 text-sm text-gray-500">
          Receivers · {new Date(race.date).toLocaleDateString("da-DK")}
        </p>
      </div>

      {!race.resend_segment_id ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This race does not currently have a Resend segment. Create one from
          the Communications tab in the dashboard.
        </p>
      ) : contactsError ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Could not load receivers: {contactsError}
        </p>
      ) : contacts.length === 0 ? (
        <p className="text-sm text-gray-400">No contacts in this segment yet.</p>
      ) : (
        <section>
          <p className="mb-4 text-sm text-gray-500">
            {contacts.length} contact{contacts.length === 1 ? "" : "s"} in this
            Resend segment
          </p>
          <div className="flex flex-col gap-2">
            {contacts.map((contact) => {
              const name = [contact.first_name, contact.last_name]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  key={contact.id}
                  className="border border-gray-200 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2"
                >
                  <div>
                    <p className="font-medium text-sm">
                      {name || contact.email}
                    </p>
                    {name && (
                      <p className="mt-0.5 text-xs text-gray-400">
                        {contact.email}
                      </p>
                    )}
                  </div>
                  <span
                    className={`self-start sm:self-auto px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                      contact.unsubscribed
                        ? "bg-gray-100 text-gray-500"
                        : "bg-green-100 text-green-700"
                    }`}
                  >
                    {contact.unsubscribed ? "Unsubscribed" : "Subscribed"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
