# Watercooler

*(sebelumnya "Kantor yang Lupa")*

Kantor 2D bergaya RPG di browser: karakter berjalan bebas di peta petak, masuk ruangan,
mengobrol, dan menulis ke papan tulis. **Obrolan hanya terlihat oleh yang hadir saat itu** —
masuk ke ruangan yang sedang ramai, layarmu kosong; yang penting ditulis tim ke papan.

Status: **M0–M2 selesai** (lokal, tanpa server). M3 (multiplayer) belum dimulai.

| Milestone | Isi | Status |
|---|---|---|
| M0 | Mesin klien: Tiled loader, tabrakan, y-sort, kamera, A*, ketuk-untuk-jalan, dpad, skala integer | ✅ |
| M1 | Tileset & sprite karakter (LimeZu Modern Interiors, 16×16), peta kantor | ✅ |
| M2 | Chat per ruangan + **mekanik lupa** (aturan saksi), papan tulis, catatan meja, bot rekan kerja | ✅ |
| M3 | Server WS + Postgres + multiplayer | — |
| M4 | Rasa hidup: bot duduk & terlihat mengetik sebelum bicara, ponsel/kopi, suara ketikan ambient prosedural (WebAudio), glow meja | ✅ |

## Cara jalan

```bash
npm install
npm run dev          # buka http://localhost:5173
```

Tanpa aset pun game jalan (fallback petak warna polos). Untuk visual penuh, pasang aset (di bawah).

Kontrol: WASD/panah atau **ketuk lantai/ruangan** (karakter jalan sendiri, A*). Di layar
sentuh ada dpad. Panel kanan = chat ruangan; tombol *Papan* & *Catatan* di header panel;
arahkan kursor ke pesan untuk **"→ papan"** (tulis ke papan tulis ruangan).

## Aset (tidak disertakan di repo)

Grafis memakai [Modern Interiors oleh LimeZu](https://limezu.itch.io/moderninteriors) —
**tidak ikut di repo** karena lisensinya melarang redistribusi (versi gratis juga
non-komersial). Cara pasang:

1. Unduh pack gratis dari itch.io, ekstrak ke `assets/Modern_Interiors_Free_v2.2/`
   (sehingga ada `assets/Modern_Interiors_Free_v2.2/Modern tiles_Free/`).
2. `npm run setup:assets` — menyalin file yang dipakai runtime ke `public/assets/`.

Folder `assets/` dan `public/assets/` sengaja di-.gitignore. Detail kebutuhan aset:
[docs/KEBUTUHAN-ASET.md](docs/KEBUTUHAN-ASET.md).

## Pengujian

```bash
npm i -D puppeteer-core     # sekali saja (tidak ikut devDependencies default)
npm run dev                 # biarkan hidup di terminal lain
node tests/m2-eval.mjs      # 23 cek e2e headless (butuh Chrome terpasang)
```

Suite mencakup **uji inti produk**: masuk ruangan saat bot mengobrol → panel chat kosong
(pesan lama tidak pernah sampai ke klien-mu), pesan berikutnya muncul live, keluar ruangan →
berhenti menerima. Plus regresi mesin: tabrakan, y-sort, anti-getar kamera, dpad, skala integer.

## Struktur

```
src/
├─ core/    loop (fixed timestep), input (keyboard/tap/dpad), assets (loader gambar)
├─ render/  tilemap (Tiled JSON → drawImage), camera, ysort, sprites (atlas karakter)
├─ world/   collision (grid + slide), pathfind (A*), actor, zones
├─ sim/     office (aturan saksi — jantung produk), bots (rekan kerja simulasi)
├─ ui/      chat, board, note, dpad (DOM murni, tanpa framework)
└─ main.ts  integrasi
scripts/    genmap.mjs (generator peta Tiled), tilecatalog.mjs (indeks tile pack), setup-assets.mjs
docs/       kontrak antar-modul per milestone (M0/M1/M2) + kebutuhan aset
tests/      m2-eval.mjs (e2e headless)
```

Keputusan teknis mengikuti rencana teknis produk: TypeScript + Canvas 2D murni (tanpa
Phaser/React), Vite, peta dari Tiled JSON, klien-otoritatif untuk gerakan, dan
**visibilitas pesan ditegakkan di lapisan data — UI tidak pernah menerima pesan yang
tidak boleh tampil**.

## Lisensi

Kode: [MIT](LICENSE). Aset grafis LimeZu **tidak** tercakup MIT dan tidak didistribusikan
di repo ini — lihat catatan di file LICENSE.
