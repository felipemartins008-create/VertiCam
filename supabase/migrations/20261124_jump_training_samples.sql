-- VertiCam ML Data Flywheel: tabela + bucket privado (write-only para o app)
-- Cole e execute no SQL Editor do Supabase (projeto beqonvotausteldwvhyz).

create table if not exists public.jump_training_samples (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  jump_type text not null check (jump_type in ('CMJ', 'SJ')),
  jump_index smallint not null check (jump_index between 0 and 2),
  event_kind text not null check (event_kind in ('takeoff', 'landing')),
  fps real not null,
  slow_mo_factor real not null default 1,
  confirmed_time real not null,
  auto_time real,
  was_corrected boolean not null default false,
  frame_count smallint not null check (frame_count between 1 and 32),
  event_tile_index smallint not null check (event_tile_index >= 0),
  tile_size smallint not null default 128,
  cols smallint not null default 4,
  rows smallint not null default 3,
  strip_path text not null,
  approved boolean not null default false,
  exported_at timestamptz
);

create index if not exists idx_jump_training_samples_created
  on public.jump_training_samples (created_at desc);

alter table public.jump_training_samples enable row level security;

grant insert on table public.jump_training_samples to anon, authenticated;

drop policy if exists "Allow app to submit feet crop training samples" on public.jump_training_samples;
create policy "Allow app to submit feet crop training samples"
  on public.jump_training_samples
  for insert
  to anon, authenticated
  with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('jump-training-crops', 'jump-training-crops', false, 524288, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "Allow app to upload feet crop strips" on storage.objects;
create policy "Allow app to upload feet crop strips"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'jump-training-crops');
