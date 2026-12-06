-- Cloudflare D1 建表语句（投稿记录）
create table if not exists submissions (
  id          integer primary key autoincrement,
  nickname    text    not null,
  kind        text    not null check (kind in ('photo', 'video')),
  event_name  text    not null,
  year        integer not null,
  note        text,
  file_path   text,
  video_url   text,
  duration    integer,
  file_size   integer,
  status      text    not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  text    not null default (datetime('now'))
);

create index if not exists submissions_status_created_idx on submissions (status, created_at desc);
