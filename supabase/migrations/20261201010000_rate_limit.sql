-- M7: rate limit per IP. Disimpan sebagai hash, bukan IP asli.
alter table public.submissions add column ip_hash text;
create index submissions_ip_idx on public.submissions (ip_hash, created_at);
