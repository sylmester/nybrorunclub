"use client";

import { formatTime } from "@/lib/formatTime";
import {
  getStartGroups,
  groupLabel,
  isFirstStart,
  StartGroup,
} from "@/lib/startGroups";
import { Race } from "@/types";
import { useEffect, useState } from "react";

const SAVE_ATTEMPTS = 4;
const RETRY_MS = 1500;

// Said before ending a race that some distances have not started
export function waitingWarning(race: Race) {
  const waiting = getStartGroups(race).filter((group) => !group.startedAt);
  if (waiting.length === 0) return "";
  const labels = waiting.map((g) => groupLabel(g, race.lap_distance_m));
  return `Not started yet: ${labels.join(", ")}. `;
}

export function confirmEndRace(race: Race) {
  const warning = waitingWarning(race);
  return warning === "" || confirm(`${warning}End the race anyway?`);
}

interface Props {
  race: Race;
  onChange: (race: Race) => void | Promise<void>;
}

// One row per start, for races where the distances start at different times
export default function StartGroups({ race, onChange }: Props) {
  const [now, setNow] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groups = getStartGroups(race);
  const ticking = race.status === "active" && groups.length > 0;

  useEffect(() => {
    if (!ticking) return;
    const interval = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(interval);
  }, [ticking]);

  if (groups.length === 0) return null;

  // Returns an error message, or null when it worked
  async function save(body: object) {
    // The body holds the moment Start was pressed, so a retry loses no time
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(`/api/races/${race.id}/groups`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (res.ok) {
          await onChange(data);
          return null;
        }
        if (res.status < 500) return data.error as string;
      } catch {
        // No connection, or not a real answer
      }
      if (attempt === SAVE_ATTEMPTS)
        return "Can't reach the website. Please try again.";
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }

  async function change(action: "start" | "undo", group: StartGroup) {
    const started_at = new Date().toISOString();
    const label = groupLabel(group, race.lap_distance_m);
    if (action === "undo" && !confirm(`Undo the start of ${label}?`)) return;

    setSaving(true);
    setError(null);
    setError(await save({ action, laps: group.laps, started_at }));
    setSaving(false);
  }

  const end =
    race.status === "finished" && race.ended_at
      ? Date.parse(race.ended_at)
      : now;

  return (
    <section className="mb-8">
      <h2 className="font-semibold text-[15px] mb-2">Starts</h2>
      <ul className="border-b border-gray-200">
        {groups.map((group) => {
          const label = groupLabel(group, race.lap_distance_m);
          const startedAt = group.startedAt && Date.parse(group.startedAt);
          return (
            <li
              key={group.laps.join()}
              className="flex items-center gap-3 border-t border-gray-200 min-h-14 py-2"
            >
              <div className="flex-1 min-w-0">
                <p className="font-medium">{label}</p>
                {group.plannedTime && (
                  <p className="text-sm text-gray-500">
                    Planned {group.plannedTime}
                  </p>
                )}
              </div>
              {group.startedAt && startedAt ? (
                <>
                  {race.status === "active" &&
                    !isFirstStart(race, group.startedAt) && (
                      <button
                        key="undo"
                        onClick={() => change("undo", group)}
                        disabled={saving}
                        className="text-xs text-amber-700 hover:text-amber-900 transition-colors px-2.5 py-3 disabled:opacity-30"
                      >
                        Undo start
                      </button>
                    )}
                  <span className="font-mono text-xl">
                    {end === null
                      ? "–"
                      : formatTime(Math.max(0, end - startedAt))}
                  </span>
                </>
              ) : race.status === "active" ? (
                <button
                  key="start"
                  onClick={(e) => {
                    // So that Enter on the number pad can't press it again
                    e.currentTarget.blur();
                    change("start", group);
                  }}
                  disabled={saving}
                  className="bg-green-700 text-white hover:bg-green-800 transition-colors rounded-lg px-5 py-3 text-sm font-medium disabled:opacity-30"
                >
                  Start {label}
                </button>
              ) : (
                <span className="text-sm text-gray-500">Did not start</span>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-red-600 text-sm mt-2">
          {error}
        </p>
      )}
    </section>
  );
}
