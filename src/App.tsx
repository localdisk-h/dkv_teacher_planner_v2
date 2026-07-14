import React, { useState, useRef, useEffect } from 'react';
import { 
  Printer, Save, FileText, PenTool, Camera, Layout, Monitor, Layers, 
  ChevronRight, CheckCircle, RefreshCcw, BookOpen, Shuffle, Youtube, 
  Image as ImageIcon, ExternalLink, Paperclip, Sparkles, Loader, 
  MessageSquare, ListChecks, BrainCircuit, Lightbulb, Target, Download, 
  FileDown, GraduationCap, UploadCloud, Palette, Zap, Mic, Briefcase, 
  Users, Calendar, Clock, MapPin, CalendarDays, ClipboardList, RotateCcw,
  Feather, AlertCircle, Book
} from 'lucide-react';

const getLocalDateInputValue = (date = new Date()) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().split('T')[0];
};

const STORAGE_KEY = 'dkv-teacher-planner-v2-draft';

const App = () => {
  const [activeTab, setActiveTab] = useState('modul');
  const [selectedDate, setSelectedDate] = useState(getLocalDateInputValue());
  const [dailyAgenda, setDailyAgenda] = useState(null);
  
  const initialFormData = {
    jenjang: "SMK",
    univSemester: "Semester 1",
    guru: "HANIFUL KHALID S.T",
    mapel: "Dasar Dasar Program Keahlian (DDPK)", 
    kelas: "X",
    semester: "Ganjil",
    alokasi: "12 JP",
    materi: "",
    modelBelajar: "Project Based Learning (PjBL)",
    targetSiswa: "Reguler/Tipikal",
    sarana: "Ruang Kelas, LCD Proyektor.",
    briefScenario: "",
    pemantik: [],
    customRubric: null,
    enrichment: "", 
    remedial: "",   
    reflection: [],
    tutorial: [],
    deepLearningRPP: [],
    moodboardImage: null
  };

  const [formData, setFormData] = useState(initialFormData);
  const [step, setStep] = useState(1);
  const [previewMode, setPreviewMode] = useState('modul');
  const [isLoading, setIsLoading] = useState(false);
  const [isImageLoading, setIsImageLoading] = useState(false);
  const [isFullLoading, setIsFullLoading] = useState(false);
  const [isLkpdLoading, setIsLkpdLoading] = useState(false);
  const [isPdfGenerating, setIsPdfGenerating] = useState(false);
  const [aiError, setAiError] = useState("");
  const [lkpdData, setLkpdData] = useState(null);
  const [saveStatus, setSaveStatus] = useState('Draft lokal aktif');
  const [semesterStartDate, setSemesterStartDate] = useState('2026-07-13');
  const printRef = useRef<HTMLDivElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const hasLoadedDraft = useRef(false);

  // --- API HELPER ---
  const fetchWithBackoff = async (url, options) => {
    const delays = [750, 1500, 3000, 6000];
    let lastError;
    for (let i = 0; i < delays.length; i++) {
      try {
        const response = await fetch(url, options);
        const responseText = await response.text();
        if (!response.ok) {
          let detail = responseText;
          try { detail = JSON.parse(responseText)?.error || responseText; } catch (_) {}
          const error: any = new Error(detail || `HTTP Error ${response.status}`);
          error.status = response.status;
          throw error;
        }
        if (!responseText.trim()) throw new Error('Respons API kosong');
        return JSON.parse(responseText);
      } catch (error) {
        lastError = error;
        const status = error?.status;
        const retryable = !status || status === 429 || status >= 500;
        if (!retryable || i === delays.length - 1) throw error;
        await new Promise(resolve => setTimeout(resolve, delays[i]));
      }
    }
    throw lastError || new Error('Permintaan API gagal');
  };

  const fetchGeminiText = async (prompt) => {
    const data = await fetchWithBackoff('/api/ai/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    return data?.text;
  };

  const fetchGeminiImage = async (prompt) => {
    const data = await fetchWithBackoff('/api/ai/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    return data?.base64 ? { base64: data.base64, mimeType: data.mimeType || 'image/png' } : null;
  };

  const safeJsonParse = (text) => {
    if (!text) return null;
    try {
      const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
      return JSON.parse(cleanText);
    } catch (e1) {
      try {
        const firstBrace = text.indexOf('{');
        const lastBrace = text.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            return JSON.parse(text.substring(firstBrace, lastBrace + 1));
        }
      } catch (e2) { return null; }
    }
    return null;
  };

  const extractString = (val) => {
    if (val === null || val === undefined) return "";
    if (typeof val === 'string' || typeof val === 'number') return String(val);
    if (typeof val === 'object') {
        if (val.title && val.description) return `${val.title}: ${val.description}`;
        if (val.text) return String(val.text);
        if (val.content) return String(val.content);
        if (val.description) return String(val.description);
        if (val.desc) return String(val.desc);
        if (val.$$typeof || val._owner) return "";
        const values = Object.values(val).filter(v => typeof v === 'string' || typeof v === 'number');
        if (values.length > 0) return values.join('. ');
        return JSON.stringify(val);
    }
    return String(val);
  };

  const safeRender = (content): string => {
    if (content === null || content === undefined) return '';
    if (React.isValidElement(content)) return '';
    if (Array.isArray(content)) return content.map(item => extractString(item)).join(', ');
    return extractString(content);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.formData) setFormData(prev => ({ ...prev, ...saved.formData }));
        if (saved.lkpdData) setLkpdData(saved.lkpdData);
        if (saved.selectedDate) setSelectedDate(saved.selectedDate);
        if (saved.semesterStartDate) setSemesterStartDate(saved.semesterStartDate);
        setSaveStatus('Draft sebelumnya dimuat');
      }
    } catch (_) {
      setSaveStatus('Draft lama rusak, memakai data awal');
    } finally {
      hasLoadedDraft.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedDraft.current) return;
    const timer = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ formData, lkpdData, selectedDate, semesterStartDate, savedAt: new Date().toISOString() }));
      setSaveStatus(`Tersimpan otomatis ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [formData, lkpdData, selectedDate, semesterStartDate]);

  // --- DATA ---
  const teachingModels = {
    "Project Based Learning (PjBL)": {
      desc: "Pembelajaran berbasis proyek nyata dengan penekanan pada pemecahan masalah dan narasi visual.",
      steps: [
        { title: "1. Pertanyaan Mendasar & Bedah Brief", desc: "Siswa menganalisis brief klien untuk menemukan pesan utama dan merumuskan strategi visual." },
        { title: "2. Perencanaan Proyek & Konsep", desc: "Menyusun mindmap, moodboard, sketsa kasar, dan pembagian tugas dalam tim." },
        { title: "3. Penyusunan Jadwal (Timeline)", desc: "Menetapkan target harian mulai dari produksi hingga finalisasi karya." },
        { title: "4. Monitoring & Eksekusi", desc: "Siswa memproduksi karya menggunakan software industri dengan pendampingan teknis guru." },
        { title: "5. Uji Hasil (Quality Control)", desc: "Mengevaluasi kesesuaian karya dengan brief awal melalui sesi kritik sejawat (peer review)." },
        { title: "6. Presentasi & Evaluasi", desc: "Siswa mempresentasikan karya (showcase) dan menjelaskan rasionalisasi desain mereka." }
      ]
    },
    "Teaching Factory (TEFA)": {
      desc: "Simulasi produksi industri dengan standar komunikasi visual dan prosedur operasional profesional.",
      steps: [
        { title: "1. Menerima Order (Brief Analysis)", desc: "Menganalisis pesanan klien nyata atau simulasi, menyepakati spesifikasi teknis dan target audiens." },
        { title: "2. Analisis & Kalkulasi (Plan)", desc: "Merancang konsep visual, menghitung estimasi waktu, bahan, dan biaya produksi." },
        { title: "3. Eksekusi Produksi (Do)", desc: "Pengerjaan desain sesuai SOP industri, memastikan efisiensi dan ketepatan spesifikasi." },
        { title: "4. Kendali Mutu (Check/QC)", desc: "Pengecekan kualitas teknis (resolusi, warna, tipografi) sebelum diserahkan." },
        { title: "5. Penyerahan Hasil (Delivery)", desc: "Serah terima file final lengkap dengan pedoman penggunaan desain (guideline)." }
      ]
    },
    "Direct Instruction (Teori & Konsep)": {
      desc: "Penyampaian materi teori dasar dan prinsip keilmuan secara terstruktur dan interaktif.",
      steps: [
        { title: "1. Orientasi & Apersepsi", desc: "Menjelaskan tujuan pembelajaran dan menghubungkannya dengan tren industri saat ini." },
        { title: "2. Pemaparan Konsep", desc: "Penyampaian materi inti menggunakan media presentasi visual atau demonstrasi." },
        { title: "3. Bedah Kasus (Case Study)", desc: "Menganalisis contoh karya maestro atau kampanye sukses untuk membedah penerapan teorinya." },
        { title: "4. Latihan Terbimbing", desc: "Siswa mencoba menerapkan konsep pada latihan singkat di bawah bimbingan langsung." },
        { title: "5. Sesi Diskusi Kritis", desc: "Tanya jawab untuk memperdalam analisis siswa terhadap fenomena visual." },
        { title: "6. Penugasan Mandiri", desc: "Siswa membuat ringkasan kritis, peta konsep, atau esai pendek dari materi yang dipelajari." }
      ]
    }
  };

  const teacherSchedule = {
    "Senin": [
      { kelas: "XI DKV 3", mapel: "Perangkat Lunak Desain (PLD)", jp: 4, jam: "07:00 - 10:15" },
      { kelas: "XI DKV 4", mapel: "Perangkat Lunak Desain (PLD)", jp: 3, jam: "10:30 - 12:45" }
    ],
    "Selasa": [
      { kelas: "XII DKV 2", mapel: "Proses Produksi Desain (PPD)", jp: 4, jam: "07:00 - 10:15" }
    ],
    "Rabu": [
      { kelas: "XII DKV 2", mapel: "Proses Produksi Desain (PPD)", jp: 4, jam: "07:00 - 10:15" },
      { kelas: "XII DKV 5", mapel: "Karya Desain (KD)", jp: 2, jam: "10:30 - 12:00" }
    ],
    "Kamis": [
      { kelas: "XII DKV 5", mapel: "Karya Desain (KD)", jp: 3, jam: "07:00 - 09:15" },
      { kelas: "XI DKV 4", mapel: "Perangkat Lunak Desain (PLD)", jp: 3, jam: "09:30 - 11:45" }
    ],
    "Jumat": [
      { kelas: "X DKV 2", mapel: "Dasar Dasar Program Keahlian (DDPK)", jp: 3, jam: "07:00 - 09:15" },
      { kelas: "XI DKV 3", mapel: "Perangkat Lunak Desain (PLD)", jp: 2, jam: "09:30 - 11:00" }
    ],
    "Sabtu": [
      { kelas: "XII DKV 5", mapel: "Karya Desain (KD)", jp: 4, jam: "07:00 - 10:15" },
      { kelas: "XII DKV 2", mapel: "Proses Produksi Desain (PPD)", jp: 2, jam: "10:30 - 12:00" },
      { kelas: "Gabungan", mapel: "Ekstrakurikuler Broadcasting", jp: 3, jam: "13:00 - 15:15" }
    ],
    "Minggu": []
  };

  const cpDatabase = {
    "Dasar Dasar Program Keahlian (DDPK)": {
      phase: "E", kelas: "X", alokasi: "12 JP",
      desc: "Peserta didik mampu memahami proses bisnis bidang DKV, perkembangan teknologi industri kreatif, teknik dasar proses produksi, serta wawasan seni dan desain.",
      defaultSarana: "Ruang Teori & Lab Komputer Dasar, Sketchbook A4, Pensil, Penggaris, PC.",
      topics: [
        { title: "Mindset Kreatif & Profil Profesi DKV (Industry Overview)", jp: 12 },
        { title: "K3LH & Budaya Kerja 5R di Studio Desain", jp: 12 },
        { title: "Eksplorasi Sketsa Dasar & Nirmana Dwi Matra (B&W)", jp: 12 },
        { title: "Nirmana Trimatra & Teori Warna (Color Wheel)", jp: 12 },
        { title: "Tipografi Dasar: Anatomi Huruf & Klasifikasi Font", jp: 12 },
        { title: "Tipografi Eksperimental & Tata Letak Dasar (Layout)", jp: 12 },
        { title: "Fotografi Dasar: Segitiga Exposure (ISO, Shutter, Aperture)", jp: 12 }
      ]
    },
    "Perangkat Lunak Desain (PLD)": {
      phase: "F", kelas: "XI", alokasi: "12 JP",
      desc: "Peserta didik mampu mengoperasikan perangkat lunak desain berbasis bitmap, vector, dan 3D dalam perancangan media komunikasi visual.",
      defaultSarana: "Lab Komputer Spesifikasi Menengah Tinggi, Mouse dengan Scroll Wheel, Adobe Creative Cloud, Software Blender 3D.",
      topics: [
        { title: "Workflow Desain & Advanced Vector Illustrator", jp: 12 },
        { title: "Digital Imaging & Photo Manipulation Photoshop", jp: 12 },
        { title: "Layouting Digital untuk Editorial InDesign", jp: 18 },
        { title: "Pengenalan Workspace & Basic Modeling 3D Blender", jp: 12 },
        { title: "Teknik Sculpting & Hard Surface Modeling 3D", jp: 12 },
        { title: "Material Texturing & UV Mapping Dasar 3D", jp: 18 },
        { title: "Teknik Lighting & Rendering Produk 3D", jp: 12 },
        { title: "Animasi Kamera & Objek 3D Sederhana", jp: 12 },
        { title: "Membuat 3D Mockup Kemasan Produk", jp: 12 },
        { title: "Showreel Portofolio Karya 2D dan 3D", jp: 12 }
      ]
    },
    "Proses Produksi Desain (PPD)": {
      phase: "F", kelas: "XII", alokasi: "22 JP",
      desc: "Peserta didik mampu menerapkan teknik cetak dan finishing dalam produksi media desain komunikasi visual.",
      defaultSarana: "Lab Komputer Spesifikasi Tinggi, Printer Proofing, Mockup Kemasan.",
      topics: [
        { title: "Pengenalan Material Cetak & Kalkulasi Biaya (RAB)", jp: 12 },
        { title: "Pre-Flight Checking: Color Separation & Print Ready Files", jp: 12 },
        { title: "Teknik Cetak Saring (Sablon): Afdruk Screen Presisi", jp: 24 },
        { title: "Sablon Separasi Warna (CMYK) & Special Effect (Glow/Puff)", jp: 24 }
      ]
    },
    "Karya Desain (KD)": {
      phase: "F", kelas: "XII", alokasi: "22 JP",
      desc: "Peserta didik mampu merancang dan mewujudkan karya desain komunikasi visual yang original dan inovatif.",
      defaultSarana: "Semua Fasilitas Lab, Printer A3+, Ruang Pameran, Laptop Presentasi.",
      topics: [
        { title: "Design Thinking 1: Empathize & Define (Rumusan Masalah)", jp: 6 },
        { title: "Design Thinking 2: Ideate & Prototyping (Sketsa Kasar)", jp: 12 },
        { title: "Penyusunan Creative Brief & Quotation (Penawaran Harga)", jp: 6 },
        { title: "Eksekusi Key Visual (Master Design) High Fidelity", jp: 36 }
      ]
    },
    "Ekstrakurikuler Broadcasting": {
      phase: "Ekskul", kelas: "Semua", alokasi: "3 JP",
      desc: "Manajemen produksi siaran, live streaming event sekolah, dan penyutradaraan program TV sekolah sederhana.",
      defaultSarana: "Studio Podcast, Kamera Mirrorless/HP Stabilizer, Clip-on Mic, PC Editing.",
      topics: [
        { title: "Dasar Public Speaking & Teknik Olah Vokal Penyiar", jp: 6 },
        { title: "Scriptwriting & Storyboard Dasar untuk Konten Kreatif", jp: 6 },
        { title: "Sinematografi Dasar: Framing & Camera Movement", jp: 12 },
        { title: "OBS Studio Basic: Scene & Source Setup untuk Pemula", jp: 12 },
        { title: "Live Streaming Management: Stream Key & Bandwidth", jp: 12 }
      ]
    }
  };

  const curriculumData = {
    SMK: {
      "Dasar Dasar Program Keahlian (DDPK)": { alokasi: "12 JP", kelas: "X" },
      "Perangkat Lunak Desain (PLD)": { alokasi: "12 JP", kelas: "XI" },
      "Proses Produksi Desain (PPD)": { alokasi: "22 JP", kelas: "XII" },
      "Karya Desain (KD)": { alokasi: "22 JP", kelas: "XII" },
      "Ekstrakurikuler Broadcasting": { alokasi: "3 JP", kelas: "Semua" }
    },
    S1: {
      "Semester 1": ["Nirmana Dwimatra", "Nirmana Trimatra", "Menggambar Dasar", "Tipografi Dasar", "Sejarah Desain", "Komputer Grafis Dasar"],
      "Semester 2": ["Fotografi Dasar", "Ilustrasi Dasar", "Desain Grafis Dasar", "Warna dalam Desain", "Komunikasi Visual", "Pengantar Branding"],
      "Semester 3": ["Desain Identitas Visual", "Tipografi Lanjutan", "Desain Editorial", "Desain Kemasan", "Pengantar Iklan", "Motion Graphic Dasar"],
      "Semester 4": ["Desain Web Dasar", "Fotografi Produk dan Fashion", "Ilustrasi Digital Lanjutan", "Desain Media Sosial", "Videografi Dasar", "Metodologi Desain"],
      "Semester 5": ["Desain Antarmuka (UI) Lanjutan", "Desain Iklan Cetak dan Digital", "Desain Pengalaman Pengguna (UX)", "Motion Graphic Lanjutan", "Desain Pameran dan Signage", "Riset Desain"],
      "Semester 6": ["Desain Kampanye Sosial", "Branding Lanjutan", "Desain untuk Aplikasi Mobile", "Fotografi Editorial dan Jurnalistik", "Produksi Konten Digital", "Kuliah Kerja Profesi"],
      "Semester 7": ["Desain Generatif dan AI", "Desain Interaktif dan Instalasi", "Desain Buku dan Publikasi", "Manajemen Studio Desain", "Seminar Tugas Akhir", "Portofolio Profesional"],
      "Semester 8": ["Tugas Akhir (Skripsi/Karya)", "Pameran Karya"]
    },
    S2: {
      "Semester 1": ["Teori Desain Lanjutan", "Metodologi Penelitian Desain", "Desain dan Budaya", "Filsafat Desain"],
      "Semester 2": ["Desain Strategis", "Kajian Media dan Visual", "Desain untuk Isu Kontemporer", "Tesis Proposal"],
      "Semester 3": ["Workshop Studio Lanjutan", "Publikasi Ilmiah", "Pedagogik Desain", "Penelitian Tesis"],
      "Semester 4": ["Tesis Final"]
    },
    S3: {
      "Semester 1": ["Filsafat Ilmu dan Epistemologi Desain", "Teori Kritis dan Desain", "Kajian Wacana Visual Kontemporer", "Seminar Riset Doktoral 1"],
      "Semester 2": ["Metodologi Riset Lanjutan", "Desain, Teknologi, dan Masyarakat", "Kajian Identitas dan Representasi", "Seminar Riset Doktoral 2"],
      "Semester 3": ["Desain dan Ekonomi Kreatif", "Kajian Budaya Lokal dan Desain Global", "Topik Riset Khusus", "Pengembangan Disertasi 1"],
      "Semester 4": ["Publikasi Ilmiah Internasional", "Desain dan Pendidikan Tinggi", "Pengembangan Disertasi 2"],
      "Semester 5": ["Pengembangan Disertasi 3", "Seminar Disertasi Terbuka"],
      "Semester 6": ["Disertasi Final"]
    }
  };

  const univDatabase = {
    "Nirmana Dwimatra": ["Elemen desain titik garis bidang warna", "Komposisi visual 2D", "Prinsip kesatuan keseimbangan irama", "Eksplorasi bentuk dan ruang negatif positif"],
    "Nirmana Trimatra": ["Transformasi bentuk 2D ke 3D", "Volume massa tekstur", "Model fisik dengan kertas dan karton"],
    "Menggambar Dasar": ["Teknik sketsa tangan", "Perspektif 1 2 3 titik", "Proporsi objek dan manusia", "Gesture drawing"],
    "Tipografi Dasar": ["Anatomi huruf", "Klasifikasi dan sejarah huruf", "Legibility dan readability", "Pairing font"],
    "Sejarah Desain": ["Perkembangan desain era industri hingga digital", "Gaya Art Nouveau Bauhaus Swiss Style Postmodern", "Tokoh desainer dunia dan karya ikonik"],
    "Komputer Grafis Dasar": ["Pengenalan Adobe Illustrator", "Pengenalan Adobe Photoshop", "Vektor vs raster", "File format dan resolusi"],
    "Fotografi Dasar": ["Segitiga eksposur", "Komposisi foto", "Pencahayaan natural dan buatan", "Pengenalan Adobe Lightroom"],
    "Ilustrasi Dasar": ["Gaya ilustrasi", "Teknik manual", "Ilustrasi digital dengan Procreate atau Illustrator"],
    "Desain Grafis Dasar": ["Prinsip layout", "Grid system", "White space", "Hierarchy visual"],
    "Warna dalam Desain": ["Teori warna Itten dan Munsell", "Color wheel dan harmoni warna", "Psikologi warna", "Mode warna RGB CMYK Pantone"],
    "Komunikasi Visual": ["Semiotika", "Pesan verbal vs visual", "Konteks budaya dalam komunikasi"],
    "Pengantar Branding": ["Pengertian merek dan identitas", "Jenis jenis Logo", "Brand personality"],
    "Desain Identitas Visual": ["Brand identity system", "Logo design process", "Panduan merek", "Aplikasi identitas"],
    "Tipografi Lanjutan": ["Tipografi ekspresif", "Tipografi pada editorial", "Tipografi kinetik", "Lettering dan kaligrafi digital"],
    "Desain Editorial": ["Layout majalah buku tabloid", "Master pages di Adobe InDesign", "Grid kolom dan baseline grid", "Hierarki dalam halaman cetak"],
    "Desain Kemasan": ["Anatomi kemasan", "Dieline dan struktur kemasan", "Material kemasan", "Regulasi label produk"],
    "Pengantar Iklan": ["Copywriting dasar", "Konsep iklan", "Media konvensional"],
    "Motion Graphic Dasar": ["12 prinsip animasi Disney", "Adobe After Effects dasar", "Animasi teks dan logo sederhana"],
    "Desain Web Dasar": ["UX vs UI", "Wireframe dan prototyping dengan Figma", "Prinsip desain responsif", "Tipografi dan warna di layar digital"],
    "Fotografi Produk dan Fashion": ["Setup studio sederhana", "Lighting setup", "Retouching produk di Photoshop", "Komposisi untuk e commerce dan editorial"],
    "Ilustrasi Digital Lanjutan": ["Ilustrasi karakter", "Environment dan background", "Storyboard untuk animasi dan iklan", "Gaya visual untuk brand"],
    "Desain Media Sosial": ["Format konten", "Visual konsistensi di platform digital", "Canva vs Adobe Express vs Figma", "Brief konten dan content calendar"],
    "Videografi Dasar": ["Teknik pengambilan gambar", "Editing di Adobe Premiere Pro", "Color grading dasar", "Produksi video pendek"],
    "Metodologi Desain": ["Design thinking", "Brief desain dan riset pengguna", "Moodboard dan concept development", "Presentasi desain"],
    "Desain Antarmuka (UI) Lanjutan": ["Komponen UI", "Design system dan component library", "Figma auto layout", "Aksesibilitas desain WCAG"],
    "Desain Iklan Cetak dan Digital": ["Kampanye iklan multi platform", "Visual storytelling dalam iklan", "A B testing konsep iklan", "Kolaborasi dengan copywriter"],
    "Desain Pengalaman Pengguna (UX)": ["User persona dan user journey map", "Usability testing", "Information architecture", "Heuristic evaluation"],
    "Motion Graphic Lanjutan": ["Animasi karakter sederhana", "Compositing video dan grafis", "Infografis bergerak", "Motion untuk media sosial"],
    "Desain Pameran dan Signage": ["Environmental graphic design", "Wayfinding system", "Material dan produksi display", "Layout ruang pameran"],
    "Riset Desain": ["Metode kualitatif", "Metode kuantitatif", "Menulis laporan riset desain", "Analisis kompetitor visual"],
    "Desain Kampanye Sosial": ["Isu sosial sebagai topik desain", "Visual advocacy dan propaganda positif", "Kampanye multi channel", "Evaluasi dampak kampanye"],
    "Branding Lanjutan": ["Rebranding studi kasus nyata", "Brand experience design", "Desain untuk startup dan UMKM", "Naming dan verbal identity"],
    "Desain untuk Aplikasi Mobile": ["iOS vs Android UI pattern", "Gesture interaction", "Microinteraction dan animasi UI", "Prototype high fidelity"],
    "Fotografi Editorial dan Jurnalistik": ["Foto cerita photo essay", "Etika fotografi jurnalistik", "Editing dan seleksi foto untuk media", "Presentasi foto sebagai narasi visual"],
    "Produksi Konten Digital": ["Content strategy", "SEO visual dan alt text", "Format video pendek", "Analitik dasar konten"],
    "Kuliah Kerja Profesi": ["Kerja di studio desain atau agensi iklan", "Laporan magang", "Portofolio dari pengalaman kerja nyata"],
    "Desain Generatif dan AI": ["Penggunaan AI tools", "Prompt engineering untuk visual", "Etika AI dalam desain", "Kolaborasi manusia dan AI"],
    "Desain Interaktif dan Instalasi": ["Interactive media", "Tools Processing dan p5 js dasar", "Instalasi seni berbasis teknologi", "Pengalaman immersive"],
    "Desain Buku dan Publikasi": ["Book design", "Self publishing", "Print on demand", "Typography dalam buku panjang"],
    "Manajemen Studio Desain": ["Cara mengelola proyek desain", "Kontrak dan brief klien", "Pricing dan penawaran jasa", "Hak cipta dan kekayaan intelektual"],
    "Seminar Tugas Akhir": ["Pengajuan proposal TA", "Metode penelitian berbasis desain", "Tinjauan pustaka dan studi banding", "Bimbingan awal"],
    "Portofolio Profesional": ["Strategi portofolio", "Behance website PDF portofolio", "Personal branding desainer", "LinkedIn dan personal statement"],
    "Tugas Akhir (Skripsi/Karya)": ["Riset mendalam sesuai topik", "Konsep desain final", "Produksi karya", "Laporan tertulis lengkap", "Sidang dan presentasi"],
    "Pameran Karya": ["Kurasi dan presentasi karya", "Desain booth dan display", "Katalog pameran", "Pitch karya ke publik"],
    "Teori Desain Lanjutan": ["Teori komunikasi", "Teori semiotika lanjutan", "Posisi desain dalam budaya dan masyarakat", "Kajian visual culture"],
    "Metodologi Penelitian Desain": ["Penelitian berbasis praktik", "Penelitian berbasis karya", "Etika penelitian", "Menyusun pertanyaan riset"],
    "Desain dan Budaya": ["Identitas lokal dalam desain global", "Dekolonisasi desain", "Desain etnis dan vernakular", "Studi kasus desain Asia Tenggara"],
    "Filsafat Desain": ["Estetika", "Fungsi vs ekspresi dalam desain", "Desain sebagai wacana", "Kritik desain"],
    "Desain Strategis": ["Desain sebagai alat manajemen bisnis", "Brand strategy dan nilai merek", "Design leadership", "Inovasi berbasis desain"],
    "Kajian Media dan Visual": ["Analisis iklan dan media massa", "Representasi gender ras kelas dalam visual", "Budaya visual digital", "Meme viral dan estetika internet"],
    "Desain untuk Isu Kontemporer": ["Sustainability dan desain ramah lingkungan", "Desain inklusif dan universal", "Desain untuk krisis", "Social design"],
    "Tesis Proposal": ["Pengembangan topik riset", "Kerangka teori", "Metodologi penelitian", "Seminar proposal"],
    "Workshop Studio Lanjutan": ["Eksplorasi medium eksperimental", "Instalasi publikasi kampanye sebagai karya riset", "Kolaborasi lintas disiplin"],
    "Publikasi Ilmiah": ["Cara menulis artikel jurnal ilmiah", "Konferensi desain internasional", "Review dan revisi naskah"],
    "Pedagogik Desain": ["Metode pengajaran desain", "Evaluasi pembelajaran kreatif", "Mempersiapkan diri sebagai dosen atau pendidik"],
    "Penelitian Tesis": ["Bimbingan intensif", "Pengumpulan dan analisis data", "Produksi karya tesis"],
    "Tesis Final": ["Penulisan tesis lengkap", "Karya final", "Sidang tesis", "Publikasi hasil riset"],
    "Filsafat Ilmu dan Epistemologi Desain": ["Ontologi desain", "Epistemologi desain", "Paradigma penelitian", "Posisi peneliti dalam riset desain"],
    "Teori Kritis dan Desain": ["Frankfurt School dan kritik budaya", "Teori postkolonial dalam desain", "Teori feminis dan desain", "Teori queer dan representasi visual"],
    "Kajian Wacana Visual Kontemporer": ["Analisis wacana Foucault", "Hegemoni dan counter visual", "Budaya partisipatif", "Post internet aesthetics"],
    "Seminar Riset Doktoral 1": ["Identifikasi celah riset", "Peta literatur", "Membangun posisi peneliti", "Diskusi kritis"],
    "Metodologi Riset Lanjutan": ["Grounded theory dalam desain", "Etnografi visual", "Autoethnography dan reflective practice", "Penelitian tindakan berbasis desain"],
    "Desain, Teknologi, dan Masyarakat": ["Teori aktor jaringan dalam desain", "Desain dan kecerdasan buatan", "Desain spekulatif dan futures thinking", "Posthumanisme dan desain"],
    "Kajian Identitas dan Representasi": ["Identitas nasional dalam komunikasi visual", "Representasi minoritas dalam media visual", "Stereotip visual", "Visual heritage dan digitalisasi budaya"],
    "Seminar Riset Doktoral 2": ["Pengembangan kerangka konseptual", "Uji teori pada konteks lokal", "Peer review antar peneliti", "Feedback dari promotor"],
    "Desain dan Ekonomi Kreatif": ["Industri kreatif", "Nilai ekonomi dalam produk visual", "Kekayaan intelektual dan hak cipta di era digital", "Studi kasus industri DKV"],
    "Kajian Budaya Lokal dan Desain Global": ["Glokalisasi dalam desain", "Desain vernakular Indonesia", "Apropriasi vs apresiasi budaya", "Studi perbandingan desain Asia"],
    "Topik Riset Khusus": ["Semiotika dan Iklan Politik", "Tipografi Nusantara", "UX Perilaku Pengguna", "Branding Kota dan Identitas Urban"],
    "Pengembangan Disertasi 1": ["Penajaman pertanyaan riset", "Metodologi final", "Bab 1 dan 2 disertasi", "Seminar kemajuan internal"],
    "Publikasi Ilmiah Internasional": ["Cara memilih jurnal", "Struktur artikel ilmiah", "Proses peer review dan revisi", "Konferensi internasional"],
    "Desain dan Pendidikan Tinggi": ["Pedagogik desain jenjang universitas", "Kurikulum berbasis kompetensi vs proyek", "Desain program studi DKV masa depan", "Teknologi dalam pembelajaran desain"],
    "Pengembangan Disertasi 2": ["Pengumpulan data lapangan", "Analisis data tahap awal", "Bab 3 disertasi metodologi lengkap", "Seminar kemajuan dengan promotor"],
    "Pengembangan Disertasi 3": ["Analisis data mendalam", "Temuan riset dan pembahasan", "Bab 4 dan 5 disertasi", "Uji konsistensi argumen"],
    "Seminar Disertasi Terbuka": ["Presentasi temuan", "Diskusi dan kritik publik", "Revisi berdasarkan masukan", "Persiapan naskah final"],
    "Disertasi Final": ["Penyelesaian naskah disertasi lengkap", "Ujian tertutup", "Ujian terbuka", "Revisi pasca ujian"]
  };

  const getMapelList = (jenjang, univSem) => {
    if (jenjang === "SMK") return Object.keys(curriculumData.SMK);
    if (curriculumData[jenjang] && curriculumData[jenjang][univSem]) {
        return curriculumData[jenjang][univSem];
    }
    return [];
  };

  const getSaranaByTopicAndModel = (mapel, topic, modelBelajar) => {
      let baseSarana = "Ruang Kelas, Laptop, Proyektor.";
      if (cpDatabase[mapel]) baseSarana = cpDatabase[mapel].defaultSarana;
      
      const text = (mapel + " " + topic).toLowerCase();
      if (text.includes("3d") || text.includes("blender") || text.includes("animasi") || text.includes("motion")) {
          baseSarana = "Lab Komputer Spesifikasi Tinggi (GPU Discrete), Software Blender 3D / After Effects, Mouse dengan Scroll Wheel, Drawing Tablet.";
      } else if (text.includes("ui") || text.includes("ux") || text.includes("web") || text.includes("mobile") || text.includes("aplikasi")) {
          baseSarana = "Lab Komputer, Koneksi Internet Cepat, Software Figma / Adobe XD, Smartphone untuk UI Testing.";
      } else if (text.includes("fotografi") || text.includes("video") || text.includes("kamera") || text.includes("sinematografi")) {
          baseSarana = "Studio Setup, Kamera Mirrorless/DSLR, Lensa Kit/Fix, Tripod, Lighting 3-Point (Softbox/Keylight), Clip-on Mic Wireless.";
      } else if (text.includes("cetak") || text.includes("sablon") || text.includes("kemasan") || text.includes("packaging")) {
          baseSarana = "Workshop Produksi, Mesin Cetak A3+, Kertas Karton Duplex, Alat Sablon (Screen, Rakel), Cutting Mat, Cutter Pen, Penggaris Besi.";
      }

      if (modelBelajar === "Direct Instruction (Teori & Konsep)") {
          return "Ruang Kelas/Teori, Smart TV / LCD Proyektor, Papan Tulis, Modul Cetak, Perangkat Guru (Pointer & Laptop).";
      } else if (modelBelajar === "Teaching Factory (TEFA)") {
          return baseSarana + " + Form Order Klien (Job Sheet), SOP Keselamatan Industri, Lembar Quality Control (QC).";
      } else if (modelBelajar === "Project Based Learning (PjBL)") {
          return baseSarana + " + Rubrik Penilaian Proyek, Lembar Pantau Progres (Logbook), Papan Kanvas Ide.";
      }

      return baseSarana;
  };

  const useOfflineNotice = () => {
    setAiError('Gemini belum aktif atau sedang gagal diakses. Konten template lokal digunakan.');
  };

  const getOfflineProject = () => {
    const ideas = {
      'Dasar Dasar Program Keahlian (DDPK)': 'Kampanye Visual Budaya Kerja 5R untuk Studio Kreatif Sekolah',
      'Perangkat Lunak Desain (PLD)': 'Perancangan Identitas Visual dan Mockup 3D untuk Startup Edukasi Digital',
      'Proses Produksi Desain (PPD)': 'Produksi Paket Promosi Cetak Ramah Lingkungan untuk UMKM Lokal',
      'Karya Desain (KD)': 'Kampanye Terpadu Pencegahan Perundungan Berbasis Design Thinking',
      'Ekstrakurikuler Broadcasting': 'Produksi Program Berita Sekolah dan Live Streaming Kegiatan Siswa',
    };
    return ideas[formData.mapel] || `Proyek Terapan ${formData.mapel} untuk Penyelesaian Masalah Nyata`;
  };

  const buildOfflineBrief = (topic = formData.materi) => {
    const theory = formData.modelBelajar === 'Direct Instruction (Teori & Konsep)';
    if (theory) {
      return `${topic} dipelajari untuk membangun pemahaman konseptual, kemampuan analisis visual, dan pengambilan keputusan desain. Peserta didik mengamati contoh karya, mengidentifikasi prinsip yang digunakan, lalu menjelaskan hubungan antara tujuan komunikasi, audiens, media, dan keputusan visual.\n\nMateri diterapkan melalui studi kasus yang dekat dengan lingkungan sekolah, UMKM, organisasi sosial, atau industri kreatif digital. Peserta didik membandingkan karya yang efektif dan tidak efektif menggunakan indikator keterbacaan, hierarki, konsistensi, fungsi, serta kesesuaian terhadap konteks.\n\nTantangan utama terletak pada kemampuan mengubah teori menjadi alasan desain yang dapat dipertanggungjawabkan. Hasil belajar diukur dari ketepatan analisis, penggunaan istilah teknis, kualitas argumentasi, dan kemampuan memberi rekomendasi perbaikan.`;
    }
    return `SMK Queen Al-Falah menerima simulasi permintaan dari sebuah organisasi lokal yang membutuhkan solusi komunikasi visual untuk topik “${topic}”. Permasalahan utamanya adalah pesan belum tersampaikan secara jelas, identitas visual tidak konsisten, dan materi promosi belum sesuai dengan kebiasaan audiens digital.\n\nPeserta didik bertindak sebagai tim studio desain. Mereka harus melakukan bedah brief, menentukan masalah inti, menyusun target audiens, mengembangkan konsep, dan menghasilkan karya yang dapat digunakan pada situasi nyata. Pesan utama harus ringkas, relevan, mudah dipahami, dan memiliki alasan visual yang kuat.\n\nKarya menggunakan komposisi terstruktur, tipografi terbaca, palet warna terkontrol, serta aset visual legal. File akhir harus mengikuti spesifikasi media, memiliki penamaan berkas yang rapi, dan melewati pemeriksaan kualitas sebelum dipresentasikan.`;
  };

  const buildOfflineRubric = () => ({
    pemantik: [
      `Masalah komunikasi apa yang harus diselesaikan melalui ${formData.materi}?`,
      'Siapa audiens utama dan keputusan visual apa yang paling memengaruhi mereka?',
      'Bagaimana cara membuktikan bahwa hasil karya sudah sesuai brief?'
    ],
    rubric: {
      concept: 'Ketepatan analisis masalah, relevansi ide, kekuatan pesan, dan konsistensi konsep terhadap brief.',
      technical: 'Ketepatan penggunaan perangkat, kerapian file, spesifikasi teknis, kualitas visual, dan kesiapan hasil akhir.'
    }
  });

  const buildOfflineStrategies = () => ({
    enrichment: 'Peserta didik yang tuntas membuat satu adaptasi karya untuk media berbeda, menulis rasionalisasi desain, dan melakukan pengujian sederhana kepada minimal tiga pengguna.',
    remedial: 'Peserta didik mengulang bagian yang belum tuntas melalui tutorial terbimbing, latihan satu keterampilan inti, dan revisi karya berdasarkan daftar periksa yang diberikan guru.',
    reflection: [
      'Keputusan desain apa yang paling efektif dan apa buktinya?',
      'Bagian mana yang masih lemah jika dibandingkan dengan brief?',
      'Keterampilan apa yang perlu dilatih pada proyek berikutnya?'
    ]
  });

  const buildOfflineTutorial = () => [
    { title: 'Analisis brief dan keluaran', description: 'Tandai tujuan, audiens, pesan, media, ukuran, format file, tenggat, dan batasan proyek. Susun daftar keluaran agar pekerjaan tidak melebar.' },
    { title: 'Riset referensi terarah', description: 'Kumpulkan 6 sampai 10 referensi yang relevan. Catat pola warna, tipografi, komposisi, gaya gambar, dan alasan setiap referensi dipilih.' },
    { title: 'Pembuatan konsep dan sketsa', description: 'Buat minimal tiga alternatif sketsa. Gunakan grid sederhana dan tentukan hierarki informasi sebelum masuk ke perangkat lunak.' },
    { title: 'Persiapan dokumen kerja', description: 'Atur ukuran artboard sesuai media. Gunakan RGB untuk layar atau CMYK untuk cetak. Buat struktur folder Assets, Source, Export, dan Documentation.' },
    { title: 'Eksekusi desain', description: 'Bangun elemen dari umum ke khusus. Gunakan layer bernama jelas, alignment konsisten, margin aman, serta style teks yang dapat digunakan ulang.' },
    { title: 'Quality control', description: 'Periksa ejaan, resolusi, kontras, keterbacaan, lisensi aset, bleed untuk cetak, dan konsistensi antarhalaman atau antarmedia.' },
    { title: 'Ekspor dan dokumentasi', description: 'Simpan master file. Ekspor sesuai kebutuhan, misalnya PDF Print, PNG, JPG, MP4, atau format lain. Gunakan pola nama Kelas_Nama_Proyek_Versi.' },
    { title: 'Presentasi dan revisi', description: 'Jelaskan masalah, proses, konsep, keputusan visual, dan hasil. Catat masukan yang terukur lalu buat revisi final.' }
  ];

  const buildOfflineRpp = () => [
    { tahap: '1. Memahami', elemen: 'Mindful Learning', aktivitas: `Peserta didik mengamati contoh terkait ${formData.materi}, menandai masalah, menghubungkan pengetahuan awal, dan merumuskan pertanyaan belajar.`, waktu: '20 Menit' },
    { tahap: '2. Mengaplikasi', elemen: 'Meaningful Learning', aktivitas: `Peserta didik mengerjakan proyek ${formData.materi} melalui analisis brief, riset, sketsa, produksi, dan quality control dengan pembagian peran yang jelas.`, waktu: 'Sesuai alokasi praktik' },
    { tahap: '3. Merefleksi', elemen: 'Joyful Learning', aktivitas: 'Peserta didik melakukan gallery walk, memberi umpan balik berbasis rubrik, mempresentasikan alasan desain, dan menetapkan target perbaikan.', waktu: '25 Menit' }
  ];

  const buildOfflineLkpd = () => ({
    title: `LKPD Proyek: ${formData.materi}`,
    time: formData.alokasi || '90 Menit',
    objectives: [
      `Menganalisis kebutuhan proyek ${formData.materi}.`,
      'Menerapkan proses desain secara sistematis dan sesuai prosedur.',
      'Mengevaluasi hasil menggunakan indikator konsep dan teknis.'
    ],
    activities: [
      { section: 'A. Bedah Masalah', instruction: 'Baca brief. Tuliskan masalah, audiens, pesan, media, dan batasan proyek.', questions: ['Apa masalah utama yang harus diselesaikan?', 'Siapa target audiensnya?', 'Apa ukuran keberhasilan karya?'], isSketchArea: false, isChecklist: false },
      { section: 'B. Pengembangan Ide', instruction: 'Buat peta ide dan pilih satu arah konsep yang paling kuat.', questions: ['Tuliskan tiga kata kunci konsep.', 'Jelaskan alasan pemilihan gaya visual.'], isSketchArea: false, isChecklist: false },
      { section: 'C. Sketsa Kasar', instruction: 'Buat minimal tiga alternatif komposisi sebelum memilih desain final.', questions: [], isSketchArea: true, isChecklist: false },
      { section: 'D. Quality Control', instruction: 'Periksa hasil sebelum diserahkan.', questions: ['Ukuran dan format file sudah benar', 'Tipografi terbaca', 'Warna dan gambar konsisten', 'Tidak ada salah eja', 'File sumber dan ekspor tersimpan rapi'], isSketchArea: false, isChecklist: true },
      { section: 'E. Refleksi', instruction: 'Jawab berdasarkan proses yang telah dilakukan.', questions: ['Apa kekuatan utama karya Anda?', 'Bagian apa yang perlu diperbaiki?', 'Apa keterampilan baru yang Anda kuasai?'], isSketchArea: false, isChecklist: false }
    ]
  });

  const buildOfflineMoodboard = () => {
    const title = (formData.materi || 'DKV Project').slice(0, 48).replace(/[&<>"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700" viewBox="0 0 1200 700"><defs><linearGradient id="g" x1="0" x2="1"><stop stop-color="#312e81"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="1200" height="700" fill="#f8fafc"/><rect x="40" y="40" width="1120" height="620" rx="32" fill="url(#g)"/><circle cx="980" cy="150" r="110" fill="#fbbf24" opacity=".9"/><rect x="90" y="110" width="500" height="320" rx="24" fill="#ffffff" opacity=".12"/><rect x="650" y="330" width="400" height="230" rx="24" fill="#ffffff" opacity=".16"/><text x="100" y="510" fill="#ffffff" font-family="Arial, sans-serif" font-size="48" font-weight="700">${title}</text><text x="100" y="565" fill="#ddd6fe" font-family="Arial, sans-serif" font-size="24">Moodboard konsep lokal • DKV Teacher Planner</text></svg>`;
    return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  };

  const getDayName = (dateStr) => {
    const date = new Date(dateStr);
    const options: Intl.DateTimeFormatOptions = { weekday: 'long' };
    return new Intl.DateTimeFormat('id-ID', options).format(date);
  };

  const calculateAgenda = (dateStr) => {
    const date = new Date(dateStr);
    const dayName = getDayName(dateStr);
    const scheduleToday = teacherSchedule[dayName] || [];
    const semesterStart = new Date(`${semesterStartDate}T00:00:00`);
    const diffTime = date.getTime() - semesterStart.getTime();
    const diffWeeks = Math.max(1, Math.floor(diffTime / (1000 * 60 * 60 * 24 * 7)) + 1);
    const isHoliday = false; 
    
    if (scheduleToday.length === 0) {
        setDailyAgenda({ isHoliday: false, isFree: true, week: diffWeeks, items: [] });
        return;
    }

    if (isHoliday) {
        setDailyAgenda({ isHoliday: true, isFree: false, week: diffWeeks, items: [] });
        return;
    }

    const agendaItems = scheduleToday.map(item => {
        const mapelData = cpDatabase[item.mapel];
        let defaultTopic = "Evaluasi / Cadangan";
        let availableTopics = [];
        
        if (mapelData) {
            availableTopics = mapelData.topics;
            const topicIndex = Math.min(Math.floor((diffWeeks - 1) / 2), mapelData.topics.length - 1); 
            if (topicIndex >= 0) {
                defaultTopic = mapelData.topics[topicIndex].title;
            }
        }

        return {
            ...item,
            selectedTopic: defaultTopic,
            availableTopics: availableTopics,
            week: diffWeeks
        };
    });

    setDailyAgenda({ isHoliday: false, isFree: false, week: diffWeeks, items: agendaItems });
  };

  useEffect(() => {
    calculateAgenda(selectedDate);
    const dateObj = new Date(selectedDate);
    const month = dateObj.getMonth();
    const autoSemester = month >= 6 ? "Ganjil" : "Genap";
    setFormData(prev => ({ ...prev, semester: autoSemester }));
  }, [selectedDate, semesterStartDate]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    if (name === "jenjang") {
        const isSMK = value === "SMK";
        const newMapelList = getMapelList(value, "Semester 1");
        const defaultMapel = newMapelList[0] || "";
        const defaultMateri = isSMK ? "" : (univDatabase[defaultMapel]?.[0] || "");
        setFormData(prev => ({ 
            ...prev, jenjang: value, univSemester: "Semester 1", 
            mapel: defaultMapel,
            kelas: isSMK ? "X" : "Mahasiswa",
            alokasi: isSMK ? "12 JP" : "3 SKS",
            materi: defaultMateri,
            sarana: getSaranaByTopicAndModel(defaultMapel, defaultMateri, prev.modelBelajar)
        }));
    } else if (name === "univSemester") {
        const newMapelList = getMapelList(formData.jenjang, value);
        const defaultMapel = newMapelList[0] || "";
        const defaultMateri = univDatabase[defaultMapel]?.[0] || "";
        setFormData(prev => ({ 
            ...prev, univSemester: value, mapel: defaultMapel, 
            materi: defaultMateri,
            sarana: getSaranaByTopicAndModel(defaultMapel, defaultMateri, prev.modelBelajar)
        }));
    } else if (name === "mapel") {
       const isSMK = formData.jenjang === "SMK";
       const kelasVal = isSMK ? curriculumData.SMK[value]?.kelas : "Mahasiswa";
       const alokasiVal = isSMK ? curriculumData.SMK[value]?.alokasi : "3 SKS";
       const defaultMateri = isSMK ? "" : (univDatabase[value]?.[0] || "");
       setFormData(prev => ({ 
           ...prev, mapel: value, kelas: kelasVal, alokasi: alokasiVal,
           materi: defaultMateri,
           sarana: getSaranaByTopicAndModel(value, defaultMateri, prev.modelBelajar)
       }));
    } else if (name === "modelBelajar" || name === "materi") {
        setFormData(prev => ({
            ...prev, [name]: value,
            sarana: getSaranaByTopicAndModel(prev.mapel, name === "materi" ? value : prev.materi, name === "modelBelajar" ? value : prev.modelBelajar)
        }));
    } else {
       setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleAgendaTopicChange = (idx, newTopic) => {
      setDailyAgenda(prev => {
          const newItems = [...prev.items];
          newItems[idx] = { ...newItems[idx], selectedTopic: newTopic };
          return { ...prev, items: newItems };
      });
  };

  const handleReset = () => {
      setFormData(initialFormData);
      setStep(1); setLkpdData(null); setAiError("");
      localStorage.removeItem(STORAGE_KEY);
      setSaveStatus('Data direset');
      window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const generateAIProject = async () => {
    setIsLoading(true); setAiError("");
    try {
      const isTeori = formData.modelBelajar === "Direct Instruction (Teori & Konsep)";
      const scope = isTeori ? "topik materi teoritis analitis" : "ide proyek desain nyata (praktik)";
      
      const prompt = `Berikan 1 ${scope} yang SANGAT KREATIF, unik, dan bervariasi untuk tingkat ${formData.jenjang} mata pelajaran/kuliah ${formData.mapel}. 
      PENTING: JANGAN gunakan tema industri kopi/kafe/F&B standar. Gunakan tema industri masa kini (cth: kampanye lingkungan, branding startup teknologi AI, festival budaya, event e-sports, kesehatan mental, dll).
      Balas HANYA dengan JSON murni: {"title":"Judul Singkat Menarik","sarana":"Alat utama"}`;

      const text = await fetchGeminiText(prompt);
      const json = safeJsonParse(text);
      if (json && json.title) {
        setFormData(prev => ({ 
            ...prev, 
            materi: extractString(json.title), 
            sarana: getSaranaByTopicAndModel(prev.mapel, extractString(json.title), prev.modelBelajar) 
        }));
      } else throw new Error("JSON format fail");
    } catch (e) {
      const title = getOfflineProject();
      setFormData(prev => ({ ...prev, materi: title, sarana: getSaranaByTopicAndModel(prev.mapel, title, prev.modelBelajar) }));
      useOfflineNotice();
    } finally { setIsLoading(false); }
  };

  const generateAIBrief = async () => {
    if (!formData.materi) return; setIsLoading(true); setAiError("");
    try {
      const isTeori = formData.modelBelajar === "Direct Instruction (Teori & Konsep)";
      const prompt = isTeori 
        ? `Buatkan Penjelasan Konsep/Latar Belakang Materi yang SANGAT DETAIL (3 paragraf) untuk topik: '${formData.materi}' (Jenjang ${formData.jenjang}).
          Jelaskan teori fundamentalnya, studi kasus atau aplikasinya di industri nyata saat ini, dan tantangan yang sering dihadapi. Gunakan gaya bahasa yang jelas, informatif, dan praktis.
          Balas HANYA JSON murni: {"brief":"[Teks Paragraf Panjang]"}`
        : `Buatkan Skenario/Brief Klien yang SANGAT DETAIL (3 paragraf panjang) untuk proyek desain: '${formData.materi}' (Tingkat ${formData.jenjang}).
          Paragraf 1: Jelaskan profil klien (perusahaan/organisasi unik) dan latar belakang masalah komunikasi yang mereka hadapi.
          Paragraf 2: Jelaskan tujuan desain, target audiens yang sangat spesifik, dan pesan naratif (storytelling) yang harus diangkat.
          Paragraf 3: Jelaskan kriteria visual yang diharapkan (mood, warna, gaya) dan batasan proyek.
          Gunakan bahasa simulasi proyek nyata yang jelas dan informatif. Balas HANYA JSON murni: {"brief":"[Teks Paragraf Panjang]"}`;
          
      const text = await fetchGeminiText(prompt);
      const json = safeJsonParse(text);
      if (json && json.brief) {
          setFormData(prev => ({ ...prev, briefScenario: extractString(json.brief) }));
      }
    } catch (e) {
      setFormData(prev => ({ ...prev, briefScenario: buildOfflineBrief(prev.materi) }));
      useOfflineNotice();
    } finally { setIsLoading(false); }
  };

  const generateAIVisual = async () => {
    if (!formData.materi) return; setIsImageLoading(true); setAiError("");
    try {
      const isTeori = formData.modelBelajar === "Direct Instruction (Teori & Konsep)";
      const prompt = isTeori 
          ? `Educational diagram explaining: ${formData.materi}. Clean minimalist design.` 
          : `Moodboard visual inspiration for: ${formData.materi}. Cinematic lighting, professional design portfolio.`;

      const generatedImage = await fetchGeminiImage(prompt);
      if (generatedImage) {
          setFormData(prev => ({ ...prev, moodboardImage: `data:${generatedImage.mimeType};base64,${generatedImage.base64}` }));
      }
    } catch (e) {
      setFormData(prev => ({ ...prev, moodboardImage: buildOfflineMoodboard() }));
      useOfflineNotice();
    } finally { setIsImageLoading(false); }
  };

  const generateAIDetails = async () => {
    if (!formData.materi) return; setIsLoading(true); setAiError("");
    try {
      const prompt = `Rubrik penilaian (skala 4) dan pemantik untuk topik: ${formData.materi} (${formData.jenjang}). Balas HANYA JSON: {"pemantik":["tanya 1","tanya 2"],"rubric":{"concept":"Kriteria Konsep","technical":"Kriteria Teknis"}}`;
      const text = await fetchGeminiText(prompt);
      const json = safeJsonParse(text);
      if (json) {
        setFormData(prev => ({ 
            ...prev, 
            pemantik: Array.isArray(json.pemantik) ? json.pemantik.map(p => extractString(p)) : [], 
            customRubric: json.rubric ? { concept: extractString(json.rubric.concept), technical: extractString(json.rubric.technical) } : null 
        }));
      }
    } catch (e) {
      const local = buildOfflineRubric();
      setFormData(prev => ({ ...prev, pemantik: local.pemantik, customRubric: local.rubric }));
      useOfflineNotice();
    } finally { setIsLoading(false); }
  };

  const generateAIStrategies = async () => {
    if (!formData.materi) return; setIsLoading(true); setAiError("");
    try {
      const prompt = `Strategi ajar kreatif untuk topik: ${formData.materi} (${formData.jenjang}). Balas HANYA JSON: {"enrichment":"Teks pengayaan","remedial":"Teks remedial","reflection":["Refleksi 1","Refleksi 2"]}`;
      const text = await fetchGeminiText(prompt);
      const json = safeJsonParse(text);
      if (json) {
        setFormData(prev => ({ 
            ...prev, 
            enrichment: extractString(json.enrichment), 
            remedial: extractString(json.remedial), 
            reflection: Array.isArray(json.reflection) ? json.reflection.map(r => extractString(r)) : []
        }));
      }
    } catch (e) {
      const local = buildOfflineStrategies();
      setFormData(prev => ({ ...prev, enrichment: local.enrichment, remedial: local.remedial, reflection: local.reflection }));
      useOfflineNotice();
    } finally { setIsLoading(false); }
  };

  const generateAITutorial = async () => {
    if (!formData.materi) return; setIsLoading(true); setAiError("");
    try {
      const isTeori = formData.modelBelajar === "Direct Instruction (Teori & Konsep)";
      const prompt = isTeori
        ? `Buatkan 6-8 Poin Kunci Materi mendalam untuk topik: '${formData.materi}'. Balas HANYA JSON tanpa markdown: {"steps":[{"title":"Nama Konsep","description":"Penjelasan mendalam"}]}`
        : `Buatkan Panduan Praktik (Step-by-Step) yang SANGAT DETAIL dan TEKNIS (berbasis Software) untuk proyek: '${formData.materi}'. Berikan 6-8 langkah. Jelaskan navigasi menu, shortcut, atau nilai parameter yang diubah. Balas HANYA JSON tanpa markdown: {"steps":[{"title":"Langkah 1: Nama Proses","description":"Instruksi teknis rinci"}]}`;
        
      const text = await fetchGeminiText(prompt);
      const json = safeJsonParse(text);
      if (json && Array.isArray(json.steps)) {
        setFormData(prev => ({ ...prev, tutorial: json.steps.map(s => ({ title: extractString(s.title), description: extractString(s.description) })) }));
      }
    } catch (e) {
      setFormData(prev => ({ ...prev, tutorial: buildOfflineTutorial() }));
      useOfflineNotice();
    } finally { setIsLoading(false); }
  };

  const generateAIDeepLearningRPP = async () => {
    if (!formData.materi) return; setIsLoading(true); setAiError("");
    try {
      const prompt = `Buatkan Rencana Pelaksanaan Pembelajaran (RPP) berbasis Pendekatan DEEP LEARNING (3 Elemen) yang aplikatif untuk materi: "${formData.materi}".
      1. Mindful Learning (Memahami): Konstruksi pemahaman awal/observasi.
      2. Meaningful Learning (Mengaplikasi): Penerapan pada konteks nyata/proyek.
      3. Joyful Learning (Merefleksi): Refleksi kritis dan presentasi.
      Output HANYA JSON tanpa markdown:
      {"rpp": [
        {"tahap": "1. Memahami (Understanding)", "elemen": "Mindful Learning", "aktivitas": "Deskripsi aktivitas siswa secara spesifik...", "waktu": "15 Menit"},
        {"tahap": "2. Mengaplikasi (Applying)", "elemen": "Meaningful Learning", "aktivitas": "Deskripsi aktivitas produksi/praktik...", "waktu": "90 Menit"},
        {"tahap": "3. Merefleksi (Reflecting)", "elemen": "Joyful Learning", "aktivitas": "Deskripsi aktivitas evaluasi/refleksi...", "waktu": "15 Menit"}
      ]}`;
      
      const text = await fetchGeminiText(prompt);
      const json = safeJsonParse(text);
      if (json && Array.isArray(json.rpp)) {
        const sanitizedRpp = json.rpp.map(r => ({
            tahap: extractString(r.tahap),
            elemen: extractString(r.elemen),
            aktivitas: extractString(r.aktivitas),
            waktu: extractString(r.waktu)
        }));
        setFormData(prev => ({ ...prev, deepLearningRPP: sanitizedRpp }));
      }
    } catch (e) {
      setFormData(prev => ({ ...prev, deepLearningRPP: buildOfflineRpp() }));
      useOfflineNotice();
    } finally { setIsLoading(false); }
  };

  const generateAILkpd = async () => {
    if (!formData.materi) return;
    setIsLkpdLoading(true); setAiError("");
    try {
        const prompt = `Struktur LKPD interaktif untuk topik: ${formData.materi} (${formData.jenjang}). Balas HANYA JSON: {"title":"Judul LKPD","time":"90 Menit","objectives":["Tujuan 1","Tujuan 2"],"activities":[{"section":"A. Judul","instruction":"Instruksi Soal","questions":["Pertanyaan 1"],"isSketchArea":false,"isChecklist":false}]}`;
        const text = await fetchGeminiText(prompt);
        const json = safeJsonParse(text);
        if (json && json.title) {
            setLkpdData({
                title: extractString(json.title),
                time: extractString(json.time),
                objectives: Array.isArray(json.objectives) ? json.objectives.map(o => extractString(o)) : [],
                activities: Array.isArray(json.activities) ? json.activities.map(a => ({
                    section: extractString(a.section),
                    instruction: extractString(a.instruction),
                    isSketchArea: a.isSketchArea || false,
                    isChecklist: a.isChecklist || false,
                    questions: Array.isArray(a.questions) ? a.questions.map(q => extractString(q)) : []
                })) : []
            });
        } else throw new Error("JSON error");
    } catch(e) {
      setLkpdData(buildOfflineLkpd());
      useOfflineNotice();
    } finally { setIsLkpdLoading(false); }
  };

  const generateFullContent = async () => {
    if (!formData.materi) { alert("Mohon generasikan ide topik terlebih dahulu."); return; }
    setIsFullLoading(true); setAiError("");
    
    try {
      await generateAIBrief();
      await new Promise(r => setTimeout(r, 500));
      await generateAIVisual();
      await new Promise(r => setTimeout(r, 500));
      await generateAIDetails();
      await new Promise(r => setTimeout(r, 500));
      await generateAIStrategies();
      await new Promise(r => setTimeout(r, 500));
      await generateAITutorial();
      await new Promise(r => setTimeout(r, 500));
      await generateAIDeepLearningRPP();
      await new Promise(r => setTimeout(r, 500));
      await generateAILkpd();
    } catch (e) { 
        setAiError("Pemrosesan massal terhenti sebagian akibat limit. Klik tombol kecil yang masih kosong."); 
    } finally { 
        setIsFullLoading(false); 
    }
  };

  const handleDownloadPDF = async () => {
    const element = printRef.current;
    const safeTopic = formData.materi ? formData.materi.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'untitled';
    const safeMapel = formData.mapel ? formData.mapel.replace(/\s+/g, '_') : 'mapel';
    const safeModel = formData.modelBelajar ? formData.modelBelajar.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'model';
    
    const opt = {
      margin: [10, 15, 10, 15], 
      filename: `${formData.jenjang}_${previewMode}_${safeMapel}_${safeModel}_${safeTopic}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };
    if (!element) return;
    setIsPdfGenerating(true);
    const { default: html2pdf } = await import('html2pdf.js');
    html2pdf().set(opt).from(element).save()
      .then(() => setIsPdfGenerating(false))
      .catch(() => { setIsPdfGenerating(false); window.print(); });
  };

  const saveBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadDocx = async () => {
    const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType } = await import('docx');
    const safeTopic = formData.materi ? formData.materi.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'untitled';
    const safeMapel = formData.mapel ? formData.mapel.replace(/\s+/g, '_') : 'mapel';
    const rows = [
      ['Pengampu', formData.guru],
      ['Mata Pelajaran', formData.mapel],
      ['Jenjang / Kelas', `${formData.jenjang} / ${formData.kelas}`],
      ['Semester', formData.jenjang === 'SMK' ? formData.semester : formData.univSemester],
      ['Alokasi Waktu', formData.alokasi],
      ['Model Pembelajaran', formData.modelBelajar],
      ['Materi', formData.materi],
    ];

    const children = [
      new Paragraph({ text: 'SMK QUEEN AL-FALAH', heading: HeadingLevel.TITLE, alignment: 'center' }),
      new Paragraph({ text: previewMode === 'modul' ? 'MODUL AJAR' : 'LEMBAR KERJA PESERTA DIDIK', heading: HeadingLevel.HEADING_1, alignment: 'center' }),
      new Paragraph({ text: `Tahun Ajaran 2026/2027`, alignment: 'center' }),
      new Paragraph({ text: '' }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: rows.map(([label, value]) => new TableRow({ children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: label, bold: true })] })] }),
          new TableCell({ children: [new Paragraph(String(value || '-'))] }),
        ] }))
      }),
      new Paragraph({ text: '' }),
    ];

    if (previewMode === 'lkpd' && lkpdData) {
      children.push(new Paragraph({ text: lkpdData.title || 'LKPD', heading: HeadingLevel.HEADING_1 }));
      children.push(new Paragraph({ text: `Waktu: ${lkpdData.time || '90 Menit'}` }));
      children.push(new Paragraph({ text: 'Tujuan Pembelajaran', heading: HeadingLevel.HEADING_2 }));
      (lkpdData.objectives || []).forEach(item => children.push(new Paragraph({ text: safeRender(item), bullet: { level: 0 } })));
      (lkpdData.activities || []).forEach(activity => {
        children.push(new Paragraph({ text: safeRender(activity.section), heading: HeadingLevel.HEADING_2 }));
        children.push(new Paragraph({ text: safeRender(activity.instruction) }));
        (activity.questions || []).forEach((q, i) => children.push(new Paragraph({ text: `${i + 1}. ${safeRender(q)}` })));
      });
    } else {
      children.push(new Paragraph({ text: 'Capaian Pembelajaran', heading: HeadingLevel.HEADING_1 }));
      children.push(new Paragraph(getCP(formData.mapel)));
      children.push(new Paragraph({ text: 'Skenario / Brief Pembelajaran', heading: HeadingLevel.HEADING_1 }));
      children.push(new Paragraph(formData.briefScenario || '-'));
      children.push(new Paragraph({ text: 'Pertanyaan Pemantik', heading: HeadingLevel.HEADING_1 }));
      (formData.pemantik || []).forEach(item => children.push(new Paragraph({ text: safeRender(item), bullet: { level: 0 } })));
      children.push(new Paragraph({ text: 'Langkah Pembelajaran', heading: HeadingLevel.HEADING_1 }));
      (formData.deepLearningRPP || []).forEach(item => {
        children.push(new Paragraph({ children: [new TextRun({ text: `${safeRender(item.tahap)} | ${safeRender(item.elemen)} | ${safeRender(item.waktu)}`, bold: true })] }));
        children.push(new Paragraph(safeRender(item.aktivitas)));
      });
      children.push(new Paragraph({ text: 'Panduan Teknis', heading: HeadingLevel.HEADING_1 }));
      (formData.tutorial || []).forEach((item, i) => {
        children.push(new Paragraph({ children: [new TextRun({ text: `${i + 1}. ${safeRender(item.title)}`, bold: true })] }));
        children.push(new Paragraph(safeRender(item.description)));
      });
    }

    const doc = new Document({ sections: [{ properties: {}, children }] });
    const blob = await Packer.toBlob(doc);
    saveBlob(blob, `${formData.jenjang}_${previewMode}_${safeMapel}_${safeTopic}.docx`);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ version: 2, formData, lkpdData, selectedDate, semesterStartDate }, null, 2)], { type: 'application/json' });
    saveBlob(blob, `dkv_teacher_planner_${getLocalDateInputValue()}.json`);
  };

  const handleImportJson = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.formData) setFormData(prev => ({ ...prev, ...parsed.formData }));
      if (parsed.lkpdData) setLkpdData(parsed.lkpdData);
      if (parsed.selectedDate) setSelectedDate(parsed.selectedDate);
      if (parsed.semesterStartDate) setSemesterStartDate(parsed.semesterStartDate);
      setSaveStatus('Data JSON berhasil dimuat');
    } catch (_) {
      setAiError('File JSON tidak valid.');
    } finally {
      event.target.value = '';
    }
  };

  const getCP = (mapel) => {
    if(formData.jenjang !== "SMK") return `Mahasiswa mampu menguasai kompetensi utama terkait ${mapel} sesuai standar capaian pembelajaran lulusan jenjang ${formData.jenjang}.`;
    return cpDatabase[mapel]?.desc || "Capaian pembelajaran disesuaikan.";
  };
  const getPhase = (mapel) => formData.jenjang === "SMK" ? (cpDatabase[mapel]?.phase || "F") : "KKNI Level " + (formData.jenjang === 'S1' ? '6' : formData.jenjang === 'S2' ? '8' : '9');

  // Komponen Helper untuk render fungsi
  const renderPlanningTab = () => (
    <div className="max-w-6xl mx-auto p-6">
        <div className="bg-white rounded-xl shadow-lg border border-indigo-100 overflow-hidden">
            <div className="bg-indigo-900 p-6 text-white flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold flex items-center gap-2"><CalendarDays /> Perencanaan Mengajar</h2>
                    <p className="text-indigo-200 text-sm mt-1">Sinkronisasi Prota, Promes, dan Kalender Pendidikan</p>
                </div>
            </div>
            <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1 space-y-6">
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                        <label className="block text-sm font-bold text-slate-700 mb-2">Pilih Tanggal Mengajar:</label>
                        <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="w-full p-3 rounded border border-slate-300 focus:ring-2 focus:ring-indigo-500 shadow-sm" />
                        <label className="block text-xs font-bold text-slate-600 mt-4 mb-1">Awal Semester Efektif</label>
                        <input type="date" value={semesterStartDate} onChange={(e) => setSemesterStartDate(e.target.value)} className="w-full p-2 rounded border border-slate-300 focus:ring-2 focus:ring-indigo-500 shadow-sm" />
                        <div className="mt-4 flex items-center gap-2 text-sm text-slate-600"><Clock size={16} /><span>Minggu Efektif ke: <strong>{dailyAgenda?.week || 1}</strong></span></div>
                    </div>
                </div>
                <div className="lg:col-span-2">
                    <h3 className="text-xl font-bold text-slate-800 mb-4">Agenda: {new Date(selectedDate).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
                    {dailyAgenda?.isHoliday ? (
                        <div className="bg-red-50 border-l-4 border-red-500 p-6 rounded text-center"><h4 className="text-red-700 font-bold">Hari Libur</h4></div>
                    ) : dailyAgenda?.isFree ? (
                        <div className="bg-emerald-50 border-l-4 border-emerald-500 p-6 rounded text-center"><h4 className="text-emerald-700 font-bold">Tidak Ada Jadwal</h4></div>
                    ) : (
                        <div className="space-y-4">
                            {dailyAgenda?.items.map((item, idx) => (
                                <div key={idx} className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                                    <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-indigo-500"></div>
                                    <div className="flex justify-between items-start pl-3">
                                        <div>
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className="bg-indigo-100 text-indigo-800 text-xs font-bold px-2 py-0.5 rounded uppercase">{item.kelas}</span>
                                                <span className="text-slate-500 text-xs flex items-center gap-1"><Clock size={12}/> {item.jam}</span>
                                            </div>
                                            <h4 className="font-bold text-lg text-slate-800">{item.mapel}</h4>
                                            <div className="mt-2 text-sm text-slate-600 bg-slate-50 p-2 rounded border border-slate-100 mr-4">
                                                <span className="font-semibold text-indigo-700 block text-xs uppercase mb-1">Materi Hari Ini (Minggu ke-{item.week}):</span>
                                                <select 
                                                    className="w-full bg-white border border-slate-300 text-slate-900 text-sm rounded focus:ring-indigo-500 focus:border-indigo-500 block p-1.5"
                                                    value={item.selectedTopic}
                                                    onChange={(e) => handleAgendaTopicChange(idx, e.target.value)}
                                                >
                                                    {item.availableTopics.map((topic) => (
                                                        <option key={topic.title || topic} value={topic.title || topic}>{topic.title || topic}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                    <button 
                                        onClick={() => {
                                            const defaultModel = "Project Based Learning (PjBL)";
                                            setFormData(prev => ({
                                                ...prev,
                                                jenjang: "SMK",
                                                mapel: item.mapel,
                                                kelas: item.kelas.split(' ')[0],
                                                materi: item.selectedTopic,
                                                alokasi: `${item.jp} JP`,
                                                modelBelajar: defaultModel,
                                                sarana: getSaranaByTopicAndModel(item.mapel, item.selectedTopic, defaultModel),
                                                semester: new Date(selectedDate).getMonth() >= 6 ? "Ganjil" : "Genap"
                                            }));
                                            setActiveTab('modul');
                                            setStep(1); 
                                            window.scrollTo({ top: 0, behavior: 'smooth' });
                                        }}
                                        className="mt-3 w-full text-xs bg-indigo-600 text-white py-2 rounded hover:bg-indigo-700 transition-colors flex items-center justify-center gap-1 font-bold shadow-sm"
                                    >
                                        <Zap size={12}/> Buat Modul Ajar untuk Jam Ini
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    </div>
  );

  const renderGeneratorTab = () => (
    <div className="max-w-6xl mx-auto">
      {step === 1 ? (
        <div className="max-w-4xl mx-auto bg-white p-8 rounded-xl shadow-lg border border-slate-200 relative">
          <button onClick={handleReset} className="absolute top-8 right-8 text-slate-400 hover:text-red-500 transition flex items-center gap-1 text-xs font-bold border border-slate-200 px-2 py-1 rounded bg-slate-50" title="Reset Data">
            <RotateCcw size={12}/> Reset 
          </button>

          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Konfigurasi Modul Ajar + LKPD ✨</h2>
            <p className="text-slate-500">Mendukung penyusunan materi berbasis Industri (SMK) dan Akademik (S1/S2/S3).</p>
            {aiError && <div className="mt-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm border border-red-100 flex items-center justify-center gap-2 max-w-xl mx-auto font-medium"><AlertCircle size={16}/> {aiError}</div>}
          </div>

          <div className="flex justify-center mb-8">
            <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                {['SMK', 'S1', 'S2', 'S3'].map(lvl => (
                    <button key={lvl} name="jenjang" value={lvl} onClick={() => handleInputChange({target:{name:'jenjang', value:lvl}})}
                        className={`px-6 py-2 rounded-md text-sm font-bold transition-all ${formData.jenjang === lvl ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-200'}`}>
                        {lvl}
                    </button>
                ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Nama Pengajar/Dosen</span>
                <input type="text" name="guru" value={formData.guru} onChange={handleInputChange} className="mt-1 block w-full rounded-md border-slate-300 shadow-sm p-2 border" />
              </label>

              {formData.jenjang !== "SMK" && (
                <label className="block">
                    <span className="text-sm font-semibold text-slate-700">Semester Perkuliahan</span>
                    <select name="univSemester" value={formData.univSemester} onChange={handleInputChange} className="mt-1 block w-full rounded-md border-slate-300 shadow-sm p-2 border bg-indigo-50">
                        {Object.keys(curriculumData[formData.jenjang]).map(sem => <option key={sem} value={sem}>{sem}</option>)}
                    </select>
                </label>
              )}
              
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">{formData.jenjang === "SMK" ? "Mata Pelajaran" : "Mata Kuliah"}</span>
                <select name="mapel" value={formData.mapel} onChange={handleInputChange} className="mt-1 block w-full rounded-md border-slate-300 shadow-sm p-2 border">
                  {getMapelList(formData.jenjang, formData.univSemester).map(key => {
                      const val = formData.jenjang === "SMK" ? key : key;
                      return <option key={val} value={val}>{val}</option>
                  })}
                </select>
              </label>

              <div className="block bg-slate-50 p-4 rounded-xl border border-slate-200">
                <span className="text-sm font-semibold text-slate-700 flex justify-between mb-2">Topik / Judul Materi
                  <button onClick={generateAIProject} disabled={isLoading || isFullLoading} className="text-xs bg-indigo-600 text-white px-3 py-1 rounded flex items-center gap-1 hover:bg-indigo-700 transition disabled:bg-indigo-300 shadow-sm">{isLoading ? <Loader size={12} className="animate-spin"/> : <Sparkles size={12}/>} Ide AI</button>
                </span>
                <input type="text" name="materi" value={formData.materi} onChange={handleInputChange} list="materi-options" className="block w-full rounded-md border-slate-300 shadow-sm p-2 border mb-3 font-medium text-indigo-900" placeholder="Contoh: Perancangan Identitas Visual..." />
                
                {formData.jenjang !== "SMK" && curriculumData[formData.jenjang][formData.univSemester] && (
                  <datalist id="materi-options">
                    {/* Menggunakan daftar mata kuliah sebagai saran dasar */}
                    {curriculumData[formData.jenjang][formData.univSemester].map(topic => <option key={topic} value={topic} />)}
                  </datalist>
                )}
                
                {formData.materi && (
                  <div className="pt-3 border-t border-slate-200">
                      <button onClick={generateFullContent} disabled={isFullLoading} className="w-full bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold py-3 px-4 rounded-lg shadow-md flex justify-center items-center gap-2 text-sm mb-3 hover:shadow-lg transition transform hover:-translate-y-0.5 disabled:opacity-50 disabled:transform-none">
                        {isFullLoading ? <Loader size={16} className="animate-spin" /> : <Zap size={16} />} {isFullLoading ? "Memproses Otomatisasi AI..." : "✨ Generate Modul & LKPD Lengkap"}
                      </button>
                      
                      <div className="grid grid-cols-2 gap-2 mb-3">
                        <button onClick={generateAIBrief} disabled={isLoading || isFullLoading} className="text-xs bg-white border border-slate-300 px-2 py-1.5 rounded hover:bg-slate-50 disabled:opacity-50 font-medium">Generate Skenario/Brief</button>
                        <button onClick={generateAILkpd} disabled={isLkpdLoading || isFullLoading} className="text-xs bg-white border border-slate-300 px-2 py-1.5 rounded hover:bg-slate-50 flex justify-center items-center gap-1 disabled:opacity-50 font-medium">
                            {isLkpdLoading ? <Loader size={10} className="animate-spin"/> : <ClipboardList size={10}/>} Generate LKPD
                        </button>
                      </div>
                      
                      <textarea name="briefScenario" value={formData.briefScenario} onChange={handleInputChange} className="w-full text-xs p-3 mt-1 rounded-md border border-slate-300 h-auto min-h-[6rem] max-h-48 overflow-y-auto focus:ring-2 focus:ring-indigo-500 leading-relaxed text-slate-700" placeholder="Skenario brief proyek atau pengantar materi (bisa diedit)..." />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Kelas / Peserta</span>
                  <input type="text" value={formData.kelas} readOnly className="mt-1 block w-full rounded-md border bg-slate-100 p-2 text-slate-500" />
                </label>
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Periode</span>
                  <select name="semester" value={formData.semester} onChange={handleInputChange} className="mt-1 block w-full rounded-md border p-2">
                    <option value="Ganjil">Ganjil</option><option value="Genap">Genap</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Model Pembelajaran</span>
                <select name="modelBelajar" value={formData.modelBelajar} onChange={handleInputChange} className="mt-1 block w-full rounded-md border p-2">
                  {Object.keys(teachingModels).map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <p className="text-xs text-slate-500 mt-1">{teachingModels[formData.modelBelajar]?.desc}</p>
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Alokasi Waktu</span>
                <input type="text" name="alokasi" value={formData.alokasi} onChange={handleInputChange} className="mt-1 block w-full rounded-md border p-2" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-slate-700">Sarana & Prasarana</span>
                <textarea name="sarana" value={formData.sarana} onChange={handleInputChange} className="mt-1 block w-full rounded-md border p-2 h-20 text-sm leading-relaxed" />
              </label>
            </div>
          </div>

          <div className="mt-10 flex justify-end border-t border-slate-200 pt-6">
            <button onClick={() => setStep(2)} className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-8 rounded-lg flex items-center gap-2 shadow-lg transition transform hover:-translate-y-0.5">
              Pratinjau Dokumen Cetak <ChevronRight size={20} />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center bg-slate-200 min-h-screen py-8">
            <div className="w-full max-w-5xl flex justify-between items-center mb-6 print:hidden px-4">
                <button onClick={() => setStep(1)} className="px-5 py-2.5 bg-white text-slate-700 rounded-lg shadow-sm hover:bg-slate-50 transition font-medium text-sm border border-slate-200 flex items-center gap-2"><ChevronRight className="rotate-180" size={16}/> Edit Data</button>
                
                <div className="flex bg-white rounded-lg p-1.5 gap-1 shadow-sm border border-slate-200">
                    <button onClick={() => setPreviewMode('modul')} className={`px-6 py-2 rounded-md text-sm font-bold transition ${previewMode === 'modul' ? 'bg-indigo-100 text-indigo-800' : 'text-slate-600 hover:bg-slate-50'}`}>Modul / RPP</button>
                    <button onClick={() => setPreviewMode('lkpd')} className={`px-6 py-2 rounded-md text-sm font-bold transition ${previewMode === 'lkpd' ? 'bg-indigo-100 text-indigo-800' : 'text-slate-600 hover:bg-slate-50'}`}>LKPD Peserta Didik</button>
                </div>

                <div className="flex gap-2">
                    <button onClick={handleDownloadPDF} disabled={isPdfGenerating} className={`px-5 py-2.5 text-white rounded-lg flex items-center gap-2 transition font-medium text-sm shadow-md ${isPdfGenerating ? 'bg-red-400' : 'bg-red-600 hover:bg-red-700'}`}>
                        {isPdfGenerating ? <Loader size={16} className="animate-spin"/> : <Printer size={16}/>} Unduh PDF
                    </button>
                    <button onClick={handleDownloadDocx} className="px-5 py-2.5 bg-blue-600 text-white rounded-lg flex items-center gap-2 hover:bg-blue-700 transition font-medium text-sm shadow-md"><FileDown size={16}/> Word (Docx)</button>
                </div>
            </div>
            
            <div id="printable-area" className="bg-white shadow-2xl mx-auto p-12 max-w-[210mm] min-h-[297mm] text-slate-900 document-container" ref={printRef}>
                <style>{`
                    .document-container { font-family: 'Georgia', serif; line-height: 1.6; color: #1a202c; }
                    .sans-serif-section { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
                    h1, h2, h3, h4, h5 { color: #111827; }
                    .table-custom { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
                    .table-custom th, .table-custom td { border: 1px solid #374151; padding: 8px 12px; }
                    .table-custom th { background-color: #f3f4f6; text-align: left; font-weight: bold; }
                    @media print { 
                        body * { visibility: hidden; }
                        #printable-area, #printable-area * { visibility: visible; }
                        #printable-area { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none; padding: 20mm; font-size: 11pt; }
                        .break-inside-avoid { page-break-inside: avoid; } 
                        .export-hide { display: none !important; }
                    }
                `}</style>
                {previewMode === 'modul' ? <ModulPreviewContent /> : <LkpdPreviewContent />}
            </div>
        </div>
      )}
    </div>
  );

  const ModulPreviewContent = () => (
    <div className="leading-relaxed text-[10.5pt]">
      <div className="absolute top-0 right-0 bg-yellow-100 text-yellow-800 text-xs px-3 py-1 font-bold uppercase tracking-wider rounded-bl-lg border-b border-l border-yellow-300 export-hide flex items-center gap-1">
          <Feather size={12}/> Storytelling & Deep Learning
      </div>

      <div className="border-b-4 border-double border-slate-800 pb-6 mb-8 text-center">
        <h3 className="text-lg tracking-[0.2em] text-slate-600 font-bold uppercase sans-serif-section">
            {formData.jenjang === "SMK" ? "YAYASAN AL-MUTTAQIEN" : "FAKULTAS SENI DAN DESAIN"}
        </h3>
        <h1 className="text-4xl font-black tracking-widest text-slate-900 mt-2">
            {formData.jenjang === "SMK" ? "SMK QUEEN AL-FALAH" : "UNIVERSITAS KREATIF INDONESIA"}
        </h1>
        <div className="flex justify-center items-center gap-4 mt-3 text-xs font-bold text-slate-500 uppercase tracking-widest sans-serif-section">
            <span>Program Studi: Desain Komunikasi Visual ({formData.jenjang})</span>
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            <span>Tahun Akademik 2026/2027</span>
        </div>
      </div>
      
      <div className="mb-10 text-center">
        <div className="inline-block border-y-2 border-slate-900 py-3 px-10 mb-4 bg-slate-50">
            <h2 className="text-xl font-bold uppercase tracking-wide">DOKUMEN RENCANA PEMBELAJARAN: {safeRender(formData.mapel).toUpperCase()}</h2>
        </div>
        <p className="font-bold text-lg text-slate-700 italic font-serif">Materi Pokok: {safeRender(formData.materi)}</p>
      </div>

      <div className="mb-8 break-inside-avoid">
        <h3 className="font-bold text-lg mb-4 border-b-2 border-slate-800 pb-1 inline-block pr-8 uppercase tracking-wide sans-serif-section">A. Informasi Umum</h3>
        <div className="grid grid-cols-2 gap-x-12 gap-y-3 mb-6 bg-slate-50 p-6 rounded-lg border border-slate-200">
             <div className="flex"><span className="w-40 font-bold text-slate-500 uppercase text-xs tracking-wider self-center">Pengampu</span><span className="font-semibold">{safeRender(formData.guru)}</span></div>
             <div className="flex"><span className="w-40 font-bold text-slate-500 uppercase text-xs tracking-wider self-center">Jenjang / Kelas</span><span className="font-semibold">{formData.jenjang} / {safeRender(formData.kelas)}</span></div>
             <div className="flex"><span className="w-40 font-bold text-slate-500 uppercase text-xs tracking-wider self-center">Periode</span><span className="font-semibold">{formData.jenjang === "SMK" ? formData.semester : formData.univSemester}</span></div>
             <div className="flex"><span className="w-40 font-bold text-slate-500 uppercase text-xs tracking-wider self-center">Alokasi Waktu</span><span className="font-semibold">{safeRender(formData.alokasi)}</span></div>
        </div>
        <div className="mb-6 grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-6">
            <div>
                 <span className="font-bold block mb-2 text-indigo-900 uppercase text-xs tracking-wider border-b pb-1">Fokus Karakter / Soft Skill</span>
                 <ul className="list-none text-sm space-y-2">
                     <li className="flex gap-2"><CheckCircle size={14} className="mt-1 text-indigo-500 shrink-0"/><span><strong>Kritis:</strong> Menganalisis masalah desain.</span></li>
                     <li className="flex gap-2"><CheckCircle size={14} className="mt-1 text-indigo-500 shrink-0"/><span><strong>Kreatif:</strong> Inovasi solusi visual.</span></li>
                     <li className="flex gap-2"><CheckCircle size={14} className="mt-1 text-indigo-500 shrink-0"/><span><strong>Mandiri:</strong> Manajemen waktu proyek.</span></li>
                 </ul>
            </div>
            <div>
                 <span className="font-bold block mb-2 text-indigo-900 uppercase text-xs tracking-wider border-b pb-1">Kebutuhan Fasilitas & Media</span>
                 <p className="text-sm text-justify leading-relaxed">{safeRender(formData.sarana)}</p>
            </div>
        </div>
      </div>

      <div className="mb-8 break-inside-avoid">
        <h3 className="font-bold text-lg mb-4 border-b-2 border-slate-800 pb-1 inline-block pr-8 uppercase tracking-wide sans-serif-section">B. Komponen Pembelajaran</h3>
        
        <div className="mb-6">
            <h4 className="font-bold mb-2 text-slate-800">1. Objektif Pembelajaran</h4>
            <ul className="list-disc ml-6 space-y-1 text-justify">
                <li>Peserta didik mampu memahami konsep esensial dari <strong>{safeRender(formData.materi)}</strong> secara menyeluruh.</li>
                <li>Peserta didik mampu menerapkan instrumen yang relevan untuk merealisasikan gagasan visual.</li>
                <li>Peserta didik mampu mempertanggungjawabkan karya dalam konteks komunikasi visual profesional.</li>
            </ul>
        </div>

        <div className="grid grid-cols-1 gap-6 mb-6">
            {(formData.moodboardImage || formData.briefScenario) && (
                 <div className="border border-slate-300 p-6 rounded-xl bg-white shadow-sm break-inside-avoid">
                     <h5 className="font-bold text-sm mb-5 bg-slate-900 text-white px-4 py-1.5 uppercase tracking-widest rounded inline-block shadow-sm">Skenario / Brief Desain</h5>
                     <div className="flex flex-col md:flex-row gap-8 items-start">
                        {formData.moodboardImage && (
                            <div className="w-full md:w-5/12">
                                <img src={formData.moodboardImage} className="w-full h-auto object-contain rounded-lg shadow-md border border-slate-200 export-hide" alt="Visual Acuan" />
                                <p className="text-[10px] text-center text-slate-400 mt-2 italic">Referensi Moodboard Visual</p>
                            </div>
                        )}
                        <div className="w-full md:w-7/12">
                            <p className="text-slate-800 leading-loose text-[11pt] text-justify whitespace-pre-wrap first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:text-indigo-800">
                                {safeRender(formData.briefScenario) || 'Skenario studi difokuskan pada pengkajian masalah visual spesifik dan penyelesaiannya melalui praktik mendalam.'}
                            </p>
                        </div>
                     </div>
                 </div>
            )}
        </div>

        <div className="mb-6">
            <h4 className="font-bold mb-4 text-slate-800">3. Rencana Pelaksanaan Pembelajaran (Pendekatan Deep Learning)</h4>
            <p className="text-sm text-slate-600 mb-3 text-justify">Siklus proses belajar berkesinambungan yang dirancang agar siswa tidak hanya menghafal, melainkan memahami makna materi secara utuh dan menghubungkannya dengan kehidupan nyata.</p>
            
            {formData.deepLearningRPP && formData.deepLearningRPP.length > 0 ? (
                <div className="overflow-x-auto break-inside-avoid">
                    <table className="table-custom w-full text-sm">
                        <thead>
                            <tr>
                                <th className="w-1/4 text-center bg-indigo-50 text-indigo-900 border-indigo-200 py-3">Tahapan</th>
                                <th className="w-[15%] text-center bg-indigo-50 text-indigo-900 border-indigo-200 py-3">Elemen</th>
                                <th className="w-auto text-center bg-indigo-50 text-indigo-900 border-indigo-200 py-3">Aktivitas Pembelajaran Terpandu</th>
                                <th className="w-24 text-center bg-indigo-50 text-indigo-900 border-indigo-200 py-3">Waktu</th>
                            </tr>
                        </thead>
                        <tbody>
                            {formData.deepLearningRPP.map((r, i) => (
                                <tr key={i} className="hover:bg-slate-50 transition-colors">
                                    <td className="font-bold text-slate-800 bg-slate-50 px-4 py-3 align-top leading-snug">{safeRender(r.tahap)}</td>
                                    <td className="font-semibold text-indigo-700 text-center align-top py-3">{safeRender(r.elemen)}</td>
                                    <td className="text-justify leading-relaxed text-slate-700 px-4 py-3">{safeRender(r.aktivitas)}</td>
                                    <td className="text-center font-bold text-slate-600 align-top py-3">{safeRender(r.waktu)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="text-center p-6 border-2 border-dashed border-slate-300 rounded-lg text-slate-500 bg-slate-50 flex flex-col items-center justify-center">
                    <Loader size={24} className="mb-2 text-indigo-400 opacity-50" />
                    <p className="font-medium text-sm">RPP Deep Learning belum dihasilkan.</p>
                    <p className="text-xs mt-1 opacity-70">Klik "Generate Lengkap" untuk menyusun otomatisasi aktivitas kelas.</p>
                </div>
            )}
        </div>
      </div>

      <div className="mb-8 break-inside-avoid">
        <h3 className="font-bold text-lg mb-4 border-b-2 border-slate-800 pb-1 inline-block pr-8 uppercase tracking-wide sans-serif-section">C. Evaluasi & Penilaian</h3>
        {formData.customRubric && (
             <table className="table-custom w-full mt-4">
                 <thead>
                     <tr>
                         <th className="w-1/5">Kriteria</th>
                         <th className="w-1/4">Sangat Baik (4)</th>
                         <th className="w-1/4">Cukup Baik (3)</th>
                         <th className="w-1/4">Perlu Perbaikan (1-2)</th>
                     </tr>
                 </thead>
                 <tbody>
                     <tr>
                         <td className="font-bold align-top">Konsep/Ideasi</td>
                         <td className="align-top">Ide orisinal, menjawab brief dengan presisi, narasi kuat.</td>
                         <td className="align-top">Ide relevan, menjawab brief dengan baik.</td>
                         <td className="align-top text-slate-500">Konsep lemah, tidak nyambung dengan brief.</td>
                     </tr>
                     <tr>
                         <td className="font-bold align-top">Eksekusi Teknis</td>
                         <td className="align-top">{safeRender(formData.customRubric?.technical)}</td>
                         <td className="align-top">Kualitas visual sudah memenuhi standar dasar.</td>
                         <td className="align-top text-slate-500">Eksekusi kasar, banyak kesalahan.</td>
                     </tr>
                     <tr>
                         <td className="font-bold align-top">Sikap Profesional</td>
                         <td className="align-top">On-time delivery, file sangat terorganisir.</td>
                         <td className="align-top">Pengumpulan tepat waktu.</td>
                         <td className="align-top text-slate-500">Terlambat, manajemen file berantakan.</td>
                     </tr>
                 </tbody>
             </table>
        )}
      </div>

      {formData.tutorial && formData.tutorial.length > 0 && (
         <div className="mb-6 break-inside-avoid">
             <h3 className="font-bold text-lg mb-6 border-b-2 border-slate-800 pb-1 inline-block pr-8 uppercase tracking-wide sans-serif-section">D. Lampiran: Panduan Teknis Lengkap</h3>
             <div className="space-y-5">
                 {formData.tutorial.map((t, i) => (
                     <div key={i} className="flex gap-5 text-[10.5pt] bg-white p-5 rounded-xl border border-slate-200 shadow-sm break-inside-avoid">
                         <div className="w-10 h-10 rounded-full bg-indigo-900 text-white flex items-center justify-center font-bold shrink-0 text-lg">{i+1}</div>
                         <div className="flex-1">
                             <strong className="block text-slate-900 text-base mb-2">{safeRender(t.title)}</strong>
                             <p className="text-slate-700 text-justify leading-relaxed whitespace-pre-wrap">{safeRender(t.description)}</p>
                         </div>
                     </div>
                 ))}
             </div>
         </div>
      )}

      <div className="mt-20 flex justify-between px-12 text-sm font-medium break-inside-avoid">
        <div className="text-center w-64">
            <p className="text-slate-500 mb-1">Mengesahkan,</p>
            <p className="font-bold uppercase tracking-wide text-slate-800">{formData.jenjang === "SMK" ? "Kepala Sekolah" : "Ketua Program Studi"}</p>
            <div className="h-24"></div>
            <p className="font-bold underline text-slate-900">Dr. Desain Komunikasi, M.Sn</p>
            <p className="text-slate-500 text-xs">NIP. 19750101 200001 1 001</p>
        </div>
        <div className="text-center w-64">
            <p className="text-slate-500 mb-1">Kediri, {new Date().toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'})}</p>
            <p className="font-bold uppercase tracking-wide text-slate-800">{formData.jenjang === "SMK" ? "Guru Mata Pelajaran" : "Dosen Pengampu"}</p>
            <div className="h-24"></div>
            <p className="font-bold underline text-slate-900">{safeRender(formData.guru)}</p>
            <p className="text-slate-500 text-xs">NIP/NIY. -</p>
        </div>
      </div>
    </div>
  );

  const LkpdPreviewContent = () => {
    if (!lkpdData) return (
        <div className="text-center py-24">
            <h3 className="text-slate-400 font-bold text-2xl mb-2">LKPD Belum Dibuat</h3>
        </div>
    );

    return (
        <div className="font-sans text-slate-800 leading-relaxed">
            <div className="border-2 border-slate-800 p-6 mb-8 rounded-xl relative overflow-hidden">
                 <div className="absolute top-0 right-0 w-32 h-32 bg-slate-100 rounded-bl-full -mr-10 -mt-10 z-0"></div>
                 <div className="grid grid-cols-[auto_1fr] gap-6 items-center mb-6 border-b-2 border-slate-200 pb-6 relative z-10">
                     <div className="w-24 h-24 bg-indigo-900 text-white flex flex-col items-center justify-center font-bold text-xs text-center rounded-lg shadow-md p-2">
                        <Monitor size={32} className="mb-1"/>
                        <span>DKV STUDIOS</span>
                     </div>
                     <div>
                         <h2 className="text-3xl font-black uppercase tracking-tight text-slate-900">Lembar Kerja Peserta Didik</h2>
                         <h3 className="text-xl font-medium text-slate-500">{safeRender(formData.mapel)}</h3>
                     </div>
                 </div>
                 
                 <div className="grid grid-cols-2 gap-x-12 gap-y-4 text-sm relative z-10 font-bold text-slate-600">
                     <div className="flex items-end gap-2"><span className="w-24">Nama:</span><div className="border-b-2 border-slate-400 flex-1 h-5"></div></div>
                     <div className="flex items-end gap-2"><span className="w-24">Kelas/NIM:</span><div className="border-b-2 border-slate-400 flex-1 h-5"></div></div>
                     <div className="flex items-end gap-2"><span className="w-24">Tanggal:</span><div className="border-b-2 border-slate-400 flex-1 h-5"></div></div>
                     <div className="flex items-end gap-2"><span className="w-24">Nilai:</span><div className="border-b-2 border-slate-400 flex-1 h-5"></div></div>
                 </div>
            </div>

            <div className="text-center mb-10">
                 <h1 className="text-3xl font-black text-indigo-900 mb-3 px-8 leading-tight">{safeRender(lkpdData.title)}</h1>
                 <div className="inline-flex items-center gap-2 bg-slate-800 text-white px-5 py-2 rounded-full text-sm font-bold shadow-lg">
                     <Clock size={16}/> <span>Waktu Pengerjaan: {safeRender(lkpdData.time) || "90 Menit"}</span>
                 </div>
            </div>

            <div className="mb-10 bg-gradient-to-r from-indigo-50 to-white p-6 rounded-2xl border border-indigo-100 shadow-sm">
                <h4 className="font-bold text-indigo-900 mb-3 flex items-center gap-2 text-lg"><Target className="text-indigo-600"/> Tujuan Pembelajaran</h4>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 ml-1">
                    {lkpdData.objectives && lkpdData.objectives.length > 0 ? lkpdData.objectives.map((obj, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2 shrink-0"></span>
                            {safeRender(obj)}
                        </li>
                    )) : <li>Memahami materi {safeRender(formData.materi)}</li>}
                </ul>
            </div>

            <div className="space-y-10">
                {lkpdData.activities && lkpdData.activities.map((activity, idx) => (
                    <div key={idx} className="break-inside-avoid relative pl-8">
                        <div className="absolute left-3 top-8 bottom-0 w-0.5 bg-slate-200"></div>
                        <div className="absolute left-0 top-0 w-7 h-7 bg-slate-800 text-white rounded-full flex items-center justify-center font-bold text-sm shadow-md border-2 border-white">
                            {String.fromCharCode(65 + idx)}
                        </div>

                        <h4 className="text-xl font-bold text-slate-900 mb-2">{safeRender(activity.section).replace(/^[A-Z]\.\s*/, '')}</h4>
                        <div className="bg-slate-100 p-4 rounded-lg border-l-4 border-slate-400 mb-6 text-sm text-slate-800 italic font-medium">
                            {safeRender(activity.instruction)}
                        </div>
                        
                        {activity.isSketchArea ? (
                            <div className="w-full h-80 border-2 border-slate-300 rounded-xl bg-white relative shadow-inner overflow-hidden flex items-center justify-center">
                                <span className="absolute top-4 left-4 text-xs font-bold text-slate-400 bg-slate-100 px-3 py-1 rounded border">AREA GAMBAR / SKETSA KASAR</span>
                                <PenTool size={64} className="text-slate-100"/>
                            </div>
                        ) : activity.isChecklist ? (
                             <div className="space-y-3">
                                 {activity.questions && activity.questions.map((q, i) => (
                                     <div key={i} className="flex items-center gap-4 p-3 rounded-lg border border-slate-200 bg-white">
                                         <div className="w-6 h-6 border-2 border-slate-300 rounded"></div>
                                         <span className="font-medium text-slate-700">{safeRender(q)}</span>
                                     </div>
                                 ))}
                             </div>
                        ) : (
                            <div className="space-y-6">
                                {activity.questions && activity.questions.map((q, i) => (
                                    <div key={i} className="bg-white">
                                        <p className="font-bold text-slate-800 mb-2">{i + 1}. {safeRender(q)}</p>
                                        <div className="w-full h-32 border-2 border-slate-200 rounded-lg bg-[linear-gradient(transparent_27px,#f1f5f9_28px)] bg-[length:100%_28px] pt-2 px-4"></div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
            </div>
            <div className="mt-16 text-center text-xs text-slate-400 font-bold uppercase tracking-widest">~ Selamat Mengerjakan ~</div>
        </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 font-sans pb-10">
      <div className="bg-indigo-900 text-white p-4 shadow-md sticky top-0 z-50 print:hidden">
        <div className="max-w-6xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3"><PenTool className="text-indigo-900 bg-white p-1 rounded-full" size={24} /><h1 className="text-xl font-bold">DKV Teacher Planner</h1></div>
          <div className="flex items-center gap-3">
            <span className="hidden xl:block text-xs text-indigo-200">{saveStatus}</span>
            <div className="hidden md:flex gap-1">
              <button onClick={handleExportJson} className="p-2 rounded-md bg-indigo-800 hover:bg-indigo-700" title="Ekspor data JSON"><Download size={16}/></button>
              <button onClick={() => importRef.current?.click()} className="p-2 rounded-md bg-indigo-800 hover:bg-indigo-700" title="Impor data JSON"><UploadCloud size={16}/></button>
              <input ref={importRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
            </div>
            <div className="flex bg-indigo-800 rounded-lg p-1 gap-1">
               <button onClick={() => setActiveTab('planning')} className={`px-4 py-1.5 rounded-md text-sm font-medium flex gap-2 transition ${activeTab === 'planning' ? 'bg-white text-indigo-900 shadow-sm' : 'text-indigo-300 hover:text-white'}`}><Calendar size={16} /> Jadwal Modul</button>
               <button onClick={() => setActiveTab('modul')} className={`px-4 py-1.5 rounded-md text-sm font-medium flex gap-2 transition ${activeTab === 'modul' ? 'bg-white text-indigo-900 shadow-sm' : 'text-indigo-300 hover:text-white'}`}><FileText size={16} /> Generator AI</button>
            </div>
          </div>
        </div>
      </div>

      <div className="pt-8 px-4 print:pt-0 print:px-0">
        {activeTab === 'planning' ? renderPlanningTab() : renderGeneratorTab()}
      </div>
    </div>
  );
};

export default App;