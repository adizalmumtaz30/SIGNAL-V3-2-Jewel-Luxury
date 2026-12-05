---
name: signal-institutional-standards
description: Domain constitution and institutional formatting standards for SIGNAL V3.2 Jewel Luxury (MTs Daruttafsir Al-Husaini). Always invoke this skill before modifying scheduling constraints, teacher workload allocation, correspondence templates, numbering rules, official letterhead (Kop Surat), or PDF/print dimensions (A4/F4) so domain invariants and Tata Naskah Dinas compliance remain strictly intact.
---

# SIGNAL Institutional Standards

Governing engineering and administrative specification derived directly from `src/domain/`, `src/components/persuratan/`, `src/components/OfficialKopSuratPreview.css`, and `src/utils/pdfExport.ts`.

Treat every numerical limit, numbering pattern, letterhead rule, and print dimension below as a hard invariant.

---

## 1. Standar Distribusi Beban Mengajar & Jadwal KBM

Source of truth: `src/domain/types.ts`, `src/domain/time.ts`, `src/domain/seed.ts`, `src/domain/validator.ts`, `src/domain/generator.ts`.

### 1.1 Kapasitas Kelas Baku (40 JP/Minggu per Rombel Jenjang 7–9)
- Jenjang **VII, VIII, IX** (kelas 7–9) berjalan pada struktur baku **5 hari KBM aktif** (`Senin`–`Jumat`, opsional `Sabtu` dalam `DAYS`) dengan **`8 JP` per hari** (`teachingPeriodsPerDay = 8`, `periodMinutes = 40` menit/JP).
- Total beban kurikuler standar per kelas adalah **40 JP/minggu** (`5 hari × 8 JP = 40 slot`), sesuai komposisi distribusi mapel pada `createDemoState()` (`5+5+5+4+4+3+3+2+4+5 = 40 JP`).
- Total kebutuhan JP per kelas (`sum(requirement.requiredJP)` untuk `classId`) **tidak boleh melebihi** kapasitas slot KBM aktif mingguan (`DATA-CLASS-DEMAND-CAPACITY`).
- Agenda pagi non-KBM `07:00–07:40` dikunci di luar slot KBM:
  - `Senin`: Upacara Bendera (`UPACARA`)
  - `Selasa`, `Rabu`, `Kamis`, `Sabtu`: Tadarus & Sholat Dhuha (`RELIGI`)
  - `Jumat`: Jumat Bersih & Religi (`RELIGI`)
- Jeda istirahat baku `breakAfterJP: [3, 6]`:
  - Setelah JP 3: Istirahat Pagi (`20 menit`)
  - Setelah JP 6: Sholat Dhuhur & Istirahat (`40 menit`)
- Batas harian `maxDailyJP` default `10` (slot aktif KBM tidak boleh melebihi `maxDailyJP`, `HC-DAILY-LIMIT`).

### 1.2 Batas Maksimal Alokasi JTM Guru
- Setiap guru memiliki batas mingguan `teacherMaxWeekly = teacher.maxWeeklyJP > 0 ? teacher.maxWeeklyJP : (state.settings.maxWeeklyJP ?? 24)` (baku **24 JP/minggu**).
- Validasi master (`DATA-TEACHER-LOAD-OVER`) dan validasi jadwal (`HC-TEACHER-WEEKLY-LIMIT`) mewajibkan akumulasi seluruh mapel yang diampu seorang guru di semua kelas **≤ `teacherMaxWeekly`**.
- Guru dengan `availableDays` terbatas wajib memiliki total slot tersedia pada hari aktifnya **≥ total beban `requiredJP`** (`DATA-TEACHER-DAY-CAPACITY`, `HC-TEACHER-UNAVAILABLE-DAY`).

### 1.3 Invarian Anti-Bentrok & Blok Mapel (`validator.ts`)
Setiap penempatan `ScheduleEntry` harus selalu mempertahankan seluruh aturan keras berikut:
1. **`HC-CLASS-COLLISION`:** Maksimal 1 mapel per kombinasi `(classId, day, jpNo)`.
2. **`HC-TEACHER-COLLISION`:** Maksimal 1 kelas per kombinasi `(teacherId, day, jpNo)`.
3. **`HC-TEACHER-QUALIFICATION`:** `teacher.subjectIds` wajib memuat `entry.subjectId`.
4. **`HC-SUBJECT-BLOCK-OVERFLOW`:** Rangkaian berturut-turut satu mapel per kelas/hari maksimal **3 JP** (tidak boleh ≥ 4 JP).
5. **`HC-THREE-JP-BLOCK-LIMIT`:** Maksimal **1 blok 3 JP** per kelas per hari.
6. **`HC-MULTISUBJECT-POST-BREAK`:** Bagi guru yang mengampu >1 mapel berbeda, jumlah JP berturut-turut sesudah istirahat dibatasi oleh panjang blok sebelum istirahat (`1 -> maks 3`, `2 -> maks 2`, `3 -> maks 1`).
7. **`HC-REQUIREMENT-COVERAGE` & `HC-UNALLOCATED-ENTRY`:** Jumlah penempatan `(classId, subjectId, teacherId)` pada jadwal final wajib tepat sama dengan `requirement.requiredJP`.

---

## 2. Standar Tata Naskah Dinas & Kop Surat Resmi

Source of truth: `src/domain/kopIdentity.ts`, `src/components/OfficialKopSuratPreview.tsx`, `src/components/OfficialKopSuratPreview.css`, `src/domain/persuratan/templates/registry.ts`.

### 2.1 Kop Surat Resmi (`OfficialKopSuratPreview`)
- Single source of truth identitas default madrasah berada pada `DEFAULT_MADRASAH_IDENTITY` dan `resolveEffectiveKopData(settings, overrides)`:
  - Emblema pentagonal resmi: `OFFICIAL_KOP_ASSET_PATH` (`/assets/aistudio/336186599-KOP_MTS_TERBARU_82f9023d.png`, rasio aspek `3264 / 798`, area potong emblem `x: 56, y: 28, width: 618, height: 602`).
  - Tipografi formal: `'Times New Roman', Georgia, Cambria, serif` dengan tinta hitam cetak `#000000` / `#0b0b0b` di atas kertas putih `#ffffff`.
  - Susunan baris kop terstruktur (`.oks-root`):
    1. Nama madrasah 2 baris serif proporsional (`splitSchoolTitleForKop`), contoh: `MADRASAH TSANAWIYAH (MTs)` / `DARUTTAFSIR AL-HUSAINI`.
    2. Naungan yayasan (`foundationLine`), akte notaris (`notaryLine`), dan SK legalitas (`decreeLine`).
    3. Baris registrasi resmi: `NSM : <nsm> NPSN <npsn>` (`formatKopRegistryLine`).
    4. Status akreditasi (`accreditationLine`).
    5. Pita alamat berbingkai garis atas & bawah `1.5px solid #000000` (`.oks-address-band`).
  - Mendukung mode `'structured'` dan `'image'` (`kopMode`). **Jangan mengubah** struktur grid `.oks-header-row`, proporsi `.oks-root`, atau warna tinta kop saat memperbarui UI editor.
- Referensi regulasi tata naskah: selaras **PMA Nomor 12 Tahun 2026** serta pembagian kewenangan penandatangan (`Kepala Madrasah`, `a.n.`, `Plt.`).
- Pratinjau surat, template, dan hasil cetak wajib bebas dari token mentah `{{...}}` maupun badge placeholder teknis (`<code`, garis putus-putus).

---

## 3. Standar Penomoran Agenda & Bulan Romawi (`I–XII`)

Source of truth: `src/domain/persuratan/finalization/numberingEngine.ts`.

- **Pola Baku (`DEFAULT_NUMBERING_PATTERN`):**
  `{SEQ}/{KODE_SURAT}/{KODE_MADRASAH}/{BULAN_ROMAWI}/{TAHUN}`
  - `{SEQ}`: Nomor urut minimal 3 digit nol di depan (`seqPadding: 3`, rentang valid `2–6`).
  - `{KODE_SURAT}` (`DEFAULT_KIND_CODES`):
    - `SURAT_MASUK`: `SM`
    - `SURAT_KELUAR`: `S.Kel`
    - `SK`: `SK`
    - `SURAT_TUGAS`: `ST`
    - `UNDANGAN`: `Und`
    - `SURAT_KETERANGAN`: `Ket`
    - `BERITA_ACARA`: `BA`
    - `NOTULA`: `Not`
    - `LAPORAN`: `Lap`
    - `LAINNYA`: `Umum`
  - `{KODE_MADRASAH}`: Singkatan resmi madrasah (`deriveMadrasahAbbreviation`, mis. `MTs.DA`).
  - `{BULAN_ROMAWI}`: Wajib menggunakan angka Romawi huruf kapital **`I`, `II`, `III`, `IV`, `V`, `VI`, `VII`, `VIII`, `IX`, `X`, `XI`, `XII`** untuk bulan 1–12 (`formatRomanMonth`).
  - `{TAHUN}`: Tahun kalender 4 digit (`YYYY`), dengan mode reset `'YEARLY'` (bawaan), `'MONTHLY'`, atau `'CONTINUOUS'`, serta opsi `separateSkSequence` untuk memisahkan urutan SK.
- **Anti-Duplikasi & Finalisasi (`validateOfficialDocumentNumber`):**
  - Nomor resmi wajib unik di seluruh `state.documents` dan `state.documentVersions`.
  - Panjang 3–100 karakter, hanya huruf, angka, spasi, `.`, `/`, `-`, `_`, dan dilarang keras mengandung `{{...}}` atau `[Nomor Terbit...]`.

---

## 4. Dimensi Kertas Cetak Baku (A4 & F4)

Source of truth: `src/domain/persuratan/studio/types.ts`, `src/domain/persuratan/templates/registry.ts`, `src/utils/pdfExport.ts`.

| Kebutuhan Cetak | Ukuran Kertas | Dimensi (mm) | Orientasi | Margin Standar (mm) |
| :--- | :--- | :--- | :--- | :--- |
| **Surat Dinas Standar** (Surat Tugas, Undangan, Keterangan, Nota Dinas, Pengantar) | **A4** | `210 × 297` | `portrait` | Atas `20`, Kanan `20`, Bawah `20`, Kiri `25` (`STANDARD_A4_PORTRAIT`) |
| **SK / Berita Acara / Dokumen Legal Panjang** | **F4 / Folio** | `215 × 330` | `portrait` | Atas `20`, Kanan `20`, Bawah `20`, Kiri `25` (`STANDARD_F4_PORTRAIT`) |
| **Matriks Jadwal Mengajar Induk & Rekap Mingguan** | **F4 / Folio** | `330 × 215` | `landscape` | Dikalibrasi melalui `getPaperDimensions('f4', 'landscape')` -> `[330, 215]` (opsi sekunder A4 Landscape `297 × 210`) |

- Batas aman margin studio persuratan: `STUDIO_MARGIN_MIN_MM = 5` mm hingga `STUDIO_MARGIN_MAX_MM = 50` mm (`validateStudioPageSettings`).
- Pratinjau layar (`LivePreviewViewport` dan `DocumentStudio`) wajib menggunakan rasio milimeter yang identik dengan keluaran PDF `jsPDF` (`getEffectivePaperDimensionsMm` & `getPaperDimensions`).
