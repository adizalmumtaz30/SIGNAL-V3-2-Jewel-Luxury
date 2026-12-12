# SIGNAL Redesign — Implementation Status

Tanggal: 30 Oktober 2026  
Branch: `redesign/islamic-school-bento`

## Source baseline
- React 19
- TypeScript 5.7
- Vite 6
- Express 5
- IndexedDB melalui idb
- Google GenAI SDK (opsional)
- Lucide React
- jsPDF + jspdf-autotable
- Vitest

## Scope

- [x] Branch redesign dibuat dari `main` (commit 5055c27).
- [x] Audit dan keputusan produk/UI/UX dikonsolidasikan.
- [x] Design system dan reference traceability didokumentasikan.
- [x] Google AI Studio handoff ditulis.
- [x] Visual layer awal ditambahkan: token, warna, surface, ilustrasi lokal, footer, font, dan navigasi.
- [x] P0 mapping drag/drop dan editor target diberi guard active TEACHING slot pada source `main`.
- [x] Regression test JP mapping vs activity order ditambahkan.
- [ ] Implementasi visual ke seluruh screen selesai dan direview pada browser.
- [ ] Selaraskan perbedaan matriks non-KBM antara rekaman 30 Oktober dan source JSX repo; rekaman memperlihatkan baris non-KBM, source matrix yang diaudit masih memetakan `periods.map(jpNo)`.
- [ ] Presensi Guru direview seluruh tab.
- [ ] PDF anomaly historis direproduksi/ditutup pada output PDF terbaru dari `main`.
- [ ] Responsive + keyboard + contrast regression.
- [ ] Build dan unit tests dijalankan pada branch hasil.

## Truthful validation log

Jangan menandai test/build lulus sampai benar-benar dijalankan di branch ini. Dokumentasi ini menjadi status sumber kebenaran; update setelah setiap validasi.

### Audit Menyeluruh & Perbaikan Terarah (11 Desember 2026)
- **Card Studio (`SmartAutoText.tsx`, `CardStudioCanvas.tsx`, `SchoolCardsScreen.tsx`, `sakala-cards.css`):** Penyelarasan `whiteSpace` (`pre-line`) dan normalisasi satuan `letterSpacing` (`em`) antara probe pengukuran dan span render; dukungan aksesibilitas keyboard (`role="button"`, `tabIndex={0}`, `aria-label`, dan tombol panah ubah ukuran/putar) pada handle kanvas; cleanup `cropDebounceRef`; `Escape` + click-outside + `aria-expanded` pada popover posisi; kelengkapan `aria-controls`/`role="tabpanel"` dan panah navigasi tab Studio; serta cakupan penuh `:focus-visible`, hit-target sentuh, dan `@media (prefers-reduced-motion: reduce)`.
- **Neon PostgreSQL & API (`server/neonDb.ts`, `src/storage/studentsApi.ts`):** Query batch berparameter `UNNEST` (tanpa mengubah skema database) pada `bulkUpsertStudentsInNeon` dan `bulkUpdateStudentPhotosInNeon` dengan tetap menjaga `photo_crop` dan `photo_data_url`, serta helper `requestJson` dengan `AbortController` timeout dan penanganan respons non-JSON aman.
- **Jadwal, Pratinjau, Dokumen & Validasi (`ScheduleScreen.tsx`, `LivePreviewViewport.tsx`, `schedule-redesign.css`, `DocumentStudio.tsx`, `DocumentStudio.css`, `DocumentIntakeForm.tsx`, `DocumentPreviewFinalize.tsx`, `ValidationScreen.tsx`):** Kepatuhan `prefers-reduced-motion: reduce` pada `scrollIntoView`/`scrollTo` dan penghapusan kedipan skeleton 240ms; restorasi fokus saat keluar dari mode maksimalkan kanvas via `Escape`; inisialisasi fokus, focus-trap `Tab`, dan pengembalian fokus pada dialog pengesahan/revisi; serta penghapusan `aria-hidden="true"` / `tabIndex={-1}` pada tombol expand `ValidationScreen`.
- **Verifikasi:** `npx tsc -b` (0 error), `npx vitest run --reporter=basic` (49 file uji lulus, 281/281 tes lulus termasuk `tests/audit_targeted_fixes.test.ts`).

### Responsivitas Tabel Sempit & Pemantauan Query Neon Skala Besar (11 Desember 2026)
- **Responsivitas `< 640px` & Overflow Matriks (`signal-v5-tokens.css`, `schedule-redesign.css`, `CorrespondenceCenter.css`):** Menambahkan kontainer scroll sentuh (`overflow-x: auto`, `-webkit-overflow-scrolling: touch`, `overscroll-behavior-x: contain`) pada `.candidate-table-wrap`, `.data-table-wrap`, `.s5-figma-table-wrap`, `.s5-daily-table-wrap`, `.s5-calm-table-wrap`, `.s5-rombel-table-wrap`, dan `.s01-table-scroll`; menetapkan `table-layout: fixed` pada `.master-class-weekly-table`; menumpuk kartu matriks jadwal secara vertikal pada `<= 640px` dengan reset `min-width: 0; width: 100%` pada `.master-class-weekly-block`; serta merapatkan *padding* dan tipografi sel tabel untuk *viewport* sempit.
- **Pemantauan Query Neon Skala Besar (`server/neonDb.ts`, `server.ts`, `tests/audit_targeted_fixes.test.ts`):** Menambahkan pengukuran durasi & jumlah batch `UNNEST` (`bulkUpsertStudentsWithMetricsInNeon`, `bulkUpdateStudentPhotosWithMetricsInNeon`), peringatan log server non-PII untuk kueri lambat (`>= 800ms`), header HTTP `Server-Timing` pada `/api/students/bulk` dan `/api/students/photos/bulk`, serta uji skala `600` siswa (`6` batch) dan `150` foto (`3` batch).

