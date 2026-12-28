# Nybro Run Club — nybrorunclub.dk

A web app for Nybrogård Løbeklub. Handles public race sign-up, live timing, results, and a blog. Built with Next.js 16, Supabase, and deployed on Vercel.

---

## What it does

- **Public sign-up** — participants register for upcoming races at `/signup`
- **Live race results** — public leaderboard updates in real time as laps are recorded
- **Admin race timer** — authenticated admin assigns bibs, starts a timer, records laps by bib number
- **Blog** — admin writes markdown posts with hero images and multi-image slideshows

---

## Tech stack

| Layer     | Choice                                     |
| --------- | ------------------------------------------ |
| Framework | Next.js 16.2 (App Router, webpack bundler) |
| Language  | TypeScript                                 |
| Styling   | Tailwind CSS v4                            |
| Database  | Supabase (Postgres)                        |
| Realtime  | Supabase Realtime (postgres_changes)       |
| Auth      | NextAuth.js v4 with Credentials provider   |
| Storage   | Supabase Storage (`blog-images` bucket)    |
| Hosting   | Vercel                                     |
| Domain    | nybrorunclub.dk (registered at Simply.com) |
| Emails    | Resend                                     |

---

## Project structure

```
app/
  admin/
    dashboard/
      page.tsx              ← Races, blog posts, and communications tabs
    communications/
      [raceId]/
        page.tsx            ← Resend segment receivers
    races/
      new/
        page.tsx            ← Create race form
      [id]/
        edit/
          page.tsx          ← Server component wrapper
          EditRaceClient.tsx← Edit race form (name, date, lap distance, available_laps)
        timer/
          page.tsx          ← Server component, picks the start screen or a timer
          StartRace.tsx     ← Start with video (checklist) or with the manual timer
          TimerClient.tsx   ← Manual timer: numpad bib input, participant table
          StartGroups.tsx   ← Clock and Start button per distance, for separate starts
          VideoTimer.tsx    ← Video timer: detections to review, recent laps
        participants/
          page.tsx          ← Server component wrapper
          ParticipantsClient.tsx ← Bib assignment, paid toggle, comment sheet, delete
    posts/
      new/
        page.tsx            ← New post form
      [id]/
        edit/
          page.tsx          ← Edit post form
  races/
    [id]/
      page.tsx              ← Public race page (server component, uses supabaseAdmin)
      LiveLeaderboard.tsx   ← Client component with Realtime subscription
  blog/
    page.tsx                ← Public blog index
    [slug]/
      page.tsx              ← Public post page
  signup/
    page.tsx                ← Public sign-up form
  api/
    auth/
      [...nextauth]/
        route.ts            ← NextAuth credentials handler
    races/
      route.ts              ← GET all races (admin), POST create race
      public/
        route.ts            ← GET upcoming visible races, or one race by ?race=<id> even if hidden (signup form)
      [id]/
        route.ts            ← PATCH update race, DELETE race
        groups/
          route.ts          ← PATCH start a distance, or undo its start
        segment/
          route.ts          ← Create/sync or delete a race's Resend segment
        video/
          route.ts          ← GET live state for the video timer
          laps/route.ts     ← POST a lap typed by hand in a video race
          laps/[lapId]/route.ts ← DELETE a lap typed by hand (undo)
          photos/route.ts   ← DELETE all crossing photos of a finished race
    participants/
      route.ts              ← GET all participants (admin), POST sign up
      [id]/
        route.ts            ← PATCH update participant, DELETE participant
    email/
      broadcast/
        route.ts            ← Create and send a Resend Marketing broadcast
    laps/
      route.ts              ← POST record a lap
      [id]/
        route.ts            ← DELETE a lap (undo)
    crossings/
      route.ts              ← POST a finish line crossing (bib detector)
      [id]/
        route.ts            ← PATCH assign, dismiss, restore or undo a crossing
        photo/route.ts      ← GET the crossing's photo (admin)
    detector/
      heartbeat/route.ts    ← POST "still running" (bib detector)
    posts/
      route.ts              ← GET all posts (admin), POST create post
      [id]/
        route.ts            ← PATCH update post, DELETE post
      upload/
        route.ts            ← POST upload image to Supabase Storage
  login/
    page.tsx                ← Password login form
  page.tsx                  ← Public home page
  layout.tsx                ← Root layout with SessionProvider
  Providers.tsx             ← NextAuth SessionProvider wrapper
  globals.css               ← Tailwind v4 import
components/
  ImageSlideshow.tsx        ← Client component: prev/next, dots, thumbnail strip
lib/
  supabase.ts               ← Supabase anon client (browser-safe)
  supabaseAdmin.ts          ← Supabase service role client (server-only)
  utils.ts                  ← generateSlug helper
  videoLaps.ts              ← Which video crossings count as laps
  timerKey.ts               ← Checks the bib detector's key
types/
  index.ts                  ← Shared TypeScript types
proxy.ts                    ← Next.js 16 middleware (protects /admin/* routes)
```

---

## Database schema

```sql
races (
  id uuid PK,
  name text,
  date date,
  resend_segment_id text nullable, -- Resend Marketing segment for race signups
  laps_count int,           -- max of available_laps, used as race default
  lap_distance_m int,
  available_laps int[],     -- e.g. {14,28,42} for 7/14/21km at 500m laps
  status text,              -- 'pending' | 'active' | 'finished'
  is_visible boolean,
  description text nullable,
  started_at timestamptz nullable,
  ended_at timestamptz nullable,
  timer_mode text nullable, -- 'video' | 'manual'; null = manual from the start
  detector_seen_at timestamptz nullable, -- last heartbeat from the bib detector
  start_times jsonb nullable,      -- planned time per distance, e.g. {"42": "09:30", "28": "10:00"}
  group_started_at jsonb nullable, -- when each distance started, null = still waiting
  created_at timestamptz
)

participants (
  id uuid PK,
  race_id uuid FK → races.id ON DELETE CASCADE,
  name text NOT NULL,
  email text nullable,      -- null for migrated historical runners
  gender text nullable,
  birth_year int nullable,
  team text nullable,       -- hallway name e.g. "AB-lige"
  bib_number int nullable,  -- assigned by admin before race
  laps_count int nullable,  -- participant's chosen distance in laps
  is_member boolean,        -- lives at Nybrogård or external participant
  paid boolean,
  comments text nullable,
  created_at timestamptz
)

laps (
  id uuid PK,
  race_id uuid FK → races.id,
  participant_id uuid FK → participants.id ON DELETE CASCADE,
  lap_number int,
  recorded_at timestamptz,
  elapsed_ms bigint         -- milliseconds since the runner's distance started
)

crossings (                 -- reported by the bib detector, video races only
  id uuid PK,
  race_id uuid FK → races.id ON DELETE CASCADE,
  participant_id uuid nullable FK → participants.id ON DELETE CASCADE,
  lap_id uuid nullable FK → laps.id ON DELETE SET NULL, -- null = did not count
  bib_number int nullable,  -- as read by the detector, null = unreadable
  crossed_at timestamptz,
  status text,              -- 'review' | 'assigned' | 'dismissed'
  reviewed boolean,         -- an official typed the bib
  photo_path text nullable, -- in the private crossing-photos bucket
  created_at timestamptz
)

posts (
  id uuid PK,
  title text,
  slug text UNIQUE,
  summary text nullable,
  content text,             -- markdown
  hero_image_url text nullable,
  images text[],            -- slideshow images
  is_visible boolean,
  published_at timestamptz nullable,
  updated_at timestamptz,
  created_at timestamptz
)
```

### Video timer

Apply `supabase/migrations/20261228000000_add_video_timer.sql` to the Supabase
database before deploying. It also creates the private `crossing-photos`
storage bucket.

### Start times per distance

Apply `supabase/migrations/20261228120000_add_start_groups.sql`. Races where
everyone starts together work without it.

### Resend race broadcasts

Apply `supabase/migrations/20261012000000_add_resend_segment_id_to_races.sql`
to the Supabase database before deploying. Creating a race creates its Resend
Marketing segment; race sign-ups are added as contacts in that segment. The
sign-up confirmation remains a separate transactional email. Admin broadcasts
are sent once to the race's entire segment and include Resend's unsubscribe
link. Transactional confirmations and broadcasts use
`Nybro run club <loebeklubben@updates.nybrorunclub.dk>` as the sender, and use
that same address for email replies/contact.

Email authentication is managed in DNS, not by this app. Publish and verify a
DMARC TXT record for the sending domain (`_dmarc.updates.nybrorunclub.dk`)
using the policy recommended by Resend and your DNS provider; also ensure the
domain's SPF and DKIM records are configured and verified in Resend.

The dashboard's **Communications** tab lists race segments and provides
broadcast, receiver-list, and segment-deletion actions. Keep a race's segment
until any post-race broadcast (such as a thank-you) is no longer needed, then
delete it from the communications tab to free a slot. The same tab can create
a missing segment or sync existing participants into it.
Deleting a segment does not delete its contacts from Resend, so those contacts
continue to count toward the account's contact limit. A race with a segment
cannot be deleted until the segment has been explicitly deleted first.

### RLS

RLS is enabled on all tables. Participants has an INSERT-only public policy (sign-up form). All other writes go through `supabaseAdmin` (service role), bypassing RLS. Public race pages use `supabaseAdmin` server-side to read participant data without exposing emails.

```sql
-- Participants: public can insert (sign-up), nobody can read without service role
create policy "Anyone can sign up" on participants for insert with check (true);

-- Laps: added to realtime publication for live leaderboard
alter publication supabase_realtime add table laps;
```

---

## Key flows

### Sign-up flow

1. Participant visits `/signup` (or `/signup?race=<id>` from a shared link)
2. Form fetches upcoming visible races from `/api/races/public`. A shared link loads only its own race, even if the race is still hidden, and never falls back to another
3. Distance options derived from `race.available_laps` × `race.lap_distance_m`
4. On submit → `POST /api/participants` → row created with `laps_count`, no bib yet
5. Participant appears immediately on public race page pending list

### Race day flow

1. Admin opens `/admin/races/[id]/participants`
2. Assigns bib numbers (manually or auto-assign by sign-up order)
3. Opens `/admin/races/[id]/timer` → starts with video or the manual timer
4. Manual timer: types bib numbers on numpad as runners finish laps → `POST /api/laps`
5. Public leaderboard at `/races/[id]` updates in real time via Supabase Realtime

### Video timer flow

The setup steps for helpers are on the site at `/admin/video-setup`.

The [bib detector](https://github.com/sylmester/bib-detector) reports every
finish line crossing to `POST /api/crossings` with `TIMER_API_KEY` in the
`x-timer-key` header:

```json
{ "race_id": "...", "bib_number": 12, "crossed_at": "2026-12-28T09:41:07.250+00:00", "photo": "<base64 JPEG>" }
```

- Crossings are only used while the race is timed with video. Those before the
  start, within 30 seconds after it, or after the end are dropped.
- A bib that belongs to one participant becomes a lap, unless the runner has a
  lap within 30 seconds (`MIN_CROSSING_GAP_MS`) or has completed their distance.
- Unreadable bibs, and numbers nobody in the race has, go to review with their
  photo. An official types the bib and the runner gets the lap at the time they
  crossed the line.
- Officials can add a lap by hand, now or at an earlier race time. A camera
  crossing of the same runner within 30 seconds of it does not count again.
- Laps are recalculated per runner on every change (`syncVideoLaps`), so a
  missed lap can be added late without spoiling the finish time.
- Photos are only served to logged-in admins, and only kept for crossings that
  went to review. They are deleted when the race ends with nothing left to
  review, or with the Delete pictures button.

The keypad and `/api/laps` do not use any of these rules. Switching a video
race to manual sets `timer_mode` and stops new crossings from counting.

### Separate starts per distance

- Set in the race form (`start_times`). Empty, or the same time for all, means
  everyone starts together and `group_started_at` stays null.
- Starting the race starts the earliest distance. Officials start the others on
  the race screen (`/api/races/[id]/groups`). The planned time is only shown;
  the press sets the start.
- `races.started_at` is the first start. A runner's own start comes from
  `getRunnerStart` in `lib/startGroups.ts`, and `laps.elapsed_ms` counts from
  it, so results need no conversion.
- Runners whose distance has not started can't get laps, on both timers.

### Blog flow

1. Admin creates post at `/admin/posts/new` with MDEditor
2. Uploads hero image and slideshow images (reuse same `/api/posts/upload` route)
3. Images stored in Supabase Storage `blog-images` bucket
4. Publish toggles `is_visible`

---

## Public leaderboard columns by race status

| Status     | Columns shown                                                  |
| ---------- | -------------------------------------------------------------- |
| `pending`  | Name, gender, team, distance — signup list, no timing          |
| `active`   | + Bib, progress (laps done/target), finish time — live updates |
| `finished` | + Position, per-lap split times                                |

---

## Environment variables

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server-only, never expose to client
NEXTAUTH_SECRET=                   # openssl rand -base64 32
NEXTAUTH_URL=                      # http://localhost:3000 or https://nybrorunclub.dk
ADMIN_PASSWORD=                    # single admin password
TIMER_API_KEY=                     # openssl rand -base64 32, same as timer_api_key in the bib detector
```

---

## Auth

NextAuth.js v4 with Credentials provider. Single `ADMIN_PASSWORD` env variable, JWT sessions, no database adapter. `proxy.ts` protects all `/admin/*` routes.

---

## Known quirks

### Bundler: webpack not Turbopack

`@uiw/react-md-editor` is incompatible with Turbopack. Dev script uses `--webpack` flag:

```json
"dev": "next dev --webpack"
```

### Next.js 16 breaking changes

- `params` in pages and API routes is a Promise: `const { id } = await params`
- Middleware is `proxy.ts` exporting `proxy`, not `middleware.ts`
- Tailwind v4: `@import "tailwindcss"` not `@tailwind` directives

### Supabase caching

Both clients override global fetch with `cache: 'no-store'` to prevent Next.js caching stale data in production.

### Two Supabase clients

- `lib/supabase.ts` — anon key, safe in client components and browser
- `lib/supabaseAdmin.ts` — service role key, server-only. Never import in client components. Used in all API routes and server components that read sensitive data (emails, participant details).

### Public race page uses supabaseAdmin

`app/races/[id]/page.tsx` uses `supabaseAdmin` (not the anon client) to fetch participants server-side, selecting only public fields. This keeps emails and other sensitive data server-side only while still rendering the public leaderboard.

---

## Local development

```bash
npm install
npm run dev   # uses --webpack flag
```

Visit `http://localhost:3000`. Admin at `/admin/dashboard`. Sign-up at `/signup`.

---

## Deployment

Pushes to `main` auto-deploy to Vercel. DNS at Simply.com:

- `A` record: `@` → Vercel IP
- `CNAME` record: `www` → Vercel-provided value

---

## Roadmap

- [ ] Phase 2: Email — confirmation on sign-up, admin broadcast to all participants
- [ ] Waitlist when race is full
- [ ] Capacity limits per distance
- [ ] Result email post-race with personal finish time
- [ ] Multiple admin users
- [ ] QR code on public results page
