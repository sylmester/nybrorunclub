import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { countRacePhotos, getRaceLaps } from "@/lib/videoLaps";
import { notFound } from "next/navigation";
import { Race, Participant } from "@/types";
import BackToVideo from "./BackToVideo";
import StartRace from "./StartRace";
import TimerClient from "./TimerClient";
import VideoTimer from "./VideoTimer";

export default async function TimerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const { data } = await supabaseAdmin
    .from("races")
    .select("*")
    .eq("id", id)
    .single();

  if (!data) notFound();
  const race = data as Race;

  const { data: participantData } = await supabaseAdmin
    .from("participants")
    .select("*")
    .eq("race_id", id)
    .order("bib_number");
  const participants = (participantData ?? []) as Participant[];

  if (race.status === "pending")
    return (
      <StartRace
        race={race}
        bibCount={participants.filter((p) => p.bib_number !== null).length}
        missingBibCount={
          participants.filter((p) => p.bib_number === null).length
        }
      />
    );

  const laps = await getRaceLaps(id);

  if (race.timer_mode === "video")
    return (
      <VideoTimer
        initialRace={race}
        participants={participants}
        initialLaps={laps}
      />
    );

  // Only set to manual when a video race was switched over
  const startedWithVideo = race.timer_mode === "manual";
  // Pictures are reviewed and deleted on the video timer
  const showBackToVideo =
    startedWithVideo &&
    (race.status === "active" || (await countRacePhotos(id)) > 0);

  return (
    <>
      {showBackToVideo && <BackToVideo race={race} />}
      <TimerClient
        race={race}
        initialParticipants={participants}
        initialLaps={laps}
      />
    </>
  );
}
