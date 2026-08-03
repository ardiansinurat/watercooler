# Kebutuhan Aset — untuk M1 (menggantikan petak warna polos M0)

> **STATUS (2 Agu 2026): pack PERCOBAAN sudah dipilih Ardian** — LimeZu **Modern Interiors Free v2.2**
> di `assets/Modern_Interiors_Free_v2.2/` (di-.gitignore, lisensi melarang redistribusi).
> - Grid: tersedia 16×16 ✔ (cocok `TILE=16`, tidak perlu ubah apa pun), juga 32/48.
> - Isi free: `Interiors_free_16x16.png` + `Room_Builder_free_16x16.png` (tileset ruangan),
>   4 karakter (Adam/Alex/Amelia/Bob) dengan idle + run + **sit + phone** (modal bagus untuk M4).
> - **Lisensi free = NON-KOMERSIAL SAJA** — sah untuk percobaan/uji internal, **blocker untuk rilis**.
>   Versi lengkap $1.20 (lisensi komersial + ~100× materi + lebih banyak varian avatar) — beli
>   sebelum M5/uji tim luar. Keputusan di Ardian.

> Konteks: M0 dibangun dengan petak warna polos. Semua yang di bawah ini adalah pengganti
> visualnya — mesin tidak berubah (lihat docs/M0-CONTRACT.md). Rujukan alur: rencana teknis §7.
> **Sebelum beli/pakai pack: verifikasi lisensinya boleh untuk produk komersial web (risiko §11).**
> **Ukuran petak mengikuti asset pack.** M0 memakai 16×16; kalau pack-nya 32px, ubah TILE di
> src/types.ts dan generate ulang peta — jangan paksa pack menyesuaikan.

## 1. Tileset lingkungan (Tiled-compatible, PNG, grid seragam)

| Kebutuhan | Dipakai di layer | Catatan dari peta M0 |
|---|---|---|
| Lantai kantor 2–3 varian (karpet, keramik pantry) | `floor` | M0 pakai checkerboard tipis; minimal 2 varian supaya gerakan kamera terlihat |
| Dinding: horizontal, vertikal, 4 sudut luar, 4 sudut dalam, ujung | `walls` | Peta M0 punya perimeter + 3 ruangan berdinding |
| Pintu/ambang pintu lebar 2 petak (terbuka; tanpa animasi dulu) | `furniture_above` | M0 pakai "kanopi" gid 4 di atas 3 pintu — aktor lewat di bawahnya |
| Jendela (opsional, pemanis dinding) | `walls` | |

## 2. Furnitur (potongan bawah/atas terpisah untuk y-sort)

Furnitur tinggi harus dipecah dua: bagian bawah (`furniture_below`, ikut y-sort + collision)
dan bagian atas (`furniture_above`, selalu di atas aktor).

| Item | Ukuran di peta M0 | Prioritas |
|---|---|---|
| Meja kerja + kursi | 2×1 petak (4 unit: rapat & fokus) | Wajib |
| Meja panjang pantry | 4×1 petak | Wajib |
| Meja bebas lobi | 3×1 petak | Wajib (ini alat uji y-sort) |
| Papan tulis / whiteboard | menempel dinding, zona `board` | Wajib (fitur inti produk) |
| Mesin kopi | 1×1, zona `coffee` | Wajib (gestur pantry) |
| Lemari/rak tinggi (bawah+atas) | 1×2 vertikal | Bagus ada (demo furniture_above) |
| Tanaman, sofa lobi, dispenser | bebas | Pemanis |
| Lampu meja (untuk M4 "rasa hidup") | per meja | Nanti, sekalian beli |

## 3. Karakter (atlas.png + atlas.json, per rencana §7)

- **Sprite karakter 4 arah**: idle + jalan (min. 4 frame/arah). Kaki = anchor (y-sort pakai kaki).
- **Beberapa varian avatar** — skema DB sudah punya `avatar_variant smallint` (target 5–20 orang/tim; minimal 8 varian supaya tidak kembar semua).
- Ukuran sprite boleh lebih tinggi dari 1 petak (mis. 16×24 atau 16×32) — mesin M0 sudah y-sort berdasar kaki, kotak tabrak hanya 10×6 di kaki.
- **Untuk M4 (bongo/rasa hidup)**: frame animasi mengetik/duduk. Tidak dipakai M1, tapi pilih pack yang menyediakannya supaya gaya konsisten.

## 4. Format & alur (mengikat, dari rencana §7)

- Sumber: asset pack `.png` + `.aseprite` → Tiled (`office.tmj`) dan atlas (`atlas.png` + `atlas.json`).
- Tileset untuk Tiled: satu PNG grid seragam (bukan potongan lepas), supaya `scripts/genmap.mjs` / Tiled tinggal ganti gid → tile gambar.
- Lapisan Tiled yang HARUS didukung pack: floor, walls, furniture_below, furniture_above, collision, zones (§7 tabel lapisan wajib).
- Palet/gaya: rujuk `arah-seni.md` (dokumen terpisah milik Ardian).

## 5. Non-gambar (belakangan, M4)

- Suara ketikan ambient (loop pendek, volume rendah) — M4.
- Font pixel untuk UI (opsional; DOM panel boleh font sistem).

## Checklist saat pack sudah dipilih

1. Cek lisensi: komersial ✔ web ✔ modifikasi ✔ (blocker rilis kalau tidak).
2. Cek ukuran grid pack → sesuaikan `TILE` di src/types.ts bila bukan 16.
3. Ganti `GID_COLORS`/draw rect di src/render/tilemap.ts dengan draw dari tileset PNG.
4. Ganti playerItem rect di src/main.ts dengan sprite atlas + state machine animasi (src/render/sprites.ts — modul baru M1).
5. Susun ulang peta asli di Tiled memakai tileset pack (office.tmj tetap satu sumber kebenaran).
