"use client";

import { Race } from "@/types";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { updateRace } from "./updateRace";

export default function BackToVideo({ race }: { race: Race }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function switchToVideo() {
    if (await updateRace(race.id, { timer_mode: "video" })) router.refresh();
    else setFailed(true);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 pt-4 text-sm text-gray-500">
      {race.status === "active"
        ? "This race started with video."
        : "This race still has pictures from the video to review and delete."}{" "}
      <button
        onClick={switchToVideo}
        className="underline hover:text-black transition-colors"
      >
        Switch back to video
      </button>
      {failed && (
        <span className="text-red-600 ml-2">
          Could not switch. Please try again.
        </span>
      )}
    </div>
  );
}
