/**
 * Vercel serverless function: POST /api/recipe { text } → Gemini's raw recipe JSON.
 *
 * The Gemini key lives only here, in the GEMINI_API_KEY environment variable on
 * Vercel (no VITE_ prefix, so it is never bundled into the browser code). The
 * browser validates and clamps whatever comes back, exactly as in local dev.
 */
// Explicit .js: Vercel runs functions as native ESM, which needs file extensions.
import { callGemini } from '../src/core/geminiCall.js';

declare const process: { env: Record<string, string | undefined> };

interface Req { method?: string; body?: unknown }
interface Res {
  status(code: number): Res;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const key = process.env.GEMINI_API_KEY;
  if (!key) { res.status(503).json({ error: 'Recipe checking is not configured' }); return; }
  const body = (typeof req.body === 'string' ? safeJson(req.body) : req.body) as { text?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 1500) : '';
  if (!text) { res.status(400).json({ error: 'Missing recipe text' }); return; }
  try {
    res.status(200).json(await callGemini(key, text));
  } catch {
    res.status(502).json({ error: 'Gemini unavailable' });
  }
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return null; }
}
