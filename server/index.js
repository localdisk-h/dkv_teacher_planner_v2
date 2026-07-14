import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { GoogleGenAI } from '@google/genai';

const app = express();
const port = Number(process.env.PORT || 8787);
const apiKey = process.env.GEMINI_API_KEY;
const textModel = process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash';
const imageModel = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

app.disable('x-powered-by');
app.use(cors({ origin: true }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));

const requireAI = (req, res, next) => {
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY belum diisi. Salin .env.example menjadi .env lalu masukkan kunci API Gemini.',
    });
  }
  next();
};

const validatePrompt = (req, res, next) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) return res.status(400).json({ error: 'Prompt wajib diisi.' });
  if (prompt.length > 20000) return res.status(413).json({ error: 'Prompt terlalu panjang.' });
  req.prompt = prompt;
  next();
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(ai), textModel, imageModel });
});

app.post('/api/ai/text', requireAI, validatePrompt, async (req, res) => {
  try {
    const interaction = await ai.interactions.create({
      model: textModel,
      input: req.prompt,
    });
    const text = interaction.output_text;
    if (!text) throw new Error('Model tidak mengembalikan teks.');
    res.json({ text });
  } catch (error) {
    console.error('Gemini text error:', error);
    res.status(502).json({ error: error?.message || 'Gagal menghasilkan teks AI.' });
  }
});

app.post('/api/ai/image', requireAI, validatePrompt, async (req, res) => {
  try {
    const interaction = await ai.interactions.create({
      model: imageModel,
      input: req.prompt,
    });
    const outputImage = interaction.output_image;
    if (!outputImage?.data) throw new Error('Model tidak mengembalikan gambar.');
    res.json({
      base64: outputImage.data,
      mimeType: outputImage.mime_type || outputImage.mimeType || 'image/png',
    });
  } catch (error) {
    console.error('Gemini image error:', error);
    res.status(502).json({ error: error?.message || 'Gagal menghasilkan gambar AI.' });
  }
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.resolve(__dirname, '../dist');
app.use(express.static(distPath));
app.get(/.*/, (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (error) => {
    if (error) next();
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

app.listen(port, () => {
  console.log(`DKV Teacher Planner server berjalan di http://localhost:${port}`);
  console.log(`Gemini AI: ${ai ? 'aktif' : 'belum dikonfigurasi'}`);
});
