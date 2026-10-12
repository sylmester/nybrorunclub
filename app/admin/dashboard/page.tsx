"use client";

import { useEffect, useState } from "react";
import { Race } from "@/types";
import Link from "next/link";

type Post = {
  id: string;
  title: string;
  slug: string;
  is_visible: boolean;
  published_at: string | null;
  created_at: string;
};

const statusColors: Record<Race["status"], string> = {
  pending: "bg-yellow-100 text-gray-500",
  active: "bg-green-100 text-gray-500",
  finished: "bg-gray-100 text-gray-500",
};

const EditIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
);

const DeleteIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
);

const PeopleIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="10" cy="7" r="4" />
    <path d="M20 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const RadarIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="2" />
    <path d="M16.24 7.76a6 6 0 0 1 0 8.48" />
    <path d="M7.76 16.24a6 6 0 0 1 0-8.48" />
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    <path d="M4.93 19.07a10 10 0 0 1 0-14.14" />
  </svg>
);

const EyeIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

type Tab = "races" | "posts" | "communications";

export default function DashboardPage() {
  const [tab, setTab] = useState<Tab>("races");
  const [races, setRaces] = useState<Race[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [broadcastRace, setBroadcastRace] = useState<Race | null>(null);
  const [createSegmentOpen, setCreateSegmentOpen] = useState(false);
  const [createSegmentRaceId, setCreateSegmentRaceId] = useState("");
  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [communicationsError, setCommunicationsError] = useState<string | null>(
    null,
  );
  const [communicationsNotice, setCommunicationsNotice] = useState<
    string | null
  >(null);
  const [segmentBusyRaceId, setSegmentBusyRaceId] = useState<string | null>(
    null,
  );
  const today = new Date().toISOString().slice(0, 10);
  const orderedRaces = [...races].sort((a, b) => {
    const aUpcoming = a.date >= today;
    const bUpcoming = b.date >= today;
    if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
    return aUpcoming
      ? a.date.localeCompare(b.date)
      : b.date.localeCompare(a.date);
  });

  async function fetchRaces() {
    const res = await fetch("/api/races", { cache: "no-store" });
    setRaces(await res.json());
  }

  async function fetchPosts() {
    const res = await fetch("/api/posts", { cache: "no-store" });
    setPosts(await res.json());
  }

  useEffect(() => {
    fetchRaces();
    fetchPosts();
  }, []);

  async function deleteRace(id: string, name: string) {
    if (
      !confirm(
        `Delete "${name}"? This will remove all runners and lap times. Its Resend segment must be deleted separately first.`,
      )
    )
      return;

    const res = await fetch(`/api/races/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok || data.error) {
      alert(data.error ?? "Could not delete the race.");
      return;
    }

    fetchRaces();
  }

  async function toggleRaceVisibility(id: string, current: boolean) {
    await fetch(`/api/races/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_visible: !current }),
    });
    fetchRaces();
  }

  async function deletePost(id: string, title: string) {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
    await fetch(`/api/posts/${id}`, { method: "DELETE" });
    fetchPosts();
  }

  async function togglePostVisibility(id: string, current: boolean) {
    await fetch(`/api/posts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_visible: !current }),
    });
    fetchPosts();
  }

  async function updateSegment(
    race: Race,
    action: "create" | "delete",
  ): Promise<boolean> {
    if (
      action === "delete" &&
      !confirm(
        `Delete the Resend segment for "${race.name}"? You will no longer be able to broadcast to this race until a new segment is created. Contacts remain in Resend.`,
      )
    ) {
      return false;
    }

    setCommunicationsError(null);
    setCommunicationsNotice(null);
    setSegmentBusyRaceId(race.id);

    try {
      const res = await fetch(`/api/races/${race.id}/segment`, {
        method: action === "create" ? "POST" : "DELETE",
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setCommunicationsError(
          data.error ?? `Could not ${action} the Resend segment.`,
        );
        if (data.segmentId) await fetchRaces();
        return false;
      }

      setCommunicationsNotice(
        action === "delete"
          ? `Deleted the Resend segment for "${race.name}". Its contacts remain in Resend.`
          : `Created and synced the Resend segment for "${race.name}".`,
      );
      await fetchRaces();
      return true;
    } catch (error) {
      setCommunicationsError(
        error instanceof Error
          ? error.message
          : `Could not ${action} the Resend segment.`,
      );
      return false;
    } finally {
      setSegmentBusyRaceId(null);
    }
  }

  async function createSelectedSegment() {
    const race = races.find((item) => item.id === createSegmentRaceId);
    if (!race) {
      setCommunicationsError("Choose a race before creating its segment.");
      return;
    }

    const created = await updateSegment(race, "create");
    if (created) {
      setCreateSegmentOpen(false);
      setCreateSegmentRaceId("");
    }
  }

  async function sendBroadcast() {
    if (!broadcastRace || !broadcastSubject.trim() || !broadcastMessage.trim())
      return;
    if (
      !confirm(
        `Send this broadcast to everyone in "${broadcastRace.name}"'s segment?`,
      )
    ) {
      return;
    }

    setBroadcastSending(true);
    setCommunicationsError(null);
    try {
      const res = await fetch("/api/email/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          race_id: broadcastRace.id,
          subject: broadcastSubject,
          message: broadcastMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setCommunicationsError(
          data.error ?? "Could not send the broadcast.",
        );
        return;
      }

      setCommunicationsNotice(
        `Broadcast sent to "${broadcastRace.name}".`,
      );
      setBroadcastRace(null);
      setBroadcastSubject("");
      setBroadcastMessage("");
    } catch (error) {
      setCommunicationsError(
        error instanceof Error
          ? error.message
          : "Could not send the broadcast.",
      );
    } finally {
      setBroadcastSending(false);
    }
  }

  return (
    <main className="min-h-screen p-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-medium">Dashboard</h1>
        <p className="text-gray-500 mt-1">Nybrogård Løbeklub</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-8 border-b border-gray-100">
        {(["races", "posts", "communications"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
              tab === t
                ? "border-black text-black"
                : "border-transparent text-gray-400 hover:text-gray-700"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ── Races ── */}
      {tab === "races" && (
        <section>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-medium">Races</h2>
            <Link
              href="/admin/races/new"
              className="inline-flex items-center gap-1.5 bg-black text-white px-3.5 py-2 rounded-lg hover:opacity-80 transition-opacity text-sm font-medium"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
              New race
            </Link>
          </div>

          {!races?.length ? (
            <p className="text-gray-400 text-sm">No races yet.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {orderedRaces.map((race) => (
                <div
                  key={race.id}
                  className="border border-gray-200 rounded-xl px-4 py-3.5 flex justify-between items-center"
                >
                  <div>
                    <p className="font-medium text-sm">{race.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(race.date).toLocaleDateString("da-DK")} ·{" "}
                      {race.laps_count} laps · {race.lap_distance_m}m
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${statusColors[race.status]}`}
                    >
                      {race.status}
                    </span>
                    <div className="w-px h-4 bg-gray-200 mx-1" />
                    <button
                      onClick={() =>
                        toggleRaceVisibility(race.id, race.is_visible)
                      }
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                      title={race.is_visible ? "Hide" : "Show"}
                    >
                      {race.is_visible ? <EyeIcon /> : <EyeOffIcon />}
                    </button>
                    <Link
                      href={`/admin/races/${race.id}/edit`}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                      title="Edit"
                    >
                      <EditIcon />
                    </Link>
                    <Link
                      href={`/admin/races/${race.id}/timer`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <polygon points="10 8 16 12 10 16 10 8" />
                      </svg>
                      Timer
                    </Link>

                    <Link
                      href={`/admin/races/${race.id}/participants`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-colors"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                      </svg>
                      Participants
                    </Link>

                    <button
                      onClick={() => deleteRace(race.id, race.name)}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-red-300 hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete"
                    >
                      <DeleteIcon />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Blog Posts ── */}
      {tab === "posts" && (
        <section>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-medium">Blog Posts</h2>
            <Link
              href="/admin/posts/new"
              className="inline-flex items-center gap-1.5 bg-black text-white px-3.5 py-2 rounded-lg hover:opacity-80 transition-opacity text-sm font-medium"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
              New post
            </Link>
          </div>

          {!posts?.length ? (
            <p className="text-gray-400 text-sm">No posts yet.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="border border-gray-200 rounded-xl px-4 py-3.5 flex justify-between items-center"
                >
                  <div>
                    <p className="font-medium text-sm">{post.title}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {post.published_at
                        ? `Published ${new Date(post.published_at).toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" })}`
                        : `Created ${new Date(post.created_at).toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" })}`}
                      {" · "}/blog/{post.slug}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${post.is_visible ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}
                    >
                      {post.is_visible ? "Published" : "Draft"}
                    </span>
                    <div className="w-px h-4 bg-gray-200 mx-1" />
                    <button
                      onClick={() =>
                        togglePostVisibility(post.id, post.is_visible)
                      }
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                      title={post.is_visible ? "Unpublish" : "Publish"}
                    >
                      {post.is_visible ? <EyeIcon /> : <EyeOffIcon />}
                    </button>
                    <Link
                      href={`/admin/posts/${post.id}/edit`}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors"
                      title="Edit"
                    >
                      <EditIcon />
                    </Link>
                    <button
                      onClick={() => deletePost(post.id, post.title)}
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-red-300 hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete"
                    >
                      <DeleteIcon />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── Communications ── */}
      {tab === "communications" && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-medium">Communications</h2>
            <button
              onClick={() => {
                setCommunicationsError(null);
                setCreateSegmentRaceId(
                  races.find((race) => !race.resend_segment_id)?.id ?? "",
                );
                setCreateSegmentOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-80"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
              Create segment
            </button>
          </div>

          {communicationsError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {communicationsError}
            </div>
          )}
          {communicationsNotice && (
            <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              {communicationsNotice}
            </div>
          )}

          {!races.some((race) => race.resend_segment_id) ? (
            <p className="text-sm text-gray-400">
              No segments yet. Create one for a race to start communicating
              with its participants.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {orderedRaces
                .filter((race) => race.resend_segment_id)
                .map((race) => (
                <div
                  key={race.id}
                  className="border border-gray-200 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3"
                >
                  <div>
                    <p className="font-medium text-sm">{race.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {new Date(race.date).toLocaleDateString("da-DK")} ·
                      {" Resend segment"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => {
                        setCommunicationsError(null);
                        setBroadcastRace(race);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:border-gray-300"
                    >
                      <RadarIcon />
                      Mail all
                    </button>
                    <Link
                      href={`/admin/communications/${race.id}`}
                      aria-label={`Show receivers for ${race.name}`}
                      title="Show receivers"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900"
                    >
                      <PeopleIcon />
                    </Link>
                    <button
                      onClick={() => updateSegment(race, "delete")}
                      disabled={segmentBusyRaceId === race.id}
                      aria-label={`Delete segment for ${race.name}`}
                      title={
                        segmentBusyRaceId === race.id
                          ? "Deleting segment..."
                          : "Delete segment"
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    >
                      {segmentBusyRaceId === race.id ? (
                        <span className="text-[10px]">...</span>
                      ) : (
                        <DeleteIcon />
                      )}
                    </button>
                  </div>
                </div>
                ))}
            </div>
          )}

          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Resend&apos;s free plan allows 3 segments. Keep each race segment
            until you no longer need to send broadcasts to it, then delete it
            to free a slot. Deleting a segment does not delete its contacts.
          </div>
        </section>
      )}

      {createSegmentOpen && (
        <>
          <button
            aria-label="Close create segment dialog"
            className="fixed inset-0 z-40 cursor-default bg-black/20"
            onClick={() => setCreateSegmentOpen(false)}
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-segment-title"
            className="fixed bottom-0 left-0 right-0 z-50 mx-auto max-w-lg rounded-t-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 id="create-segment-title" className="font-medium">
                  Create segment
                </h2>
                <p className="mt-0.5 text-xs text-gray-400">
                  Choose a race to create and sync its Resend segment.
                </p>
              </div>
              <button
                onClick={() => setCreateSegmentOpen(false)}
                className="text-sm text-gray-500 hover:text-black"
              >
                Close
              </button>
            </div>
            {races.some((race) => !race.resend_segment_id) ? (
              <>
                <label
                  htmlFor="segment-race"
                  className="mb-1.5 block text-sm font-medium text-gray-700"
                >
                  Race
                </label>
                <select
                  id="segment-race"
                  value={createSegmentRaceId}
                  onChange={(event) =>
                    setCreateSegmentRaceId(event.target.value)
                  }
                  className="mb-4 w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-gray-400"
                >
                  {orderedRaces
                    .filter((race) => !race.resend_segment_id)
                    .map((race) => (
                      <option key={race.id} value={race.id}>
                        {race.name} ·{" "}
                        {new Date(race.date).toLocaleDateString("da-DK")}
                      </option>
                    ))}
                </select>
                <button
                  onClick={createSelectedSegment}
                  disabled={!createSegmentRaceId || !!segmentBusyRaceId}
                  className="w-full rounded-lg bg-black py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-80 disabled:opacity-40"
                >
                  {segmentBusyRaceId ? "Creating segment..." : "Create segment"}
                </button>
              </>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Every race already has a segment. Delete a segment before
                creating another one.
              </p>
            )}
          </section>
        </>
      )}

      {broadcastRace && (
        <>
          <button
            aria-label="Close broadcast form"
            className="fixed inset-0 bg-black/20 z-40 cursor-default"
            onClick={() => setBroadcastRace(null)}
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="broadcast-title"
            className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-2xl shadow-xl p-6 max-w-lg mx-auto"
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 id="broadcast-title" className="font-medium">
                  Broadcast mail
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {broadcastRace.name} · all contacts in this segment
                </p>
              </div>
              <button
                onClick={() => setBroadcastRace(null)}
                aria-label="Close"
                className="text-sm text-gray-500 hover:text-black"
              >
                Close
              </button>
            </div>
            <div className="flex flex-col gap-3">
              <div>
                <label
                  htmlFor="broadcast-subject"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Subject
                </label>
                <input
                  id="broadcast-subject"
                  value={broadcastSubject}
                  onChange={(event) => setBroadcastSubject(event.target.value)}
                  placeholder={`Race day info — ${broadcastRace.name}`}
                  className="w-full border border-gray-200 rounded-lg px-3.5 py-2.5 text-sm outline-none focus:border-gray-400"
                />
              </div>
              <div>
                <label
                  htmlFor="broadcast-message"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Message
                </label>
                <textarea
                  id="broadcast-message"
                  value={broadcastMessage}
                  onChange={(event) => setBroadcastMessage(event.target.value)}
                  rows={6}
                  placeholder="Hi everyone, thanks for joining us..."
                  className="w-full border border-gray-200 rounded-lg px-3.5 py-2.5 text-sm outline-none focus:border-gray-400 resize-none"
                />
              </div>
              {communicationsError && (
                <p className="text-sm text-red-700">{communicationsError}</p>
              )}
              <button
                onClick={sendBroadcast}
                disabled={
                  broadcastSending ||
                  !broadcastSubject.trim() ||
                  !broadcastMessage.trim()
                }
                className="w-full py-2.5 bg-black text-white text-sm font-medium rounded-lg hover:opacity-80 transition-opacity disabled:opacity-40"
              >
                {broadcastSending
                  ? "Sending broadcast..."
                  : "Send broadcast"}
              </button>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
