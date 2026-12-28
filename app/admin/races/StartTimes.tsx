"use client";

import { distanceLabel } from "@/lib/startGroups";

// The times to save, or null when every distance starts together
export function readStartTimes(laps: number[], times: Record<number, string>) {
  const filled = laps.filter((l) => times[l]);
  if (filled.length === 0) return null;
  if (filled.length < laps.length) return "incomplete";
  return Object.fromEntries(laps.map((l) => [l, times[l]]));
}

interface Props {
  laps: number[];
  lapDistanceM: number;
  times: Record<number, string>;
  onChange: (times: Record<number, string>) => void;
}

export default function StartTimes({
  laps,
  lapDistanceM,
  times,
  onChange,
}: Props) {
  if (laps.length < 2) return null;

  return (
    <fieldset>
      <legend className="text-sm text-gray-500 mb-1">
        Start times <span className="text-gray-400">(optional)</span>
      </legend>
      <p className="text-sm text-gray-500 mb-2">
        Leave empty if all distances start together. You start each group
        yourself on the timer page.
      </p>
      <div className="flex flex-col gap-2">
        {[...laps].reverse().map((l) => (
          <div key={l} className="flex items-center gap-3">
            <label htmlFor={`start-${l}`} className="w-20 text-sm">
              {distanceLabel(l, lapDistanceM)}
            </label>
            <input
              id={`start-${l}`}
              type="time"
              value={times[l] ?? ""}
              onChange={(e) => onChange({ ...times, [l]: e.target.value })}
              className="border border-gray-200 rounded-lg px-4 py-2 outline-none focus:border-gray-400"
            />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
