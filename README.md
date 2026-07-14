# DKV Teacher Planner V2

Aplikasi React + Express untuk menyusun modul ajar, LKPD, jadwal mengajar, materi DKV, dan konten berbantuan Gemini AI.

## Fitur utama

- Generator modul ajar dan LKPD SMK, S1, S2, dan S3.
- Agenda mengajar berdasarkan jadwal mingguan.
- Tahun ajaran 2026/2027 dengan tanggal awal semester yang dapat diubah.
- Draft tersimpan otomatis di browser.
- Ekspor dan impor data JSON.
- Ekspor PDF.
- Ekspor DOCX asli.
- Backend proxy Gemini agar API key tidak terlihat di browser.
- Mode offline otomatis saat API belum dikonfigurasi atau gagal diakses.
- Model teks dan gambar dapat diganti melalui `.env`.

## Menjalankan di Windows

1. Instal Node.js versi 20 atau lebih baru.
2. Ekstrak folder proyek.
3. Buka Terminal atau PowerShell pada folder proyek.
4. Jalankan:

```bash
npm install
copy .env.example .env
npm run dev
```

5. Buka `http://localhost:5173`.

Cara termudah di Windows adalah klik dua kali `INSTALL_AND_RUN.bat`.

## Mengaktifkan AI

Buka file `.env`, lalu isi:

```env
GEMINI_API_KEY=kunci_api_anda
```

API key hanya dibaca oleh server lokal dan tidak dimasukkan ke bundle browser.

## Build produksi

```bash
npm run build
npm start
```

Aplikasi produksi berjalan pada `http://localhost:8787`.

## Catatan deployment

Untuk VPS atau hosting Node.js, unggah seluruh proyek, isi variabel lingkungan, jalankan `npm install`, `npm run build`, lalu `npm start`.
