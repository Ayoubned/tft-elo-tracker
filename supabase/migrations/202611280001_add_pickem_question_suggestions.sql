-- Community-submitted Pick'ems question ideas. Reads are server-side and admin-only.
create table if not exists public.pickem_question_suggestions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.pickem_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 8 and 180),
  details text check (details is null or char_length(details) <= 600),
  answer_type text not null check (answer_type in ('player', 'boolean')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 500),
  question_id uuid references public.pickem_questions(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists pickem_question_suggestions_event_created_idx
  on public.pickem_question_suggestions(event_id, created_at desc);
create index if not exists pickem_question_suggestions_status_idx
  on public.pickem_question_suggestions(status);

alter table public.pickem_question_suggestions enable row level security;
-- No client-facing SELECT/UPDATE policies are intentionally defined.
-- Friends submit through the authenticated API; the admin API checks the existing admin cookie.
-- The service-role key remains server-only.
