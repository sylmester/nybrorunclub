export function formatTime(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0)
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// Reads "1:02:14" or "62:14" as milliseconds. Returns null for anything else.
export function parseTime(text: string) {
  const match = text.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/);
  if (!match) return null;

  const [hours, minutes, seconds] = match.slice(1).map((n) => Number(n ?? 0));
  if (seconds > 59 || (match[1] !== undefined && minutes > 59)) return null;
  return (hours * 3600 + minutes * 60 + seconds) * 1000;
}
