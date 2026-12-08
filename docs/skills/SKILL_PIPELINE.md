# SKILL EXECUTION PIPELINE — SIGNAL V3.2 Jewel Luxury

Dokumen ini menetapkan urutan eksekusi **6 fase terpadu (Fase 0 sampai Fase 5)** untuk seluruh skill lama maupun skill baru yang terpasang di `docs/skills/`, tanpa mengubah aturan inti masing-masing file `SKILL.md`. Setiap fase membaca langsung file `SKILL.md` aslinya sesuai konteks tugas yang dijalankan.

---

## Fase 0 — Plan Audit & Token Efficiency
1. `docs/skills/google-skills/elephant-goldfish/SKILL.md` — Model Elephant–Goldfish (`egm-in-chat`) beserta sub-alur desain dan review konteks segar (`docs/skills/google-skills/elephant-goldfish/egm-{bootstrap,brainstorm,draft,drift-report,lite,resolve,review-loop,review}/SKILL.md`).
2. `docs/skills/ponytail/SKILL.md` — Disiplin efisiensi token, penghindaran over-engineering, dan sentuhan perubahan minimal.
3. `superpowers` — Alur kerja brainstorming, rencana implementasi, dan verifikasi sebelum penyelesaian (bila modul `superpowers` aktif di lingkungan agen).

---

## Fase 1 — Institutional Rules, Anti-Clash Proof & Neon Sync
1. `docs/skills/signal-institutional-standards/SKILL.md` — Kunci konstitusi domain SIGNAL V3.2 (beban kelas **40 JP/minggu** jenjang VII–IX, batas JTM guru, invarian anti-bentrok, Kop Surat resmi, penomoran agenda bulan Romawi `I–XII`, serta cetak **A4** & **F4 Landscape**).
2. `docs/skills/signal-anti-clash-scheduler/SKILL.md` — Konstitusi mesin jadwal otomatis deterministik (MRV, backtracking, swap repair, eksklusivitas ruang khusus, keutuhan blok istirahat) dan validasi tukar manual $O(1)$.
3. `docs/skills/ecc-architect/SKILL.md` — Batas arsitektur modul domain, penyimpanan, dan pemisahan UI.
4. `docs/skills/ecc-tdd/SKILL.md` — Alur pengujian red-green-refactor dan proteksi regresi.
5. `docs/skills/trailofbits-testing/SKILL.md` — Uji berbasis properti (property-based testing) untuk membuktikan invarian anti-bentrok penjadwalan.
6. `docs/skills/trailofbits-review/SKILL.md` — Audit perubahan diferensial agar modifikasi UI tidak menggeser logika domain atau skema penyimpanan.
6. `docs/skills/neon-official/` — Optimasi Neon PostgreSQL, Data API, auth, realtime, dan object storage bucket `signal-documents`:
   - `docs/skills/neon-official/neon/SKILL.md`
   - `docs/skills/neon-official/neon-postgres/SKILL.md`
   - `docs/skills/neon-official/neon-object-storage/SKILL.md`
   - `docs/skills/neon-official/neon-auth/SKILL.md`
   - `docs/skills/neon-official/neon-functions/SKILL.md`
   - `docs/skills/neon-official/neon-realtime/SKILL.md`
   - `docs/skills/neon-official/neon-ai-gateway/SKILL.md`
   - `docs/skills/neon-official/postgres-best-practices/SKILL.md`
7. `docs/skills/ecc-postgres/SKILL.md` — Pola skema, indeks, dan kueri PostgreSQL berkinerja tinggi.
8. Referensi ekosistem Google terkait (jika dibutuhkan integrasi layanan Google): `docs/skills/google-skills/finding-google-skills/SKILL.md`.

---

## Fase 2 — Jewel Luxury Architecture, Matrix Performance & Mobile Ergonomics
1. `docs/skills/anthropic-frontend-design/SKILL.md` — Arah estetika produksi berkarakter tinggi (Jewel Luxury emerald, cream ivory, warm gold).
2. `docs/skills/anthropic-theme-factory/SKILL.md` — Konsistensi palet tema, token warna, dan tipografi lintas modul.
3. `docs/skills/taste-skill/SKILL.md` — Disiplin cita rasa tata letak, hierarki visual, dan keseimbangan kepadatan data.
4. `docs/skills/design-intelligence/SKILL.md` — Pemetaan sistem desain dan kejelasan peran komponen.
5. `docs/skills/ui-ux-pro-max/SKILL.md` — Struktur navigasi, keterbacaan informasi padat, dan ergonomi alur kerja operator madrasah.
6. `docs/skills/ecc-frontend-patterns/SKILL.md` — Pola komponen React terukur dan manajemen state yang bersih.
7. `docs/skills/tanstack/` — Performa interaksi zoom matriks jadwal besar, tabel padat, dan sinkronisasi state:
   - `docs/skills/tanstack/tanstack-virtual/SKILL.md`
   - `docs/skills/tanstack/tanstack-table/SKILL.md`
   - `docs/skills/tanstack/tanstack-query/SKILL.md`
   - `docs/skills/tanstack/tanstack-store/SKILL.md`
   - `docs/skills/tanstack/tanstack-pacer/SKILL.md`
   - `docs/skills/tanstack/tanstack-form/SKILL.md`
   - `docs/skills/tanstack/tanstack-router/SKILL.md`
   - `docs/skills/tanstack/tanstack-db/SKILL.md`
   - `docs/skills/tanstack/tanstack-ranger/SKILL.md`
   - `docs/skills/tanstack/tanstack-start/SKILL.md`
   - `docs/skills/tanstack/tanstack-devtools/SKILL.md`
   - `docs/skills/tanstack/tanstack-config/SKILL.md`
   - `docs/skills/tanstack/tanstack-cli/SKILL.md`
   - `docs/skills/tanstack/tanstack-ai/SKILL.md`
8. `docs/skills/appllama-app-design/SKILL.md` — Ergonomi aplikasi modern dan pengalaman sentuh bersih.
9. `docs/skills/community-mobile-pwa/` — Kepatuhan navigasi mobile-native dan kapabilitas PWA luring:
   - `docs/skills/community-mobile-pwa/progressive-web-app/SKILL.md`
   - `docs/skills/community-mobile-pwa/mobile-design/SKILL.md`
   - `docs/skills/community-mobile-pwa/mobile-developer/SKILL.md`
   - `docs/skills/community-mobile-pwa/mobile-friendly-test/SKILL.md`

---

## Fase 3 — Component Precision, Bespoke Icons & Document/Excel Export
1. `docs/skills/interface-design/SKILL.md` — Presisi hairline border, proporsi kontrol, dan status interaktif.
2. `docs/skills/generate-icons/SKILL.md` — Sistem ikon duotone kustom (beserta `scripts/`, `references/`, dan `assets/`).
3. `docs/skills/anthropic-docx/SKILL.md` — Standar penyusunan dan ekspor surat resmi `.docx` berkop madrasah.
4. `docs/skills/anthropic-pdf/SKILL.md` — Standar generasi, margin cetak, dan presisi PDF A4/F4.
5. `docs/skills/anthropic-xlsx/SKILL.md` — Standar ekspor rekap jadwal, beban JTM guru, dan spreadsheet Excel `.xlsx`.
6. `docs/skills/unslop/SKILL.md` — Eliminasi pola visual generik dan duplikasi antarmuka.
7. `docs/skills/anti-slop/SKILL.md` — Audit kebersihan copywriting, kebebasan metadata artifisial, dan ketajaman UI.
8. Pemeliharaan skill internal: `docs/skills/anthropic-skill-creator/SKILL.md`.

---

## Fase 4 — Tactile Motion & Accessibility
1. `docs/skills/emil-design-eng/SKILL.md` — Kurva transisi taktil (`150ms–200ms`), umpan balik tekan (`scale(0.98)`), dan konsistensi mikro-interaksi.
2. `docs/skills/motion-design-skill/SKILL.md` — Ritme animasi, fokus transisi, dan dukungan `prefers-reduced-motion`.
3. `vercel-web-design` — Standar antarmuka web modern, kejelasan fokus keyboard, dan ketahanan layout (referensi eksternal jika tidak dibundel lokal).
4. `docs/skills/ecc-frontend-a11y/SKILL.md` — Audit WCAG AA, semantik ARIA (`aria-pressed`, `role`), navigasi keyboard, dan kontras.

---

## Fase 5 — Editorial Polish & Automated Print/Viewport Verification
1. `docs/skills/impeccable/SKILL.md` — Pemolesan akhir tipografi editorial Bahasa Indonesia, kerapatan ruang putih, dan nol artefak teknis.
2. `docs/skills/playwright-verify/SKILL.md` — Verifikasi otomatis rendering browser, rasio viewport, dan pratinjau cetak (`API_REFERENCE.md`, `run.js`, `lib/helpers.js`).
3. `docs/skills/agent-browser/SKILL.md` — Pengujian interaksi browser ujung-ke-ujung (`docs/skills/agent-browser/references/*.md`).
