# SCM Stage 1 Frontend

Frontend aktif untuk desktop/tablet dan PWA lapangan. Implementasi menggunakan React, Vite, React Router, TanStack Query, Zustand, dan IndexedDB.

## Menjalankan Lokal

1. Pastikan backend berjalan pada `http://localhost:3000`.
2. Instal dependensi dengan `npm install`.
3. Jalankan frontend dengan `npm run dev`.
4. Buka `http://localhost:5173`.

Vite meneruskan `/api` ke backend lokal. Untuk origin API terpisah, isi `VITE_API_ORIGIN`. Device ID browser demo menggunakan `browser`; deployment perangkat nyata harus memakai ID perangkat yang didaftarkan backend.

Mode Lapangan dinonaktifkan secara default. Untuk mengaktifkannya kembali pada environment yang sudah disetujui, set `VITE_FIELD_MODE_ENABLED=true` saat build. Ketika nonaktif, tautan dan rute `/field/*` ditutup, sinkronisasi lapangan tidak dijalankan, dan registrasi service worker lama dilepas dari browser.

## Akun Demo

Saat mode demo backend aktif, gunakan salah satu username berikut: `sri.ks`, `rina.pg`, `dewi.pk`, `budi.gd`, `agus.tm`, `lia.al`, atau `pemilik.py`.

- Password: `Demo-Scm-2026!`
- PIN: `260715`

## Verifikasi

```powershell
npm test
npm run build
```

## Cakupan

- Shell responsif, sidebar terkelompok, protected routes, login password/PIN, quick user switching, dan UI berbasis RBAC.
- Layar tahap 1 untuk master data, perencanaan, pengadaan, gudang, produksi, distribusi, keuangan, monitoring, pengguna, setting, dan audit.
- Paginasi server, filter, status loading/empty/error, idempotency key, version conflict, dan standard API errors.
- PWA lapangan dengan IndexedDB outbox, cache master, foto terpisah, retry/backoff, dependency ordering, dan status sinkronisasi eksplisit.

Perilaku kamera, kuota IndexedDB, service worker, dan background sync tetap harus divalidasi pada perangkat Android target. `../skeleton/web/` hanya referensi dan bukan source aktif.
