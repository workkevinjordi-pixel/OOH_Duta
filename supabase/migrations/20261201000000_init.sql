-- M0: skema awal Grand Rivera DOOH

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  public_token text unique not null default replace(gen_random_uuid()::text, '-', ''),
  property text not null default 'grand-rivera',
  location text,
  template_id text not null,
  name text not null,
  phone_wa text not null,
  interested boolean not null default false,
  consent_display boolean not null,
  consent_age boolean not null,
  consent_version text not null,
  status text not null default 'submitted'
    check (status in ('submitted','processing','generated','pending_review','approved',
                      'queued','aired','rejected','failed','media_deleted')),
  reject_reason text,
  photo_path text,
  output_dooh_path text,
  output_story_path text,
  output_wa_path text,
  queue_position int,
  scheduled_air_at timestamptz,
  aired_at timestamptz,
  wa_notified_at timestamptz,
  deleted_media_at timestamptz,
  utm jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index submissions_status_idx on public.submissions (status);
create index submissions_phone_idx on public.submissions (phone_wa, created_at);

create table public.events (
  id bigserial primary key,
  submission_id uuid references public.submissions(id) on delete set null,
  session_id text,
  name text not null,
  props jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index events_name_idx on public.events (name, created_at);

create table public.moderation_log (
  id bigserial primary key,
  submission_id uuid not null references public.submissions(id) on delete cascade,
  moderator_email text not null,
  action text not null check (action in ('approve','reject','skip','requeue')),
  reason_code text check (reason_code in (
    'quality_face_distorted','quality_blur_dark','quality_wrong_crop',
    'content_inappropriate','content_not_own_photo','content_minor','other')),
  note text,
  created_at timestamptz not null default now()
);

create table public.settings (
  key text primary key,
  value jsonb not null
);

insert into public.settings (key, value) values
  ('retention_days', '7'),
  ('submissions_open', 'true');
-- slot_interval_sec, ugc_slots_per_loop, loop_sec sengaja belum diisi (D12, menunggu keputusan bisnis)

create or replace function public.set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger submissions_updated_at before update on public.submissions
  for each row execute function public.set_updated_at();

-- Semua akses lewat server (service role). RLS aktif tanpa policy publik.
alter table public.submissions enable row level security;
alter table public.events enable row level security;
alter table public.moderation_log enable row level security;
alter table public.settings enable row level security;

-- Bucket privat
insert into storage.buckets (id, name, public) values
  ('uploads', 'uploads', false),
  ('outputs', 'outputs', false),
  ('templates', 'templates', false)
on conflict (id) do nothing;
