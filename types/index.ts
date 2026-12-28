export type RaceStatus = "pending" | "active" | "finished";
export type TimerMode = "manual" | "video";

export interface Race {
  id: string;
  name: string;
  date: string;
  description: string | null;
  laps_count: number;
  lap_distance_m: number;
  available_laps: number[];
  status: RaceStatus;
  started_at: string | null;
  created_at: string;
  ended_at: string | null;
  is_visible: boolean;
  resend_segment_id: string | null;
  timer_mode: TimerMode | null;
  detector_seen_at: string | null;
  // Both keyed by laps_count, and null when all distances start together
  start_times: Record<number, string | undefined> | null;
  group_started_at: Record<number, string | null | undefined> | null;
}

export interface Participant {
  id: string;
  race_id: string;
  bib_number: number | null;
  name: string;
  email: string | null;
  gender: string | null;
  birth_year: number | null;
  team: string | null;
  is_member: boolean;
  comments: string | null;
  paid: boolean;
  laps_count: number | null;
  created_at: string;
}

export interface Lap {
  id: string;
  race_id: string;
  participant_id: string;
  lap_number: number;
  recorded_at: string;
  elapsed_ms: number;
}

// What the video timer page gets from /api/races/[id]/video
export interface VideoTimerState {
  race: Race;
  laps: Lap[];
  review: {
    id: string;
    bib_number: number | null;
    crossed_at: string;
    has_photo: boolean;
  }[];
  lapCrossings: { id: string; lap_id: string; reviewed: boolean }[];
  photoCount: number;
  detectorSeenSecondsAgo: number | null;
  lastCrossingSecondsAgo: number | null;
}

export type Post = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  content: string;
  hero_image_url: string | null;
  images: string[] | null;
  is_visible: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};
