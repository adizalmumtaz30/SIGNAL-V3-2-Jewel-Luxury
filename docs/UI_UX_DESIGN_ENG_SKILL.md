# MASTER SKILL: UI/UX, ANTI-SLOP & DESIGN ENGINEERING
(Synthesized from: ui-ux-pro-max, impeccable, interface-design, unslop, anti-slop, design-intelligence, emil-design-eng, motion-design-skill)

## 1. Anti-Slop & Editorial Craft (unslop · anti-slop · impeccable)
- **No Generic AI Clichés:** Hindari gradasi neon mencolok, kartu ber-shadow tebal berlebihan, atau dekorasi yang tidak memiliki fungsi informasi.
- **Restrained Ornamentation:** Pertahankan identitas *Jewel Luxury* yang tenang—gunakan border tipis ber-kontras halus, hierarki tipografi yang tegas, dan ruang kosong (*whitespace*) yang lega agar mata operator tidak cepat lelah.
- **Editorial Micro-Copy:** Gunakan label tombol, status, dan pesan validasi yang singkat, lugas, dan formal sesuai konteks administrasi sekolah.

## 2. Interface Architecture & Cognitive Calm (ui-ux-pro-max · interface-design · design-intelligence)
- **Single-Screen Ergonomics:** Prioritaskan informasi inti di area pandang utama; kelompokkan kontrol sekunder ke dalam *drawer* atau *command palette* tanpa menumpuk tombol di satu baris.
- **Surface & Border Hierarchy:** Bedakan lapisan latar belakang, kartu kerja, dan panel modal menggunakan perbedaan elevasi permukaan dan garis tepi halus, bukan *drop-shadow* berat.
- **Consistent Density:** Jaga keseragaman tinggi baris tabel, ukuran lencana status (`inline-flex`), serta penggunaan `gap` pada kontainer induk untuk mencegah *layout shift* dan *margin collapse*.

## 3. Tactile Motion & Design Engineering (emil-design-eng · motion-design-skill)
- **Purposeful & Fast Timing:** Semua transisi UI interaktif (hover, active, dropdown, tab indicator) wajib berada di rentang `150ms–240ms`.
- **Natural Easing Curves:**
  - Elemen masuk/muncul (*modal, drawer, toast*): `cubic-bezier(0.22, 1, 0.36, 1)` (*ease-out* responsif).
  - Elemen keluar/tutup: `cubic-bezier(0.4, 0, 1, 1)` (lebih cepat dari saat masuk).
- **Tactile Feedback:** Berikan respons mikro halus pada elemen yang dapat diklik (misalnya `transform: scale(0.98)` saat ditekan dan konfirmasi status `✓` sementara setelah aksi salin/ekspor).
- **Zero Layout Shift & Accessibility:** Gunakan `visibility: hidden` (bukan `display: none`) untuk kontrol *hover* di dalam baris tabel agar kolom tidak bergeser, dan wajib hormati `@media (prefers-reduced-motion: reduce)`.
