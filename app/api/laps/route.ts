import {
  findParticipantByBib,
  getLapTimes,
  insertLap,
  isDoubleCrossing,
} from "@/lib/laps";
import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { race_id, bib_number, elapsed_ms } = await req.json();

  const participant = await findParticipantByBib(race_id, bib_number);
  if (!participant)
    return NextResponse.json(
      { error: "Participant not found" },
      { status: 404 },
    );

  const { lapTimes, error: lapsError } = await getLapTimes(participant.id);
  if (lapsError)
    return NextResponse.json({ error: lapsError }, { status: 500 });

  if (isDoubleCrossing(lapTimes, elapsed_ms))
    return NextResponse.json(
      { error: "Lap already recorded less than a minute ago" },
      { status: 409 },
    );

  const { data, error } = await insertLap(
    participant,
    lapTimes.length + 1,
    elapsed_ms,
  );

  if (error) return NextResponse.json({ error }, { status: 500 });
  return NextResponse.json({ ...data, participant });
}
