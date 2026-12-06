-- 云端后台表结构（第二阶段用）。
-- 现在站点用的是「本地后台 + content.json」，不需要执行本文件；
-- 等 Supabase 恢复、想做在线后台时，在 SQL Editor 里整段执行一次。

-- 1) 站点文案：整份 content.json 存成一个 key，后台保存即写这里
create table if not exists public.site_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.site_config enable row level security;

drop policy if exists "public can read site config" on public.site_config;
create policy "public can read site config"
  on public.site_config for select
  to anon, authenticated
  using (true);

-- 写入只允许登录后的管理员（service_role 不受 RLS 限制）
drop policy if exists "admin can write site config" on public.site_config;
create policy "admin can write site config"
  on public.site_config for all
  to authenticated
  using (true)
  with check (true);

-- 初始化一行：key = 'content'
insert into public.site_config (key, value)
values ('content', '{}'::jsonb)
on conflict (key) do nothing;

-- 2) 照片索引：文件本身放 Storage 的 photos 桶，这里只存顺序和说明
create table if not exists public.photos (
  id          uuid primary key default gen_random_uuid(),
  path        text not null,                 -- Storage 里的路径，如 1712345678-fox.jpg
  caption     text,
  sort_order  int not null default 0,
  visible     boolean not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists photos_order_idx on public.photos (visible, sort_order);

alter table public.photos enable row level security;

drop policy if exists "public can read photos" on public.photos;
create policy "public can read photos"
  on public.photos for select
  to anon, authenticated
  using (visible = true);

drop policy if exists "admin can manage photos" on public.photos;
create policy "admin can manage photos"
  on public.photos for all
  to authenticated
  using (true)
  with check (true);

-- 3) 公开照片桶：读公开，写入需要登录
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists "public can view photo objects" on storage.objects;
create policy "public can view photo objects"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'photos');

drop policy if exists "admin can manage photo objects" on storage.objects;
create policy "admin can manage photo objects"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'photos')
  with check (bucket_id = 'photos');

-- 4) 投稿审核：允许登录后的管理员查看和修改投稿状态
drop policy if exists "admin can read submissions" on public.submissions;
create policy "admin can read submissions"
  on public.submissions for select
  to authenticated
  using (true);

drop policy if exists "admin can review submissions" on public.submissions;
create policy "admin can review submissions"
  on public.submissions for update
  to authenticated
  using (true)
  with check (true);
