-- 在 Supabase 控制台 → SQL Editor 里整段执行一次即可
-- 作用：创建投稿表、开启行级安全（匿名只能提交，不能读取）、创建私有存储桶

-- 1) 投稿表
create table if not exists public.submissions (
  id          uuid primary key default gen_random_uuid(),
  nickname    text        not null,
  kind        text        not null check (kind in ('photo', 'video')),
  event_name  text        not null,
  year        int         not null,
  note        text,
  file_path   text,
  video_url   text,
  duration    int,
  file_size   bigint,
  status      text        not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now()
);

create index if not exists submissions_status_created_idx on public.submissions (status, created_at desc);

alter table public.submissions enable row level security;

drop policy if exists "anon can submit" on public.submissions;
create policy "anon can submit"
  on public.submissions for insert
  to anon
  with check (true);

-- 2) 私有存储桶（投稿文件先存这里，审核通过后再对外使用）
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', false)
on conflict (id) do nothing;

drop policy if exists "anon can upload" on storage.objects;
create policy "anon can upload"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'uploads');
