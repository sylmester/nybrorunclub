import { Race } from "@/types";

// Returns whether the race was saved
export async function updateRace(raceId: string, changes: Partial<Race>) {
  try {
    const res = await fetch(`/api/races/${raceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    return res.ok;
  } catch {
    return false;
  }
}
