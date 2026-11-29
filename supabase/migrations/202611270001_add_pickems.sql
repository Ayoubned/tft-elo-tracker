-- Pick'ems for the Set 19 ranked race. Apply after the existing schema.sql.
create table if not exists public.pickem_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 32),
  linked_player_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pickem_events (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null unique references public.competitions(id) on delete cascade,
  title text not null,
  locks_at timestamptz not null,
  status text not null default 'open' check (status in ('open','closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.pickem_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pickem_events(id) on delete cascade,
  question_key text not null,
  prompt text not null,
  answer_type text not null default 'player' check (answer_type in ('player','boolean')),
  points integer not null default 100 check (points > 0),
  resolution_mode text not null default 'automatic' check (resolution_mode in ('automatic','admin')),
  result_player_id uuid references public.players(id) on delete set null,
  result_boolean boolean,
  resolved_at timestamptz,
  sort_order integer not null default 0,
  unique(event_id, question_key)
);

create table if not exists public.pickem_entries (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pickem_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(event_id, user_id)
);

create table if not exists public.pickem_answers (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.pickem_entries(id) on delete cascade,
  question_id uuid not null references public.pickem_questions(id) on delete cascade,
  selected_player_id uuid references public.players(id) on delete set null,
  selected_boolean boolean,
  updated_at timestamptz not null default now(),
  unique(entry_id, question_id),
  check (num_nonnulls(selected_player_id, selected_boolean) = 1)
);

create index if not exists pickem_entries_event_idx on public.pickem_entries(event_id);
create index if not exists pickem_answers_entry_idx on public.pickem_answers(entry_id);

alter table public.pickem_profiles enable row level security;
alter table public.pickem_events enable row level security;
alter table public.pickem_questions enable row level security;
alter table public.pickem_entries enable row level security;
alter table public.pickem_answers enable row level security;

-- App access is server-mediated. The service role is never exposed to the browser.
-- The API verifies Supabase Auth ownership and enforces the lock timestamp.

insert into public.pickem_events (competition_id, title, locks_at)
select id, 'Set 19 Ranked Race Pick’ems', '2026-12-01T23:00:00Z'::timestamptz
from public.competitions where active = true
on conflict (competition_id) do update
set title = excluded.title, locks_at = excluded.locks_at;

insert into public.pickem_questions (event_id, question_key, prompt, answer_type, points, resolution_mode, sort_order)
select e.id, q.question_key, q.prompt, q.answer_type, q.points, q.resolution_mode, q.sort_order
from public.pickem_events e
cross join (values
  ('final_first', 'Who finishes the race in 1st place?', 'player', 100, 'automatic', 1),
  ('final_second', 'Who finishes the race in 2nd place?', 'player', 75, 'automatic', 2),
  ('final_third', 'Who finishes the race in 3rd place?', 'player', 50, 'automatic', 3),
  ('first_challenger', 'Who reaches Challenger first?', 'player', 100, 'automatic', 4),
  ('any_challenger', 'Will anyone finish the race in Challenger?', 'boolean', 50, 'automatic', 5),
  ('dark_horse', 'Who will be the dark horse of the race?', 'player', 75, 'admin', 6)
) as q(question_key, prompt, answer_type, points, resolution_mode, sort_order)
on conflict (event_id, question_key) do nothing;
