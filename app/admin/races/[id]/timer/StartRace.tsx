"use client";

import { getStartGroups, groupLabel } from "@/lib/startGroups";
import { Race, VideoTimerState } from "@/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { updateRace } from "./updateRace";

const DETECTOR_TIMEOUT_SECONDS = 30;

interface Props {
  race: Race;
  bibCount: number;
  missingBibCount: number;
}

export default function StartRace({ race, bibCount, missingBibCount }: Props) {
  const router = useRouter();
  const [checked, setChecked] = useState<string[]>([]);
  const [detectorSeen, setDetectorSeen] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let stopped = false;

    async function check() {
      try {
        const res = await fetch(`/api/races/${race.id}/video`);
        if (!res.ok || stopped) return;
        const state: VideoTimerState = await res.json();
        setDetectorSeen(state.detectorSeenSecondsAgo);
        // Someone else started the race
        if (state.race.status !== "pending") router.refresh();
      } catch {
        if (!stopped) setDetectorSeen(null);
      }
    }

    check();
    const interval = setInterval(check, 5000);
    return () => {
      stopped = true;
      clearInterval(interval);
    };
  }, [race.id, router]);

  const connected =
    detectorSeen !== null && detectorSeen < DETECTOR_TIMEOUT_SECONDS;

  const checks = [
    {
      id: "camera",
      title: "Camera is on a tripod and sees the whole finish line",
      help: "Place it a little above head height, facing the runners, so bibs are visible for a few seconds before the line.",
    },
    {
      id: "computer",
      title: "The computer is plugged in and online",
      help: "The detector sends each crossing over the internet. Turn off sleep mode.",
    },
    {
      id: "clock",
      title: "The computer's clock is set automatically",
      help: "Lap times come from this clock. Check that date and time are set to update by themselves.",
    },
    {
      id: "detector",
      title: "The detector is running with this race's id",
      help: "Copy the id below into the detector's settings, then start it.",
    },
    {
      id: "bibs",
      title: "Every participant has a bib number",
      help:
        missingBibCount > 0
          ? `${missingBibCount} participant${missingBibCount === 1 ? " has" : "s have"} no bib yet. A number that nobody has goes to review during the race.`
          : "A number that nobody has goes to review during the race.",
    },
  ];
  const checksLeft = checks.length - checked.length;

  function toggle(id: string) {
    setChecked((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  }

  const groups = getStartGroups(race);
  const firstGroup = groups[0];
  const firstLabel = firstGroup && groupLabel(firstGroup, race.lap_distance_m);

  async function start(video: boolean) {
    const started_at = new Date().toISOString();
    setStarting(true);
    setError(null);

    const saved = await updateRace(race.id, {
      status: "active",
      started_at,
      ...(firstGroup
        ? {
            group_started_at: Object.fromEntries(
              groups.flatMap((group) =>
                group.laps.map((laps) => [
                  laps,
                  group === firstGroup ? started_at : null,
                ]),
              ),
            ),
          }
        : {}),
      ...(video ? { timer_mode: "video" as const } : {}),
    });

    if (saved) router.refresh();
    else {
      setStarting(false);
      setError("The race did not start. Please try again.");
    }
  }

  async function copyId() {
    try {
      await navigator.clipboard.writeText(race.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The id is on screen, so it can still be selected and copied by hand
    }
  }

  const canStart = bibCount > 0 && !starting;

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
            {race.laps_count} laps · {race.lap_distance_m}m · {bibCount}{" "}
            participant{bibCount === 1 ? "" : "s"} with bibs
          </p>
        </div>
        <div className="text-4xl font-mono font-medium text-gray-400">0:00</div>
      </div>

      {bibCount === 0 && (
        <p className="text-gray-600 text-sm mb-6">
          No participants with bib numbers assigned yet. Go to the{" "}
          <a
            href={`/admin/races/${race.id}/participants`}
            className="underline hover:text-black"
          >
            participants page
          </a>{" "}
          to assign bibs before starting.
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-600 text-sm mb-6">
          {error}
        </p>
      )}

      {firstGroup && (
        <section className="bg-gray-50 rounded-xl px-4 py-3 mb-6 text-sm">
          <h2 className="font-semibold text-[15px]">
            {groups.length} separate starts
          </h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 my-1.5">
            {groups.map((group) => (
              <li key={group.plannedTime}>
                <span className="font-mono">{group.plannedTime}</span>{" "}
                <span className="font-medium">
                  {groupLabel(group, race.lap_distance_m)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-gray-600">
            Starting the race starts {firstLabel}. You start the others from the
            next screen, when they go. Change the times on the{" "}
            <a
              href={`/admin/races/${race.id}/edit`}
              className="underline hover:text-black"
            >
              edit page
            </a>
            .
          </p>
        </section>
      )}

      <div className="flex flex-col md:flex-row gap-6 items-start">
        <section className="w-full md:flex-1 min-w-0 border-2 border-black rounded-2xl p-5 md:p-6">
          <h2 className="text-xl font-medium">Start with video</h2>
          <p className="text-gray-600 text-sm mt-1">
            The camera reads bibs and records laps. You review the ones it
            can&apos;t read.
          </p>

          <p
            className={`rounded-lg px-4 py-3 text-sm my-4 ${connected ? "bg-green-50" : "bg-amber-50"}`}
          >
            {connected ? (
              <>
                <strong className="font-semibold text-green-800">
                  Detector connected
                </strong>{" "}
                · heard from it {detectorSeen} seconds ago
              </>
            ) : (
              <>
                <strong className="font-semibold text-amber-800">
                  Detector not connected
                </strong>{" "}
                · this updates by itself when the detector starts
              </>
            )}
          </p>

          <ul className="border-b border-gray-200">
            {checks.map((check) => (
              <li
                key={check.id}
                className="flex gap-3.5 items-start border-t border-gray-200 py-3.5"
              >
                <input
                  type="checkbox"
                  id={`check-${check.id}`}
                  checked={checked.includes(check.id)}
                  onChange={() => toggle(check.id)}
                  className="w-5 h-5 mt-0.5 shrink-0 accent-black"
                />
                <div>
                  <label
                    htmlFor={`check-${check.id}`}
                    className="font-medium cursor-pointer"
                  >
                    {check.title}
                  </label>
                  <p className="text-sm text-gray-600 mt-0.5">{check.help}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-2 text-sm my-4">
            <span className="text-gray-600">Race id</span>
            <code className="bg-gray-100 rounded-md px-2.5 py-1.5 break-all">
              {race.id}
            </code>
            <button
              onClick={copyId}
              className="px-2 py-1.5 underline text-gray-600 hover:text-black transition-colors"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-4">
            <button
              onClick={() => start(true)}
              disabled={!canStart}
              className="bg-black text-white hover:bg-gray-800 transition-colors rounded-lg px-7 py-3.5 text-lg font-medium disabled:opacity-30"
            >
              {firstGroup
                ? `Start ${firstLabel} with video`
                : "Start race with video"}
            </button>
            <span className="text-sm text-gray-600">
              {checksLeft === 0
                ? "Everything is checked."
                : `${checksLeft} check${checksLeft === 1 ? "" : "s"} left. You can still start.`}
            </span>
          </div>

          <Link
            href="/admin/video-setup"
            target="_blank"
            className="text-sm text-gray-600 underline hover:text-black"
          >
            First time? Follow the full setup guide
          </Link>
        </section>

        <section className="w-full md:w-72 shrink-0 border border-gray-200 rounded-2xl p-5 md:p-6">
          <h2 className="text-xl font-medium">Start with manual timer</h2>
          <p className="text-gray-600 text-sm mt-1 mb-4">
            Type each bib on the number pad as runners pass. No camera needed.
          </p>
          <button
            onClick={() => start(false)}
            disabled={!canStart}
            className="border border-gray-300 hover:bg-gray-50 transition-colors rounded-lg px-5 py-2.5 text-sm font-medium disabled:opacity-30"
          >
            {firstGroup ? `Start ${firstLabel} manually` : "Start manual timer"}
          </button>
        </section>
      </div>
    </main>
  );
}
