-- Account-based encrypted Gemini API key storage.
-- The raw key is never stored in Supabase. Cloudflare Worker encrypts it
-- with GEMINI_KEY_ENCRYPTION_SECRET before storing the ciphertext.

create table if not exists public.user_gemini_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_gemini_keys enable row level security;

drop policy if exists "user_gemini_keys_select_own" on public.user_gemini_keys;
drop policy if exists "user_gemini_keys_insert_own" on public.user_gemini_keys;
drop policy if exists "user_gemini_keys_update_own" on public.user_gemini_keys;
drop policy if exists "user_gemini_keys_delete_own" on public.user_gemini_keys;

create policy "user_gemini_keys_select_own"
on public.user_gemini_keys
for select
to authenticated
using (auth.uid() = user_id);

create policy "user_gemini_keys_insert_own"
on public.user_gemini_keys
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "user_gemini_keys_update_own"
on public.user_gemini_keys
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "user_gemini_keys_delete_own"
on public.user_gemini_keys
for delete
to authenticated
using (auth.uid() = user_id);

grant select, insert, update, delete
on public.user_gemini_keys
to authenticated;

drop trigger if exists set_updated_at on public.user_gemini_keys;
create trigger set_updated_at
before update on public.user_gemini_keys
for each row execute function public.set_updated_at();
