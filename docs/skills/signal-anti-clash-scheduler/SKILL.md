---
name: signal-anti-clash-scheduler
description: Konstitusi mesin penjadwalan otomatis anti-bentrok dan validasi tukar manual real-time untuk SAKALA/SIGNAL. Gunakan skill ini setiap kali merancang, memodifikasi, atau mengaudit solver jadwal (`src/domain/solverEngine.ts`, `src/domain/generator.ts`), validator (`src/domain/validator.ts`), validasi pindah/tukar slot (`src/domain/swapValidator.ts`), tampilan matriks jadwal per kelas maupun per guru (`ScheduleScreen`), serta ekspor jadwal ke Excel `.xlsx` dan PDF.
---

# SIGNAL / SAKALA Anti-Clash Scheduler Architecture

Dokumen ini mengunci aturan deterministik mesin penyusun jadwal otomatis, validasi tukar slot manual $O(1)$, dan pemisahan tegas antara domain murni (`src/domain/`) dan lapisan antarmuka React (`src/screens/`, `src/components/`).

Mengapa pemisahan dan aturan deterministik ini krusial: jadwal madrasah memiliki kapasitas ketat (standar **40 JP/minggu** per rombel jenjang VII–IX, kuota maksimal **24 JP/minggu** guru, serta jeda istirahat dan upacara tetap). Tanpa pemisahan modul murni dan penegakan *hard constraints* berbiaya $O(1)$, penyusunan otomatis maupun geser/tukar manual di matriks rentan meloloskan bentrok ganda yang baru ketahuan setelah SK Mengajar diterbitkan.

---

## 1. Hard Constraints (0 Toleransi)

Setiap kandidat jadwal dari solver maupun hasil perpindahan/penukaran manual **wajib** memenuhi keenam aturan keras berikut sebelum dapat dianggap valid:

1. **Anti-Bentrok Guru (`HC-TEACHER-COLLISION`)**
   - Satu guru (`teacherId`) hanya boleh mengajar paling banyak satu rombel pada kombinasi `(day, jpNo)` yang sama.
2. **Anti-Bentrok Rombel (`HC-CLASS-COLLISION`)**
   - Satu rombel (`classId`) hanya boleh menerima paling banyak satu penempatan pelajaran pada kombinasi `(day, jpNo)` yang sama.
3. **Eksklusivitas Ruang Khusus (`HC-ROOM-COLLISION`)**
   - Bila mata pelajaran menandai `subject.specialRoom` (misal: `Lab IPA`, `Lab Komputer`, `Lapangan`), maka ruang khusus tersebut bersifat eksklusif per `(normalizedRoom, day, jpNo)`. Dua kelas yang berbeda **tidak boleh** memakai ruang khusus yang sama pada jam yang sama meskipun diampu guru berbeda.
4. **Ketersediaan Hari & Jam Guru (`HC-TEACHER-UNAVAILABLE-DAY`, `HC-TEACHER-UNAVAILABLE-SLOT`)**
   - Jika `teacher.availableDays` diisi, penempatan hanya sah pada hari yang termasuk di dalamnya.
   - Jika `teacher.unavailableSlots` diisi (pasangan `{ day, jpNo }`), guru tidak boleh ditempatkan pada koordinat jam tersebut (misal: guru piket atau jadwal rapat tetap).
5. **Pemblokiran Slot Non-KBM (`HC-INVALID-SLOT`)**
   - Slot `UPACARA`, `ISTIRAHAT`, `RELIGI`, `LAINNYA`, atau `jpNo` di luar jam KBM aktif hari terkait (`teachingPeriodsForDay(slots, day)`) **terkunci mutlak** dan tidak pernah bisa menerima mapel.
6. **Keutuhan Blok Jam Berturut-turut (`HC-BLOCK-SPLIT-BY-BREAK`, `HC-SUBJECT-BLOCK-OVERFLOW`, `HC-THREE-JP-BLOCK-LIMIT`)**
   - Blok mapel berurutan standar maksimal **3 JP** (atau sesuai `subject.maxBlockJP` hingga **4 JP** bila dikonfigurasi eksplisit pada mata pelajaran praktik/lab) dengan paling banyak satu blok 3 JP per kelas per hari.
   - Blok berturut-turut (`2–4 JP`) dan rangkaian sesi mapel **tidak boleh terpotong batas istirahat (`breakAfterJP`)**: sel `beforeEnd` (tepat sebelum istirahat) dan `afterStart` (tepat sesudah istirahat) pada satu segmen pemisah **dilarang** menampung mata pelajaran yang sama dalam hari yang sama.

---

## 2. Soft Constraints & Fungsi Skor

Saat seluruh *hard constraints* terpenuhi, solver dan penilai kualitas mengoptimalkan:
- **Bonus Blok Ganda (`doubleBlockBonus`):** mendorong pasangan 2–3 JP berurutan dalam satu segmen KBM tanpa melewati istirahat.
- **Pemerataan JP Harian Guru (`teacherSpreadPenalty`):** menimbang sebaran jam mengajar guru agar tidak menumpuk ekstrem di satu hari sementara hari lain kosong (dihitung dari selisih terhadap beban rata-rata harian guru pada hari tersedianya).
- **Larangan Sesi Terpecah di Hari yang Sama (`splitSessionPenalty`):** memberi penalti bila mata pelajaran yang sama muncul dalam dua sesi terpisah pada hari yang sama di kelas yang sama (misal JP 1 lalu muncul lagi di JP 7).

---

## 3. Arsitektur Solver Deterministik (`src/domain/solverEngine.ts`)

Logika solver berada sepenuhnya di modul murni TypeScript (tanpa impor React/DOM) agar dapat dijalankan identik di Web Worker, browser main thread, maupun suite pengujian Vitest (`src/domain/generator.ts` menjadi fasad kompatibel ke `solverEngine.ts`).

Urutan eksekusi solver:
1. **Pra-Validasi Master (`validateMasterData`):** tolak lebih awal (`INVALID_INPUT`) jika kapasitas kelas/hari guru kurang, kuota JP terlampaui, atau referensi tidak aktif.
2. **Pemilihan Variabel MRV (*Minimum Remaining Values*):**
   - Hitung kandidat penempatan valid per kebutuhan `(classId, subjectId, teacherId)`.
   - Prioritaskan variabel dengan ruang kandidat paling sempit, lalu pecahkan seri berdasarkan:
     1. Mapel dengan `specialRoom` (ruang terbatas adalah sumber bentrok lintas kelas).
     2. Kebutuhan blok berurutan besar (`preferredBlockJP >= 2` atau `remaining >= 3`).
     3. Guru dengan pembatasan `availableDays` / `unavailableSlots` paling ketat.
3. **Penempatan Blok Utuh Berbasis Segmen:**
   - Setiap hari dipecah menjadi segmen kontigu melalui `segmentsFromBreaks(maxJP, breakAfterJP)`.
   - Untuk kebutuhan berblok (`2–4 JP`), pilih sub-segmen berurutan utuh di dalam satu segmen istirahat sebelum memecah ke unit JP tunggal bila memang wajib.
   - Peringkat kandidat dipandu skor lokal (menghindari pemecahan sesi hari yang sama, meratakan beban harian guru, dan memanfaatkan PRNG deterministik `mulberry32(seed)`).
4. **Backtracking Terbatas + Swap Repair (`repairWithTargetedSwaps`):**
   - Pencarian melakukan *backtracking* deterministik hingga `nodeLimit`.
   - Jika backtracking menemui jalan buntu parsial pada sisa alokasi kecil, jalankan fase **Swap Repair** berbatas langkah yang mencari satu perpindahan atau pertukaran aman (1-hop swap di dalam kelas yang valid secara *hard constraint*) untuk membebaskan slot bagi sisa kebutuhan yang terjebak.
5. **Gerbang Validasi Final (`validateSchedule`):** hanya kembalikan `SUCCESS` jika laporan `validateSchedule(state, entries, { strictCoverage: true })` bernilai `valid: true`.

---

## 4. Validasi Tukar Manual Real-Time $O(1)$ (`src/domain/swapValidator.ts`)

Operator matriks tidak boleh melihat target tukar yang ternyata memicu bentrok setelah diklik. Gunakan modul murni `swapValidator.ts`:

```ts
export interface SwapTargetEvaluation {
  slotKey: string; // `${classId}|${day}|${jpNo}`
  classId: string;
  day: Day;
  jpNo: number;
  valid: boolean;
  mode: 'move' | 'swap' | 'self' | 'blocked';
  conflictCodes: string[];
  reason: string;
}

export function buildScheduleLookupIndex(state: AppState, entries: readonly ScheduleEntry[]): ScheduleLookupIndex;
export function getValidSwapTargets(
  state: AppState,
  schedule: readonly ScheduleEntry[],
  selectedSlot: { classId: string; day: Day; jpNo: number },
  precomputedIndex?: ScheduleLookupIndex,
): Map<string, SwapTargetEvaluation>;
```

Aturan kompleksitas dan ketepatan:
- `buildScheduleLookupIndex` dibangun sekali per perubahan `schedule` / `state` (`useMemo` di UI) dalam $O(|E| + |S|)$ membentuk indeks `Map`/`Set` untuk `entryByClassDayJp`, `teacherSlotOwner`, `roomSlotOwner`, `activeTeachingSlotKeys`, `breakBoundaryPairs`, dan `teacherUnavailableSlotKeys`.
- `getValidSwapTargets` mengevaluasi setiap kandidat sel kelas dalam **$O(1)$** per target (tanpa pemindaian linear `.find()` di dalam sel tabel!) mencakup:
  - Cek slot KBM aktif (non-KBM langsung `blocked`).
  - Cek bentrok guru maju (`source.teacherId` di slot target) dan balik (`target.teacherId` di slot sumber saat tukar).
  - Cek eksklusivitas ruang khusus maju & balik (`specialRoom`).
  - Cek `availableDays` & `unavailableSlots` guru maju & balik.
  - Cek keutuhan blok & larangan potong istirahat (`HC-BLOCK-SPLIT-BY-BREAK` dan batas `maxBlockJP`).
  - Menghasilkan `reason` Bahasa Indonesia ringkas untuk tooltip, badge sel, dan notifikasi penolakan di `handleDropSlot`.

---

## 5. Integrasi Neon PostgreSQL & Ekspor Resmi

- **Zero DB Schema Changes:** Atribut opsional seperti `Subject.specialRoom`, `Subject.preferredBlockJP`, `Subject.maxBlockJP`, dan `Teacher.unavailableSlots` disimpan aman di dalam payload JSONB workspace Neon PostgreSQL yang sudah ada (`server/neonDb.ts`) tanpa mengubah skema SQL tabel.
- **Ekspor Excel (`.xlsx`) & PDF:** Matriks per kelas, matriks per guru, serta rekap beban JTM guru wajib diekspor rapi tanpa kesalahan formula menggunakan pembangun OOXML murni (`src/utils/scheduleXlsxExport.ts`) dan generator PDF berstandar A4/F4 (`src/utils/pdfExport.ts`).
