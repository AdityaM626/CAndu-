begin;

create table public.approval_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null check (workspace_id ~ '^[0-9a-f]{64}$'),
  label text not null check (length(label) <= 100),
  caption text not null check (length(caption) <= 5000),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  client_name text not null check (length(client_name) <= 200),
  reply text not null check (length(reply) between 1 and 5000),
  source text not null check (source in ('paste','gmail','whatsapp_export')),
  message_time text not null check (length(message_time) <= 256 and (source <> 'paste' or message_time = '')),
  recorded_at timestamptz not null default clock_timestamp(),
  decision text not null check (decision in ('approved','approved_with_changes','changes_requested','unclear')),
  approvals jsonb not null,
  edit_tasks jsonb not null,
  schedule_notes jsonb not null,
  clarifying_questions jsonb not null,
  model text not null,
  prompt_version text not null,
  replaces_id uuid unique,
  creative_file_name text,
  creative_size_bytes bigint,
  creative_sha256 text,
  unique (workspace_id,id),
  foreign key (workspace_id,replaces_id) references public.approval_records(workspace_id,id),
  check (id <> replaces_id)
);

create index approval_history on public.approval_records (workspace_id, recorded_at desc);
alter table public.approval_records enable row level security;
revoke all on public.approval_records from public, anon, authenticated, service_role;
grant select, insert on public.approval_records to service_role;

create function public.guard_approval_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'Records are append-only';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.workspace_id,0));
  if (select count(*) from public.approval_records where workspace_id = new.workspace_id) >= 250 then
    raise exception 'workspace_limit';
  end if;
  new.recorded_at := clock_timestamp();
  return new;
end;
$$;
create trigger guard_approval before insert or update or delete on public.approval_records
for each row execute function public.guard_approval_record();

create function public.read_approval_records(p_workspace text) returns setof jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(r) - 'workspace_id' from public.approval_records r
  where r.workspace_id = p_workspace order by r.recorded_at desc;
$$;
revoke all on function public.read_approval_records(text) from public, anon, authenticated;
grant execute on function public.read_approval_records(text) to service_role;
commit;
