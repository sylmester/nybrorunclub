"use client";

import { formatTime } from "@/lib/formatTime";
import { getRunnerStart } from "@/lib/startGroups";
import { Lap, Participant, Race, VideoTimerState } from "@/types";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AddLap from "./AddLap";
import ReviewCard from "./ReviewCard";
import StartGroups, { waitingWarning } from "./StartGroups";
import { updateRace } from "./updateRace";

const POLL_MS = 2000;
const DETECTOR_TIMEOUT_SECONDS = 30;
const RECENT_COUNT = 20;

function Clock({ race }: { race: Race }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (race.status !== "active") return;
    const interval = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(interval);
  }, [race.status]);

  const end =
    race.status === "finished" && race.ended_at
      ? Date.parse(race.ended_at)
      : now;
  const elapsed = end === null ? 0 : end - Date.parse(race.started_at!);
  return (
    <div className="text-4xl font-mono font-medium">
      {formatTime(Math.max(0, elapsed))}
    </div>
  );
}

function ConnectionStatus({
  state,
  offline,
}: {
  state: VideoTimerState | null;
  offline: boolean;
}) {
  if (offline)
    return (
      <span>
        <strong className="font-semibold text-red-700">
          Can&apos;t reach the website
        </strong>{" "}
        · check this device&apos;s internet
      </span>
    );
  if (!state) return <span className="text-gray-500">Connecting…</span>;

  const seen = state.detectorSeenSecondsAgo;
  if (seen === null || seen >= DETECTOR_TIMEOUT_SECONDS)
    return (
      <span>
        <strong className="font-semibold text-red-700">
          Detector not connected
        </strong>{" "}
        · laps are not being recorded
      </span>
    );

  const last = state.lastCrossingSecondsAgo;
  return (
    <span>
      <strong className="font-semibold text-green-700">Video connected</strong>{" "}
      ·{" "}
      {last === null
        ? "no crossings yet"
        : `last crossing ${last < 60 ? `${last} seconds` : `${Math.floor(last / 60)} min`} ago`}
    </span>
  );
}

interface Props {
  initialRace: Race;
  participants: Participant[];
  initialLaps: Lap[];
}

export default function VideoTimer({
  initialRace,
  participants,
  initialLaps,
}: Props) {
  const router = useRouter();
  const [state, setState] = useState<VideoTimerState | null>(null);
  const [offline, setOffline] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const race = state?.race ?? initialRace;
  const laps = state?.laps ?? initialLaps;
  const review = state?.review ?? [];
  const isActive = race.status === "active";

  const refresh = useCallback(async () => {
    // A slow answer must not replace a newer one
    const request = ++latestRequest.current;
    try {
      const res = await fetch(`/api/races/${initialRace.id}/video`);
      if (!res.ok) throw new Error();
      const next: VideoTimerState = await res.json();
      if (request !== latestRequest.current) return;
      setState(next);
      setOffline(false);
      // Another official switched to the manual timer
      if (next.race.timer_mode !== "video") router.refresh();
    } catch {
      if (request === latestRequest.current) setOffline(true);
    }
  }, [initialRace.id, router]);

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    let stopped = false;
    async function poll() {
      await refresh();
      if (!stopped) timeout = setTimeout(poll, POLL_MS);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timeout);
    };
  }, [refresh]);

  // Returns an error message, or null when it worked
  async function send(url: string, method: string, body?: object) {
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      const problem = res.ok
        ? null
        : ((await res.json().catch(() => null))?.error ??
          "Something went wrong. Please try again.");
      await refresh();
      return problem as string | null;
    } catch {
      return "Can't reach the website. Please try again.";
    }
  }

  function changeCrossing(id: string, body: object) {
    return send(`/api/crossings/${id}`, "PATCH", body);
  }

  async function dismiss(id: string) {
    const problem = await changeCrossing(id, { action: "dismiss" });
    if (!problem) setDismissedIds((prev) => [...prev, id]);
    return problem;
  }

  async function restoreLast() {
    const id = dismissedIds[dismissedIds.length - 1];
    setError(await changeCrossing(id, { action: "restore" }));
    setDismissedIds((prev) => prev.filter((d) => d !== id));
  }

  async function undoLap(lap: Lap, bibNumber: number | null) {
    if (!confirm(`Undo lap for bib #${bibNumber}?`)) return;
    const crossing = state?.lapCrossings.find((c) => c.lap_id === lap.id);
    setError(
      crossing
        ? await changeCrossing(crossing.id, { action: "undo" })
        : await send(`/api/races/${race.id}/video/laps/${lap.id}`, "DELETE"),
    );
  }

  async function deletePhotos() {
    if (
      review.length > 0 &&
      !confirm(
        `${review.length} detection${review.length === 1 ? " is" : "s are"} not reviewed yet. Delete the pictures anyway?`,
      )
    )
      return;
    setError(await send(`/api/races/${race.id}/video/photos`, "DELETE"));
    setDismissedIds([]);
  }

  async function finishRace() {
    if (!confirm(`${waitingWarning(race)}End the race?`)) return;
    const saved = await updateRace(race.id, {
      status: "finished",
      ended_at: new Date().toISOString(),
    });
    if (!saved) {
      setError("The race did not end. Please try again.");
      return;
    }
    setError(
      review.length === 0
        ? await send(`/api/races/${race.id}/video/photos`, "DELETE")
        : null,
    );
    setDismissedIds([]);
    await refresh();
  }

  async function switchToManual() {
    if (
      !confirm(
        "Switch to the manual timer? Laps already recorded are kept, but the camera stops recording new ones.",
      )
    )
      return;
    if (await updateRace(race.id, { timer_mode: "manual" })) router.refresh();
    else setError("Could not switch. Please try again.");
  }

  const lapsByParticipant = new Map<string, Lap[]>();
  for (const lap of [...laps].sort((a, b) => a.elapsed_ms - b.elapsed_ms)) {
    const list = lapsByParticipant.get(lap.participant_id) ?? [];
    list.push(lap);
    lapsByParticipant.set(lap.participant_id, list);
  }

  const participantRows = participants
    .filter((p) => p.bib_number !== null)
    .map((participant) => {
      const participantLaps = lapsByParticipant.get(participant.id) ?? [];
      const targetLaps = participant.laps_count ?? race.laps_count;
      return {
        participant,
        lapsCompleted: participantLaps.length,
        targetLaps,
        lastElapsed: participantLaps.at(-1)?.elapsed_ms ?? null,
        finished: participantLaps.length >= targetLaps,
      };
    })
    .sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (!a.finished && a.lapsCompleted !== b.lapsCompleted)
        return b.lapsCompleted - a.lapsCompleted;
      return (a.lastElapsed ?? Infinity) - (b.lastElapsed ?? Infinity);
    });

  // Distances can start at different times, so compare the time of day
  const lapsCount = new Map(participants.map((p) => [p.id, p.laps_count]));
  const crossedAt = (lap: Lap) =>
    lap.elapsed_ms +
    (getRunnerStart(race, {
      laps_count: lapsCount.get(lap.participant_id) ?? null,
    }) ?? 0);
  const recentLaps = [...laps]
    .sort((a, b) => crossedAt(b) - crossedAt(a))
    .slice(0, RECENT_COUNT);

  // After the race, stay in review until the pictures are gone
  const showReview =
    isActive || review.length > 0 || (state?.photoCount ?? 0) > 0;

  return (
    <main className="min-h-screen p-4 md:p-8 max-w-5xl mx-auto">
      <a
        href="/admin/dashboard"
        className="text-sm text-gray-500 hover:text-black mb-6 inline-block"
      >
        ← Dashboard
      </a>

      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-2xl font-medium">{race.name}</h1>
          <p className="text-gray-500 mt-1 text-sm">
            {race.laps_count} laps · {race.lap_distance_m}m
          </p>
        </div>
        <div className="text-right">
          <Clock race={race} />
          <div className="mt-2">
            {isActive ? (
              <button
                onClick={finishRace}
                className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm"
              >
                End race
              </button>
            ) : (
              <span className="text-sm text-gray-500">Race finished</span>
            )}
          </div>
        </div>
      </div>

      <StartGroups race={race} onChange={refresh} />

      {isActive && (
        <div className="flex flex-wrap justify-between items-center gap-x-6 gap-y-1 bg-gray-50 rounded-xl px-4 py-2 mb-8 text-sm">
          <ConnectionStatus state={state} offline={offline} />
          <button
            onClick={switchToManual}
            className="py-2 text-gray-600 hover:text-black transition-colors"
          >
            Switch to manual timer
          </button>
        </div>
      )}

      {!isActive && showReview && (
        <div className="flex flex-wrap justify-between items-center gap-3 bg-gray-50 rounded-xl px-4 py-3 mb-8 text-sm">
          <span>
            {review.length > 0
              ? "Finish the last reviews, then delete the pictures."
              : "Everything is reviewed. Delete the pictures when you are happy with the results."}
          </span>
          <button
            onClick={deletePhotos}
            className="border border-gray-300 bg-white hover:bg-gray-100 transition-colors rounded-lg px-4 py-2 font-medium"
          >
            Delete pictures
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-red-600 text-sm mb-6">
          {error}
        </p>
      )}

      {showReview && (
        <div className="flex flex-col lg:flex-row gap-10 mb-10">
          <section className="flex-1 min-w-0">
            <h2 className="font-semibold text-[15px]">
              Detections to review ({review.length})
            </h2>
            <p className="text-sm text-gray-500 mt-0.5 mb-3">
              Type the right bib. The lap gets the time the runner crossed the
              line.
            </p>
            <div className="flex flex-col gap-3">
              {review.map((crossing) => (
                <ReviewCard
                  key={crossing.id}
                  crossing={crossing}
                  race={race}
                  participants={participants}
                  onAssign={(bib_number) =>
                    changeCrossing(crossing.id, {
                      action: "assign",
                      bib_number,
                    })
                  }
                  onDismiss={() => dismiss(crossing.id)}
                />
              ))}
              {review.length === 0 && (
                <p className="border border-dashed border-gray-300 rounded-xl px-4 py-7 text-center text-[15px] text-gray-600">
                  Nothing to review.
                  {isActive && " New detections show up here."}
                </p>
              )}
              {dismissedIds.length > 0 && (
                <p className="text-sm text-gray-600">
                  {dismissedIds.length} marked as not a runner.
                  <button
                    onClick={restoreLast}
                    className="underline hover:text-black px-2 py-2"
                  >
                    Bring back the last one
                  </button>
                </p>
              )}
            </div>
          </section>

          <section className="lg:w-[340px] shrink-0">
            <AddLap
              race={race}
              participants={participants}
              onAdd={(bib_number, time) =>
                send(`/api/races/${race.id}/video/laps`, "POST", {
                  bib_number,
                  ...time,
                })
              }
            />
            <h2 className="font-semibold text-[15px] mb-3">
              Recent recordings
            </h2>
            <div className="flex flex-col gap-2">
              {recentLaps.map((lap) => {
                const participant = participants.find(
                  (p) => p.id === lap.participant_id,
                );
                const targetLaps = participant?.laps_count ?? race.laps_count;
                const lapNumber =
                  (lapsByParticipant.get(lap.participant_id) ?? []).findIndex(
                    (l) => l.id === lap.id,
                  ) + 1;
                const reviewed = state?.lapCrossings.some(
                  (c) => c.lap_id === lap.id && c.reviewed,
                );
                return (
                  <div
                    key={lap.id}
                    className="flex items-center gap-3 border border-gray-200 rounded-lg pl-3.5 pr-1 py-1.5"
                  >
                    <span className="font-mono font-medium text-lg w-11 shrink-0">
                      #{participant?.bib_number}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{participant?.name}</p>
                      <p className="text-xs text-gray-500">
                        {lapNumber >= targetLaps ? (
                          <span className="text-green-700">Finished</span>
                        ) : (
                          `Lap ${lapNumber}`
                        )}
                        {reviewed && " · reviewed"}
                      </p>
                    </div>
                    <span className="font-mono text-sm text-gray-600">
                      {formatTime(lap.elapsed_ms)}
                    </span>
                    <button
                      onClick={() =>
                        undoLap(lap, participant?.bib_number ?? null)
                      }
                      disabled={!state}
                      className="text-xs text-amber-700 hover:text-amber-900 transition-colors px-2.5 py-3"
                    >
                      Undo
                    </button>
                  </div>
                );
              })}
              {recentLaps.length === 0 && (
                <p className="text-sm text-gray-500">No laps yet.</p>
              )}
            </div>
          </section>
        </div>
      )}

      <section>
        <h2 className="font-semibold text-[15px] mb-3">Participants</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="font-medium pb-2 pr-3">Pos.</th>
                <th className="font-medium pb-2 pr-3">Bib</th>
                <th className="font-medium pb-2 pr-3">Name</th>
                <th className="font-medium pb-2 pr-3">Gender</th>
                <th className="font-medium pb-2 pr-3">Team</th>
                <th className="font-medium pb-2 pr-3 text-right">Target</th>
                <th className="font-medium pb-2 pr-3 text-right">
                  Finish time
                </th>
                <th className="font-medium pb-2 text-right">Progress</th>
              </tr>
            </thead>
            <tbody>
              {participantRows.map((row, i) => (
                <tr
                  key={row.participant.id}
                  className={`border-b border-gray-100 ${row.finished ? "text-green-700" : ""}`}
                >
                  <td className="py-3 pr-3">{i + 1}</td>
                  <td className="py-3 pr-3 font-mono font-medium">
                    {row.participant.bib_number}
                  </td>
                  <td className="py-3 pr-3">{row.participant.name}</td>
                  <td className="py-3 pr-3">{row.participant.gender ?? "—"}</td>
                  <td className="py-3 pr-3">{row.participant.team ?? "—"}</td>
                  <td className="py-3 pr-3 text-right">
                    {((row.targetLaps * race.lap_distance_m) / 1000).toFixed(0)}{" "}
                    km
                  </td>
                  <td className="py-3 pr-3 text-right font-mono">
                    {row.finished && row.lastElapsed !== null
                      ? formatTime(row.lastElapsed)
                      : "—"}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    {row.lapsCompleted}/{row.targetLaps}
                    {row.finished && " ✓"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
