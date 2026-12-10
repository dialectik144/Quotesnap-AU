import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import type { DocumentType, GstMode, QuoteDocument, QuoteLineItem } from './src/types/quote';
import {
  addDaysIso,
  calculateQuoteTotals,
  getTodayIso,
  roundCurrency,
  validateHttpsUrl,
} from './src/utils/quoteMath';
import { DEFAULT_AU_TRADE_EXCLUSIONS, parseTradeNoteDeterministic } from './src/utils/quoteParser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getConfiguredGeminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY' || key.length < 10) {
    return null;
  }
  return key;
}

function getGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface RawGeminiQuoteResponse {
  clientName?: unknown;
  jobSiteAddress?: unknown;
  scopeOfWorks?: unknown;
  gstMode?: unknown;
  lineItems?: unknown;
  exclusionsAndTerms?: unknown;
}

const QUOTE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    clientName: {
      type: Type.STRING,
      description: 'Client full name if mentioned in the note, otherwise "Valued Client".',
    },
    jobSiteAddress: {
      type: Type.STRING,
      description: 'Australian street address and suburb/state if mentioned, otherwise empty string.',
    },
    scopeOfWorks: {
      type: Type.STRING,
      description: 'Clear, professional 1-2 sentence Australian trade scope of works summary.',
    },
    gstMode: {
      type: Type.STRING,
      description: 'Either "add" (when unit prices are ex-GST or note says add/plus GST) or "included" (only if note explicitly says inc GST / GST included).',
    },
    lineItems: {
      type: Type.ARRAY,
      description: 'Itemized materials, labour, disposal, and compliance items extracted from the job note.',
      items: {
        type: Type.OBJECT,
        properties: {
          description: {
            type: Type.STRING,
            description: 'Concise professional line item description.',
          },
          qty: {
            type: Type.NUMBER,
            description: 'Numeric quantity (e.g., 16 for 2 days of 8-hour labour, or 1 for a materials lot).',
          },
          unit: {
            type: Type.STRING,
            description: 'Unit of measure such as hrs, days, m, m2, ea, or lot.',
          },
          unitPrice: {
            type: Type.NUMBER,
            description: 'AUD unit price as a positive number.',
          },
        },
        required: ['description', 'qty', 'unit', 'unitPrice'],
      },
    },
    exclusionsAndTerms: {
      type: Type.ARRAY,
      description: '3 to 4 concise, standard Australian trade exclusions and payment terms relevant to this trade.',
      items: {
        type: Type.STRING,
      },
    },
  },
  required: ['clientName', 'jobSiteAddress', 'scopeOfWorks', 'gstMode', 'lineItems', 'exclusionsAndTerms'],
};

const SYSTEM_INSTRUCTION = `You are an expert Australian trade estimator and quoting assistant for licensed builders, plumbers, electricians, fencers, and landscapers.
Convert rough Aussie tradie voice notes or job notes into a crisp, formal, ATO GST-compliant structured quote or tax invoice.
Rules:
- Use Australian English spelling (labour, metres, colour, itemised, compliance, licence).
- If the tradie states "X days labour at $Y/hr", convert days to standard 8-hour trade days (e.g., 2 days = 16 hrs at $Y/hr) so the line item math is exact and transparent.
- Keep unit prices numeric in AUD (do not include currency symbols inside numeric fields).
- Default gstMode to "add" unless the note explicitly says "inc GST", "including GST", or "GST included".
- Never invent fabricated dollar amounts that were not mentioned; if a scope has no dollar figure, set unitPrice to 0 so the tradie can fill it in inline.
- Write 3 to 4 practical, concise Australian trade exclusions and payment terms tailored to the specific trade (fencing, plumbing, electrical, carpentry, landscaping, etc.).`;

async function generateWithGemini(
  apiKey: string,
  note: string,
  docType: DocumentType,
  validityDays: number,
  sequenceNumber: number,
  gstFreeDefault: boolean
): Promise<QuoteDocument> {
  const ai = getGeminiClient(apiKey);
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Document Type: ${docType}\nDefault GST Registered: ${gstFreeDefault ? 'No (GST-free)' : 'Yes (10% GST)'}\nJob Note: ${note}`,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: QUOTE_RESPONSE_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Empty response from Gemini API.');
      }

      const parsed = JSON.parse(rawText) as RawGeminiQuoteResponse;
      const nowIso = getTodayIso();
      const dueDate = addDaysIso(nowIso, validityDays);

      const gstMode: GstMode = gstFreeDefault
        ? 'gst_free'
        : parsed.gstMode === 'included'
          ? 'included'
          : 'add';
      const rawItems = Array.isArray(parsed.lineItems) ? parsed.lineItems : [];
      const sanitizedItems: QuoteLineItem[] = rawItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .slice(0, 30)
        .map((item, idx) => {
          const desc =
            typeof item.description === 'string' && item.description.trim()
              ? item.description.trim().slice(0, 220)
              : `Trade item ${idx + 1}`;
          const qtyRaw = Number(item.qty);
          const priceRaw = Number(item.unitPrice);
          const unit =
            typeof item.unit === 'string' && item.unit.trim() ? item.unit.trim().slice(0, 16) : 'lot';
          return {
            id: `ai-${Date.now().toString(36)}-${idx}`,
            description: desc,
            qty: Number.isFinite(qtyRaw) && qtyRaw > 0 ? roundCurrency(qtyRaw) : 1,
            unit,
            unitPrice: Number.isFinite(priceRaw) && priceRaw >= 0 ? roundCurrency(priceRaw) : 0,
          };
        });

      const finalItems =
        sanitizedItems.length > 0
          ? sanitizedItems
          : parseTradeNoteDeterministic(note, docType, validityDays, sequenceNumber, gstFreeDefault).lineItems;

      const terms = Array.isArray(parsed.exclusionsAndTerms)
        ? parsed.exclusionsAndTerms
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 280))
            .slice(0, 6)
        : [];

      return {
        id: `doc-${Date.now().toString(36)}`,
        docType,
        status: 'Draft',
        sequenceNumber,
        issueDate: nowIso,
        dueDate,
        clientName:
          typeof parsed.clientName === 'string' && parsed.clientName.trim()
            ? parsed.clientName.trim().slice(0, 120)
            : 'Valued Client',
        jobSiteAddress:
          typeof parsed.jobSiteAddress === 'string' ? parsed.jobSiteAddress.trim().slice(0, 200) : '',
        scopeOfWorks:
          typeof parsed.scopeOfWorks === 'string' && parsed.scopeOfWorks.trim()
            ? parsed.scopeOfWorks.trim().slice(0, 600)
            : `Supply and complete works: ${note.slice(0, 140)}`,
        lineItems: finalItems,
        gstMode,
        discountType: 'fixed',
        discountValue: 0,
        sitePhotos: [],
        customerSignature: null,
        exclusionsAndTerms: terms.length > 0 ? terms : [...DEFAULT_AU_TRADE_EXCLUSIONS],
        sourceNote: note,
        generatedBy: 'gemini',
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((req, res, next) => {
    if (req.path === '/manifest.json') {
      res.type('application/manifest+json');
    } else if (req.path === '/sw.js') {
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Service-Worker-Allowed', '/');
    }
    next();
  });

  app.get('/api/config', (_req, res) => {
    const stripePaymentLink = validateHttpsUrl(
      process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK || process.env.VITE_STRIPE_PAYMENT_LINK
    );
    res.json({
      stripePaymentLink,
      aiConfigured: Boolean(getConfiguredGeminiKey()),
    });
  });

  app.post('/api/generate-quote', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({ error: 'Invalid request body.' });
      }

      const rawNote = typeof body.note === 'string' ? body.note.trim() : '';
      if (!rawNote) {
        return res.status(400).json({ error: 'Please speak or type your job details first.' });
      }
      if (rawNote.length > 4000) {
        return res.status(400).json({ error: 'Job note is too long (maximum 4,000 characters).' });
      }

      const docType: DocumentType = body.docType === 'TAX INVOICE' ? 'TAX INVOICE' : 'QUOTE';
      const validityDaysRaw = Number(body.validityDays);
      const validityDays =
        Number.isFinite(validityDaysRaw) && validityDaysRaw >= 1 && validityDaysRaw <= 90
          ? Math.round(validityDaysRaw)
          : 14;
      const seqRaw = Number(body.sequenceNumber);
      const sequenceNumber =
        Number.isFinite(seqRaw) && seqRaw >= 1 && seqRaw <= 999999 ? Math.floor(seqRaw) : 1042;
      const useDeterministicFallback = body.useLocalParser === true;
      const gstFreeDefault = body.gstFree === true;

      const geminiKey = getConfiguredGeminiKey();

      if (!geminiKey || useDeterministicFallback) {
        const quote = parseTradeNoteDeterministic(rawNote, docType, validityDays, sequenceNumber, gstFreeDefault);
        const totals = calculateQuoteTotals(quote.lineItems, quote.gstMode);
        return res.json({
          quote,
          totals,
          source: 'parser',
        });
      }

      try {
        const quote = await generateWithGemini(
          geminiKey,
          rawNote,
          docType,
          validityDays,
          sequenceNumber,
          gstFreeDefault
        );
        const totals = calculateQuoteTotals(quote.lineItems, quote.gstMode);
        return res.json({
          quote,
          totals,
          source: 'gemini',
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gemini request failed.';
        const status =
          message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
              ? 403
              : 502;
        return res.status(status).json({
          error:
            status === 429
              ? 'AI rate limit reached right now. You can retry shortly or use the instant offline parser.'
              : status === 403
                ? 'Gemini API key was rejected. Check Settings > Secrets or switch to the instant offline parser.'
                : 'Could not reach the AI estimator right now. Retry or use the instant offline parser.',
          canUseLocalParser: true,
        });
      }
    } catch {
      return res.status(500).json({ error: 'Unexpected error while structuring quote.' });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QuoteSnap AU server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start QuoteSnap AU server:', error);
  process.exit(1);
});
