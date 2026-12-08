-- Public study records are curated through the project backend.
create table public.study_pipeline_trials (
  id text primary key,
  name text not null,
  entities text[] not null check (cardinality(entities) > 0),
  drugs text[] not null check (cardinality(drugs) > 0),
  partners text[] not null default '{}',
  drug_classes text[] not null check (cardinality(drug_classes) > 0),
  manufacturers text[] not null check (cardinality(manufacturers) > 0),
  keywords text[] not null default '{}',
  sponsor text not null,
  phase text not null,
  setting text not null,
  regimen text not null,
  design text not null,
  endpoint text not null,
  status text not null,
  registry_url text not null check (registry_url like 'https://%'),
  registry_date date,
  reviewed_on date not null,
  evidence text not null,
  assessment text not null,
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array')
);

alter table public.study_pipeline_trials enable row level security;
revoke all on table public.study_pipeline_trials from public, anon, authenticated;
grant select on table public.study_pipeline_trials to anon, authenticated;
grant select, insert, update, delete on table public.study_pipeline_trials to service_role;
create policy "Read curated studies" on public.study_pipeline_trials
  for select to anon, authenticated using (true);
