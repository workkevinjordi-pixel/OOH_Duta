# Grand Rivera DOOH (uji coba)

Campaign "Liat dirimu di depan rumah impian". Brief lengkap: `grand-rivera-dooh-dev-plan.md`.

## Jalankan lokal

```bash
npm install
cp .env.example .env.local   # panduan lengkap: docs/setup-env.md
npm run dev                  # http://localhost:3000
```

## Supabase

Migration ada di `supabase/migrations`. Dengan Supabase CLI:

```bash
supabase link --project-ref <ref>
supabase db push --remote
```

Atau tempel isi file migration ke SQL Editor di dashboard Supabase.

## Script

- `npm run lint`, `npm run typecheck`, `npm run format`, `npm run build`
