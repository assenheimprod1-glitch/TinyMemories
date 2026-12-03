begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.family_role as enum ('owner','editor','viewer');
create type public.memory_type as enum ('funny_word','funny_sentence','funny_story','milestone','special_moment','other');
create type public.attachment_type as enum ('audio','image','video');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '' check (length(display_name)<=100),
  avatar_path text,
  preferred_language text not null default 'he' check (preferred_language in ('he','en')),
  created_at timestamptz not null default now()
);
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now()
);
create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  user_id uuid not null references auth.users,
  role public.family_role not null,
  created_at timestamptz not null default now(),
  unique (family_id,user_id)
);
create table public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  email text not null check (length(email)<=254),
  role public.family_role not null check (role <> 'owner'),
  token_hash text not null unique check (length(token_hash)=64),
  invited_by uuid not null references auth.users,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  nickname text check (length(nickname)<=100),
  birth_date date not null check (birth_date >= date '1900-01-01' and birth_date <= current_date),
  avatar_path text check (avatar_path is null or starts_with(avatar_path,family_id::text||'/'||id::text||'/')),
  accent_color text not null default '#d3a18d' check (accent_color ~ '^#[a-fA-F0-9]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (family_id,id)
);
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  created_by uuid not null references auth.users,
  type public.memory_type not null,
  content text not null check (length(btrim(content)) between 1 and 12000),
  correct_word text check (length(correct_word)<=300),
  description text check (length(description)<=24000),
  memory_date date check (memory_date >= date '1900-01-01'),
  tags text[] not null default '{}' check (cardinality(tags)<=300 and length(array_to_string(tags, ','))<=600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (family_id, child_id) references public.children (family_id, id) on delete cascade,
  unique (family_id, child_id, id)
);
create table public.memory_attachments (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories on delete cascade,
  type public.attachment_type not null,
  storage_path text not null unique,
  original_filename text not null check (length(original_filename) between 1 and 255),
  mime_type text not null check (length(mime_type) between 1 and 200),
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  duration_seconds numeric check (duration_seconds > 0 and duration_seconds <=1801),
  thumbnail_path text unique,
  created_at timestamptz not null default now(),
  check ((type='audio')=(duration_seconds is not null)),
  check (type='image' or thumbnail_path is null)
);
create table public.memory_favorites (
  user_id uuid not null references auth.users on delete cascade,
  memory_id uuid not null references public.memories on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,memory_id)
);
create table private.media_cleanup (
  bucket text not null,
  path text not null,
  family_id uuid not null,
  queued_at timestamptz not null default now(),
  primary key (bucket,path)
);
create index family_members_user on public.family_members (user_id,family_id);
create index invitations_family on public.family_invitations (family_id,expires_at);
create index memories_family_date on public.memories (family_id,memory_date desc nulls last,created_at desc,id desc) where deleted_at is null;
create index memories_family_created on public.memories (family_id,created_at desc,id desc) where deleted_at is null;
create index memories_child on public.memories (family_id,child_id,memory_date desc nulls last);
create index memories_type on public.memories (family_id,type,memory_date desc nulls last) where deleted_at is null;
create index memories_trash on public.memories (family_id,deleted_at) where deleted_at is not null;
create index attachments_memory on public.memory_attachments (memory_id,type);
create unique index one_audio_per_memory on public.memory_attachments (memory_id) where type='audio';
create index favorites_memory on public.memory_favorites (memory_id);
create index media_cleanup_family on private.media_cleanup (family_id,queued_at);

create function private.member_role(family uuid) returns public.family_role language sql stable security definer set search_path='' as $$
  select role from public.family_members where family_id=family and user_id=(select auth.uid())
$$;
create function private.can_edit(family uuid) returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(private.member_role(family) in ('owner','editor'),false)
$$;
create function private.can_read_memory(memory uuid, active_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.memories m where m.id=memory and private.member_role(m.family_id) is not null
    and (m.deleted_at is null or (not active_only and private.can_edit(m.family_id))))
$$;
create function private.updated() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end;
$$;
create trigger children_updated before update on public.children for each row execute function private.updated();
create trigger memories_updated before update on public.memories for each row execute function private.updated();

create function private.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name,preferred_language) values
    (new.id,left(coalesce(new.raw_user_meta_data->>'display_name',''),100),
      case new.raw_user_meta_data->>'preferred_language' when 'en' then 'en' else 'he' end) on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.new_profile();
insert into public.profiles (id) select id from auth.users on conflict do nothing;

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invitations enable row level security;
alter table public.children enable row level security;
alter table public.memories enable row level security;
alter table public.memory_attachments enable row level security;
alter table public.memory_favorites enable row level security;
alter table private.media_cleanup enable row level security;

revoke all on public.profiles,public.families,public.family_members,public.family_invitations,public.children,public.memories,public.memory_attachments,public.memory_favorites from public,anon,authenticated;
grant select on public.profiles,public.families,public.family_members,public.children,public.memories,public.memory_attachments,public.memory_favorites to authenticated;
grant update(display_name,preferred_language) on public.profiles to authenticated;
grant update(name) on public.families to authenticated;
grant insert(id,family_id,name,nickname,birth_date,accent_color),update(name,nickname,birth_date,accent_color,avatar_path),delete on public.children to authenticated;
grant insert,delete on public.memory_favorites to authenticated;

-- Shared writes go through guarded RPCs. Missing policies deny direct writes.
create policy profiles_read on public.profiles for select to authenticated using (id=(select auth.uid()));
create policy profiles_edit on public.profiles for update to authenticated using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy families_read on public.families for select to authenticated using (private.member_role(id) is not null);
create policy families_edit on public.families for update to authenticated using (private.member_role(id)='owner') with check (private.member_role(id)='owner');
create policy memberships_read on public.family_members for select to authenticated using (private.member_role(family_id) is not null);
create policy children_read on public.children for select to authenticated using (private.member_role(family_id) is not null);
create policy children_add on public.children for insert to authenticated with check (private.can_edit(family_id));
create policy children_edit on public.children for update to authenticated using (private.can_edit(family_id)) with check (private.can_edit(family_id));
create policy children_remove on public.children for delete to authenticated using (private.can_edit(family_id));
create policy memories_read on public.memories for select to authenticated using (private.member_role(family_id) is not null and (deleted_at is null or private.can_edit(family_id)));
create policy attachments_read on public.memory_attachments for select to authenticated using (private.can_read_memory(memory_id));
create policy favorites_read on public.memory_favorites for select to authenticated using (user_id=(select auth.uid()) and private.can_read_memory(memory_id));
create policy favorites_add on public.memory_favorites for insert to authenticated with check (user_id=(select auth.uid()) and private.can_read_memory(memory_id,true));
create policy favorites_remove on public.memory_favorites for delete to authenticated using (user_id=(select auth.uid()) and private.can_read_memory(memory_id));

create function public.create_family(family_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid(); family uuid;
begin
  if person is null then raise exception 'Authentication required' using errcode='42501'; end if;
  insert into public.families(name,created_by) values(btrim(family_name),person) returning id into family;
  insert into public.family_members(family_id,user_id,role) values(family,person,'owner');
  return family;
end;
$$;
create function public.invite_family(family uuid, invite_email text, invite_role public.family_role) returns text language plpgsql security definer set search_path='' as $$
declare token text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
  if private.member_role(family) is distinct from 'owner' then raise exception 'Owner required' using errcode='42501'; end if;
  if invite_role is null or invite_role='owner' or btrim(invite_email) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid invitation'; end if;
  insert into public.family_invitations(family_id,email,role,token_hash,invited_by,expires_at)
  values(family,lower(btrim(invite_email)),invite_role,encode(sha256(convert_to(token,'UTF8')),'hex'),auth.uid(),now()+interval '7 days');
  return token;
end;
$$;
create function public.accept_family_invite(token text) returns uuid language plpgsql security definer set search_path='' as $$
declare item public.family_invitations; person uuid:=auth.uid(); account_email text;
begin
  if person is null or token is null or token !~ '^[a-f0-9]{64}$' then raise exception 'Invalid invitation' using errcode='42501'; end if;
  select lower(email) into account_email from auth.users where id=person and email_confirmed_at is not null;
  select * into item from public.family_invitations where token_hash=encode(sha256(convert_to(token,'UTF8')),'hex') for update;
  if item.id is null or item.accepted_at is not null or item.expires_at<=now() or account_email is distinct from item.email then
    raise exception 'Invalid invitation' using errcode='42501';
  end if;
  insert into public.family_members(family_id,user_id,role) values(item.family_id,person,item.role) on conflict (family_id,user_id) do nothing;
  update public.family_invitations set accepted_at=now() where id=item.id;
  return item.family_id;
end;
$$;
create function public.list_family_members(family uuid)
returns table (id uuid,name text,role public.family_role,self boolean)
language sql stable security definer set search_path='' as $$
  select m.id,coalesce(nullif(p.display_name,''),u.email,''),m.role,m.user_id=(select auth.uid())
  from public.family_members m join auth.users u on u.id=m.user_id left join public.profiles p on p.id=m.user_id
  where m.family_id=family and private.member_role(family)='owner' order by m.created_at,m.id
$$;
create function public.change_member(family uuid, member uuid, new_role public.family_role default null)
returns void language plpgsql security definer set search_path='' as $$
declare target public.family_members;
begin
  perform 1 from public.families where id=family for update;
  if private.member_role(family) is distinct from 'owner' then raise exception 'Owner required' using errcode='42501'; end if;
  select * into strict target from public.family_members where family_id=family and id=member for update;
  if target.role='owner' and new_role is distinct from 'owner'
    and not exists(select 1 from public.family_members where family_id=family and role='owner' and id<>member) then
    raise exception 'Family must retain an owner' using errcode='23514';
  end if;
  if new_role is null then delete from public.family_members where id=member;
  else update public.family_members set role=new_role where id=member;
  end if;
end;
$$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',false,20971520,array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
 ('memory-images','memory-images',false,20971520,array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
 ('memory-audio','memory-audio',false,26214400,array['audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav','audio/x-wav','audio/aac','audio/flac','audio/x-m4a','audio/m4a']);

create function private.storage_family(path text) returns uuid language sql immutable set search_path='' as $$
  select case when split_part(path,'/',1) ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' then split_part(path,'/',1)::uuid end
$$;
create function private.can_upload(bucket text,path text) returns boolean language sql stable security definer set search_path='' as $$
  select private.can_edit(private.storage_family(path))
    and case when bucket='avatars' then path ~ '^[a-f0-9-]+/[a-f0-9-]+/[a-f0-9-]+[.](webp|png)$'
             when bucket in ('memory-images','memory-audio') then path ~ '^[a-f0-9-]+/[a-f0-9-]+/[a-f0-9-]{36}/[a-f0-9-]+[.][a-z0-9]+$'
             else false end
    and exists(select 1 from public.children c where c.family_id=private.storage_family(path) and c.id::text=split_part(path,'/',2))
$$;
create function private.is_attached(bucket text,path text) returns boolean language sql stable security definer set search_path='' as $$
  select (bucket='avatars' and exists(select 1 from public.children c where c.family_id=private.storage_family(path) and c.avatar_path=path))
  or (bucket in ('memory-images','memory-audio') and exists(select 1 from public.memory_attachments a
    where a.type=case bucket when 'memory-images' then 'image'::public.attachment_type else 'audio'::public.attachment_type end
      and (a.storage_path=path or a.thumbnail_path=path)))
$$;
create function private.can_read_object(bucket text,path text) returns boolean language sql stable security definer set search_path='' as $$
  select private.member_role(private.storage_family(path)) is not null and (
    (bucket='avatars' and private.is_attached(bucket,path))
    or (bucket in ('memory-images','memory-audio') and exists(
      select 1 from public.memory_attachments a join public.memories m on m.id=a.memory_id
      where m.family_id=private.storage_family(path)
        and a.type=case bucket when 'memory-images' then 'image'::public.attachment_type else 'audio'::public.attachment_type end
        and (a.storage_path=path or a.thumbnail_path=path) and (m.deleted_at is null or private.can_edit(m.family_id)))))
$$;
create function private.can_clean_object(bucket text,path text,object_owner text,created timestamptz) returns boolean language sql stable security definer set search_path='' as $$
  select bucket in ('avatars','memory-images','memory-audio') and private.can_edit(private.storage_family(path))
    and not private.is_attached(bucket,path)
    and (object_owner=(select auth.uid())::text or created < now()-interval '24 hours'
      or exists(select 1 from private.media_cleanup c where c.bucket=$1 and c.path=$2))
$$;
create policy tm_object_read on storage.objects for select to authenticated using (
  private.can_read_object(bucket_id,name) or private.can_clean_object(bucket_id,name,owner_id,created_at)
);
create policy tm_object_insert on storage.objects for insert to authenticated with check (private.can_upload(bucket_id,name));
create policy tm_object_delete on storage.objects for delete to authenticated using (private.can_clean_object(bucket_id,name,owner_id,created_at));

create function private.cleanup_attachment() returns trigger language plpgsql security definer set search_path='' as $$
declare bucket_name text:=case old.type when 'image' then 'memory-images' when 'audio' then 'memory-audio' end;
begin
  if bucket_name is not null then
    insert into private.media_cleanup(bucket,path,family_id) values(bucket_name,old.storage_path,private.storage_family(old.storage_path)) on conflict do nothing;
    if old.thumbnail_path is not null then
      insert into private.media_cleanup(bucket,path,family_id) values(bucket_name,old.thumbnail_path,private.storage_family(old.thumbnail_path)) on conflict do nothing;
    end if;
  end if;
  return old;
end;
$$;
create trigger enqueue_attachment_cleanup after delete on public.memory_attachments for each row execute function private.cleanup_attachment();

create function private.check_avatar() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.avatar_path is not distinct from old.avatar_path then return new; end if;
  if tg_op='UPDATE' and new.avatar_path is not null and not exists(
    select 1 from storage.objects o where o.bucket_id='avatars' and o.name=new.avatar_path
  ) then raise exception 'Missing avatar'; end if;
  if old.avatar_path is not null then
    insert into private.media_cleanup(bucket,path,family_id) values('avatars',old.avatar_path,old.family_id) on conflict do nothing;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
create trigger handle_avatar after update of avatar_path or delete on public.children for each row execute function private.check_avatar();

create function public.cleanup_media(family uuid)
returns table(bucket text,path text) language sql stable security definer set search_path='' as $$
  select o.bucket_id,o.name from storage.objects o
  where private.can_edit(family) and private.storage_family(o.name)=family
    and private.can_clean_object(o.bucket_id,o.name,o.owner_id,o.created_at)
    and (o.created_at < now()-interval '24 hours' or exists(select 1 from private.media_cleanup c where c.bucket=o.bucket_id and c.path=o.name))
  order by o.created_at limit 100
$$;
create function public.acknowledge_cleanup(family uuid) returns void language sql security definer set search_path='' as $$
  delete from private.media_cleanup c where c.family_id=family and private.can_edit(family)
    and not exists(select 1 from storage.objects o where o.bucket_id=c.bucket and o.name=c.path)
$$;

create function public.save_memory(family uuid, item jsonb, files jsonb, starred boolean, expected_at timestamptz default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  memory uuid:=(item->>'id')::uuid; child uuid:=(item->>'child_id')::uuid;
  existing public.memories; file jsonb; prefix text; kind public.attachment_type; bucket_name text;
  original text; thumb text; birth date; happened date:=nullif(item->>'memory_date','')::date;
begin
  if not private.can_edit(family) then raise exception 'Editing access required' using errcode='42501'; end if;
  if memory is null or child is null or jsonb_typeof(files) is distinct from 'array' or jsonb_array_length(files)>21 then raise exception 'Invalid memory'; end if;
  select c.birth_date into strict birth from public.children c where c.id=child and c.family_id=family for key share;
  if happened < birth then raise exception 'Memory predates child' using errcode='23514'; end if;
  perform pg_advisory_xact_lock(hashtextextended(memory::text,0));
  select * into existing from public.memories m where m.id=memory for update;
  if existing.id is not null and (existing.family_id<>family or existing.child_id<>child or existing.deleted_at is not null
    or (expected_at is null and existing.created_by<>auth.uid())) then raise exception 'Memory unavailable' using errcode='42501'; end if;
  if expected_at is not null and existing.updated_at is distinct from expected_at then raise exception 'Memory changed' using errcode='40001'; end if;
  insert into public.memories(id,family_id,child_id,created_by,type,content,correct_word,description,memory_date,tags)
  values(memory,family,child,auth.uid(),(item->>'type')::public.memory_type,item->>'content',nullif(item->>'correct_word',''),nullif(item->>'description',''),
    happened,array(select jsonb_array_elements_text(item->'tags')))
  on conflict(id) do update set type=excluded.type,content=excluded.content,correct_word=excluded.correct_word,
    description=excluded.description,memory_date=excluded.memory_date,tags=excluded.tags;
  prefix:=family::text||'/'||child::text||'/'||memory::text||'/';
  delete from public.memory_attachments a where a.memory_id=memory and not exists(select 1 from jsonb_array_elements(files) f where (f->>'id')::uuid=a.id);
  for file in select value from jsonb_array_elements(files) loop
    if exists(select 1 from public.memory_attachments a where a.id=(file->>'id')::uuid and a.memory_id=memory) then continue; end if;
    kind:=(file->>'type')::public.attachment_type;
    bucket_name:=case kind when 'image' then 'memory-images' when 'audio' then 'memory-audio' end;
    original:=file->>'storage_path'; thumb:=nullif(file->>'thumbnail_path','');
    if bucket_name is null or left(original,length(prefix)) is distinct from prefix or
      (thumb is not null and (kind<>'image' or left(thumb,length(prefix)) is distinct from prefix or thumb=original))
      or not exists(select 1 from storage.objects o where o.bucket_id=bucket_name and o.name=original
        and o.metadata->>'size'=file->>'size_bytes'
        and lower(split_part(o.metadata->>'mimetype',';',1))=lower(split_part(file->>'mime_type',';',1)))
      or (thumb is not null and not exists(select 1 from storage.objects o where o.bucket_id=bucket_name and o.name=thumb and o.metadata->>'mimetype' in ('image/webp','image/png'))) then
      raise exception 'Missing or invalid attachment' using errcode='23514';
    end if;
    insert into public.memory_attachments(id,memory_id,type,storage_path,original_filename,mime_type,size_bytes,duration_seconds,thumbnail_path)
    values((file->>'id')::uuid,memory,kind,original,file->>'original_filename',file->>'mime_type',(file->>'size_bytes')::bigint,(file->>'duration_seconds')::numeric,thumb);
  end loop;
  if starred then insert into public.memory_favorites(user_id,memory_id) values(auth.uid(),memory) on conflict do nothing;
  else delete from public.memory_favorites f where f.user_id=auth.uid() and f.memory_id=memory;
  end if;
end;
$$;
create function public.change_memory_state(family uuid,memory uuid,action text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.can_edit(family) then raise exception 'Editing access required' using errcode='42501'; end if;
  if action='trash' then update public.memories set deleted_at=coalesce(deleted_at,now()) where id=memory and family_id=family;
  elsif action='restore' then update public.memories set deleted_at=null where id=memory and family_id=family;
  elsif action='delete' then delete from public.memories where id=memory and family_id=family and deleted_at is not null;
  else raise exception 'Unknown memory action';
  end if;
  if not found then raise exception 'Memory unavailable' using errcode='42501'; end if;
end;
$$;

create function private.memory_json(m public.memories) returns jsonb language sql stable security invoker set search_path='' as $$
  select to_jsonb(m) || jsonb_build_object(
    'favorite',exists(select 1 from public.memory_favorites f where f.memory_id=m.id and f.user_id=(select auth.uid())),
    'attachments',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at,a.id) from public.memory_attachments a where a.memory_id=m.id),'[]'::jsonb))
$$;
create function public.journal_feed(
  family uuid, child uuid default null, category text default 'all', search_text text default '',
  date_from date default null,date_to date default null, min_age integer default null,max_age integer default null,
  has_audio boolean default false,has_photos boolean default false, favorites_only boolean default false,
  in_trash boolean default false, sort_by text default 'newest', skip_rows integer default 0, take_rows integer default 13
) returns setof jsonb language sql stable security invoker set search_path='' as $$
  select private.memory_json(m.entry) from (
    select candidate as entry from public.memories candidate
    join public.children c on c.id=candidate.child_id and c.family_id=candidate.family_id
    where candidate.family_id=family and ((candidate.deleted_at is not null)=in_trash) and (child is null or candidate.child_id=child)
      and (category in ('all','audio','favorites') or candidate.type::text=category)
      and (date_from is null or candidate.memory_date>=date_from) and (date_to is null or candidate.memory_date<=date_to)
      and (min_age is null or candidate.memory_date >= c.birth_date+make_interval(years=>min_age))
      and (max_age is null or candidate.memory_date < c.birth_date+make_interval(years=>max_age+1))
      and (not (favorites_only or category='favorites') or exists(select 1 from public.memory_favorites f where f.memory_id=candidate.id and f.user_id=(select auth.uid())))
      and (not (has_audio or category='audio') or exists(select 1 from public.memory_attachments a where a.memory_id=candidate.id and a.type='audio'))
      and (not has_photos or exists(select 1 from public.memory_attachments a where a.memory_id=candidate.id and a.type='image'))
      and (btrim(search_text)='' or strpos(lower(normalize(concat_ws(chr(31),candidate.content,candidate.correct_word,candidate.description,
        array_to_string(candidate.tags,chr(31)),c.name,c.nickname))),lower(normalize(left(btrim(search_text),500))))>0)
    order by (case when sort_by='oldest' then candidate.memory_date end) asc nulls last,
      (case when sort_by='newest' then candidate.memory_date end) desc nulls last,
      candidate.created_at desc,candidate.id desc
    offset greatest(0,skip_rows) limit least(greatest(1,take_rows),100)
  ) m
$$;
create function public.journal_detail(family uuid,memory uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.memory_json(m) || jsonb_build_object(
    'previous',(select a.id from public.memories a where a.family_id=family and a.deleted_at is null and
      (coalesce(a.memory_date,'-infinity'::date),a.created_at,a.id)>(coalesce(m.memory_date,'-infinity'::date),m.created_at,m.id)
      order by coalesce(a.memory_date,'-infinity'::date),a.created_at,a.id limit 1),
    'next',(select a.id from public.memories a where a.family_id=family and a.deleted_at is null and
      (coalesce(a.memory_date,'-infinity'::date),a.created_at,a.id)<(coalesce(m.memory_date,'-infinity'::date),m.created_at,m.id)
      order by coalesce(a.memory_date,'-infinity'::date) desc,a.created_at desc,a.id desc limit 1))
  from public.memories m where m.family_id=family and m.id=memory and m.deleted_at is null
$$;
create function private.journal_bytes(family uuid,child uuid) returns bigint
language sql stable security definer set search_path='' as $$
  select coalesce(sum((o.metadata->>'size')::bigint),0)::bigint
  from (
    select case a.type when 'audio' then 'memory-audio' else 'memory-images' end as bucket, files.path
    from public.memories m join public.memory_attachments a on a.memory_id=m.id
    cross join lateral (values (a.storage_path),(a.thumbnail_path)) files(path)
    where m.family_id=family and (child is null or m.child_id=child)
      and (m.deleted_at is null or private.can_edit(family)) and files.path is not null
    union all
    select 'avatars',c.avatar_path from public.children c where c.family_id=family and (child is null or c.id=child) and c.avatar_path is not null
  ) owned join storage.objects o on o.bucket_id=owned.bucket and o.name=owned.path
  where private.member_role(family) is not null
$$;
create function public.journal_stats(family uuid, child uuid default null) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('total',count(*),'funny_word',count(*) filter (where m.type='funny_word'),
    'funny_sentence',count(*) filter (where m.type='funny_sentence'),
    'audio',count(*) filter (where exists(select 1 from public.memory_attachments a where a.memory_id=m.id and a.type='audio')),
    'bytes',private.journal_bytes(family,child))
  from public.memories m where m.family_id=family and m.deleted_at is null and (child is null or m.child_id=child)
$$;

revoke execute on all functions in schema private from public,anon,authenticated;
grant execute on function private.member_role(uuid),private.can_edit(uuid),private.can_read_memory(uuid,boolean),private.memory_json(public.memories),
  private.journal_bytes(uuid,uuid),private.can_upload(text,text),private.can_read_object(text,text),private.can_clean_object(text,text,text,timestamptz) to authenticated;
revoke execute on function public.create_family(text),public.invite_family(uuid,text,public.family_role),public.accept_family_invite(text),
  public.list_family_members(uuid),public.change_member(uuid,uuid,public.family_role),public.cleanup_media(uuid),public.acknowledge_cleanup(uuid),
  public.save_memory(uuid,jsonb,jsonb,boolean,timestamptz),public.change_memory_state(uuid,uuid,text),
  public.journal_feed(uuid,uuid,text,text,date,date,integer,integer,boolean,boolean,boolean,boolean,text,integer,integer),
  public.journal_detail(uuid,uuid),public.journal_stats(uuid,uuid) from public,anon,authenticated;
grant execute on function public.create_family(text),public.invite_family(uuid,text,public.family_role),public.accept_family_invite(text),
  public.list_family_members(uuid),public.change_member(uuid,uuid,public.family_role),public.cleanup_media(uuid),public.acknowledge_cleanup(uuid),
  public.save_memory(uuid,jsonb,jsonb,boolean,timestamptz),public.change_memory_state(uuid,uuid,text),
  public.journal_feed(uuid,uuid,text,text,date,date,integer,integer,boolean,boolean,boolean,boolean,text,integer,integer),
  public.journal_detail(uuid,uuid),public.journal_stats(uuid,uuid) to authenticated;
commit;
