"use client";

import { formatTime, parseTime } from "@/lib/formatTime";
import { getRunnerStart } from "@/lib/startGroups";
import { Participant, Race } from "@/types";
import { useState } from "react";

interface Props {
  race: Race;
  participants: Participant[];
  // Returns an error message, or null when it worked
  onAdd: (
    bibNumber: number,
    time: { elapsed_ms: number } | { crossed_at: string },
  ) => Promise<string | null>;
}

export default function AddLap({ race, participants, onAdd }: Props) {
  const [bib, setBib] = useState("");
  const [time, setTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(
    null,
  );

  const isActive = race.status === "active";
  const participant = participants.find(
    (p) => bib !== "" && p.bib_number === Number(bib),
  );

  async function add() {
    if (saving) return;
    const fail = (text: string) => setMessage({ text, ok: false });

    if (bib === "") return fail("Type a bib number first.");
    if (time.trim() === "" && !isActive)
      return fail("Type the race time, because the race has ended.");
    const now = time.trim() === "" ? Date.now() : null;
    const typedMs = parseTime(time);
    if (now === null && typedMs === null)
      return fail("Type the time like 24:36 or 1:02:14.");

    setSaving(true);
    const error = await onAdd(
      Number(bib),
      now === null
        ? { elapsed_ms: typedMs! }
        : { crossed_at: new Date(now).toISOString() },
    );
    setSaving(false);
    if (error) return fail(error);

    const start = participant && getRunnerStart(race, participant);
    const elapsedMs = now === null ? typedMs : start && now - start;
    setMessage({
      text: elapsedMs
        ? `#${bib} added at ${formatTime(elapsedMs)}`
        : `#${bib} added`,
      ok: true,
    });
    setBib("");
    setTime("");
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      className="mb-8"
    >
      <h2 className="font-semibold text-[15px]">Add a lap by hand</h2>
      <p className="text-sm text-gray-500 mt-0.5 mb-3">
        For runners the camera missed.
        {isActive && " Leave the time empty to use the time now."}
      </p>
      <div className="flex gap-2 items-end">
        <div>
          <label
            htmlFor="add-bib"
            className="block text-sm text-gray-600 mb-1.5"
          >
            Bib number
          </label>
          <input
            id="add-bib"
            inputMode="numeric"
            autoComplete="off"
            value={bib}
            onChange={(e) => {
              setBib(e.target.value.replace(/\D/g, "").slice(0, 4));
              setMessage(null);
            }}
            className="w-24 h-12 border-2 border-gray-400 focus:border-black outline-none rounded-lg px-3 text-2xl font-mono"
          />
        </div>
        <div className="flex-1 min-w-0">
          <label
            htmlFor="add-time"
            className="block text-sm text-gray-600 mb-1.5"
          >
            {race.group_started_at ? "Time since their start" : "Race time"}
          </label>
          <input
            id="add-time"
            autoComplete="off"
            placeholder={isActive ? "now" : "24:36"}
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              setMessage(null);
            }}
            className="w-full h-12 border-2 border-gray-400 focus:border-black outline-none rounded-lg px-3 text-lg font-mono placeholder:text-gray-500"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="h-12 bg-black text-white hover:bg-gray-800 transition-colors rounded-lg px-4 font-medium text-sm disabled:opacity-30"
        >
          Add lap
        </button>
      </div>
      <p
        aria-live="polite"
        className={`text-sm min-h-5 mt-2 ${message && !message.ok ? "text-red-600" : "text-green-700"}`}
      >
        {message?.text ?? participant?.name}
      </p>
    </form>
  );
}
