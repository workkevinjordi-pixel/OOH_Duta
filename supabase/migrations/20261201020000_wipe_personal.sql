-- M7: submission yang tidak mencentang minat dihapus nama dan nomor WA-nya setelah retensi.
-- Kolom harus boleh kosong supaya data bisa dihapus tanpa menghapus barisnya (agregat tetap ada).
alter table public.submissions alter column name drop not null;
alter table public.submissions alter column phone_wa drop not null;
