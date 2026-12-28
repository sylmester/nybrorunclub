"use client";

import { formatTime } from "@/lib/formatTime";
import { getRunnerStart } from "@/lib/startGroups";
import { Participant, Race, VideoTimerState } from "@/types";
import Image from "next/image";
import { useState } from "react";

interface Props {
  crossing: VideoTimerState["review"][number];
  race: Race;
  participants: Participant[];
  // Both return an error message, or null when it worked
  onAssign: (bibNumber: number) => Promise<string | null>;
  onDismiss: () => Promise<string | null>;
}

export default function ReviewCard({
  crossing,
  race,
  participants,
  onAssign,
  onDismiss,
}: Props) {
  const [bib, setBib] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const participant = participants.find(
    (p) => bib !== "" && p.bib_number === Number(bib),
  );

  // Without a bib we can't know which start the runner's time counts from
  const runner =
    participant ??
    participants.find(
      (p) => p.bib_number !== null && p.bib_number === crossing.bib_number,
    );
  const start =
    race.group_started_at && !runner
      ? null
      : getRunnerStart(race, runner ?? { laps_count: null });
  const crossedAt = Date.parse(crossing.crossed_at);
  const inputId = `bib-${crossing.id}`;

  async function run(action: () => Promise<string | null>) {
    if (saving) return;
    setSaving(true);
    setError(await action());
    setSaving(false);
  }

  return (
    <article className="flex flex-wrap gap-5 border border-gray-200 rounded-xl p-3">
      {crossing.has_photo ? (
        <a
          href={`/api/crossings/${crossing.id}/photo`}
          target="_blank"
          title="Open the picture"
          className="shrink-0"
        >
          <Image
            src={`/api/crossings/${crossing.id}/photo`}
            alt="The runner at the finish line"
            width={150}
            height={200}
            unoptimized
            className="w-36 h-48 object-contain bg-gray-100 rounded-lg"
          />
        </a>
      ) : (
        <div className="w-36 h-48 shrink-0 bg-gray-100 rounded-lg flex items-center justify-center text-sm text-gray-500">
          No picture
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (bib === "") setError("Type a bib number first.");
          else run(() => onAssign(Number(bib)));
        }}
        className="flex-1 basis-64 min-w-0 flex flex-col justify-between gap-3"
      >
        <div className="flex justify-between items-baseline gap-3">
          <span className="font-medium text-[15px]">
            {crossing.bib_number === null
              ? "Number not readable"
              : participants.some((p) => p.bib_number === crossing.bib_number)
                ? `Read as ${crossing.bib_number}`
                : `Read as ${crossing.bib_number}, not in this race`}
          </span>
          <span className="font-mono text-xl">
            {start !== null && crossedAt >= start
              ? formatTime(crossedAt - start)
              : `at ${new Date(crossedAt).toLocaleTimeString("en-GB")}`}
          </span>
        </div>

        <div>
          <label
            htmlFor={inputId}
            className="block text-sm text-gray-600 mb-1.5"
          >
            Bib number
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              inputMode="numeric"
              autoComplete="off"
              value={bib}
              onChange={(e) => {
                setBib(e.target.value.replace(/\D/g, "").slice(0, 4));
                setError(null);
              }}
              className="w-24 border-2 border-gray-400 focus:border-black outline-none rounded-lg px-3 py-2 text-2xl font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="bg-black text-white hover:bg-gray-800 transition-colors rounded-lg px-5 py-3 font-medium text-sm disabled:opacity-30"
            >
              Save lap
            </button>
            <button
              type="button"
              onClick={() => run(onDismiss)}
              disabled={saving}
              className="px-3 py-3 text-sm text-gray-600 hover:text-black transition-colors disabled:opacity-30"
            >
              Not a runner
            </button>
          </div>
        </div>

        <p
          aria-live="polite"
          className={`text-sm min-h-5 ${error ? "text-red-600" : "text-green-700"}`}
        >
          {error ?? participant?.name}
        </p>
      </form>
    </article>
  );
}
