-- Admin question management: descriptions, configurable answer choices, and safe archival.
alter table public.pickem_questions
  add column if not exists description text,
  add column if not exists choices jsonb,
  add column if not exists is_active boolean not null default true;

-- Existing questions remain active and retain their current default answer options.
create index if not exists pickem_questions_event_active_sort_idx
  on public.pickem_questions(event_id, is_active, sort_order);
