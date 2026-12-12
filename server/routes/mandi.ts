import { Router } from 'express';
import { logActivity } from '../db.js';
import { generateRegionalExplanation, isGeminiConfigured } from '../gemini.js';

export const mandiRouter = Router();

const AGMARKNET_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';

export async function fetchMandiPricesFromGov(filters: {
  commodity?: string;
  state?: string;
  district?: string;
  market?: string;
  limit?: number;
}) {
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  if (!apiKey) {
    return {
      configured: false,
      source: 'AGMARKNET via data.gov.in',
      fetchedAt: new Date().toISOString(),
      error: 'DATA_GOV_IN_API_KEY is not configured. Add it in server secrets to query live AGMARKNET market prices.',
      records: [],
    };
  }

  const url = new URL(`https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}`);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(Math.min(Math.max(filters.limit || 25, 1), 100)));

  if (filters.commodity?.trim()) {
    url.searchParams.set('filters[commodity]', filters.commodity.trim());
  }
  if (filters.state?.trim()) {
    url.searchParams.set('filters[state]', filters.state.trim());
  }
  if (filters.district?.trim()) {
    url.searchParams.set('filters[district]', filters.district.trim());
  }
  if (filters.market?.trim()) {
    url.searchParams.set('filters[market]', filters.market.trim());
  }

  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`data.gov.in API returned HTTP ${response.status}: ${text.slice(0, 200)}`);
  }

  const json = (await response.json()) as {
    updated_date?: string;
    total?: number;
    records?: Array<Record<string, string | number>>;
  };

  const records = (json.records || []).map((row) => ({
    state: String(row.state || ''),
    district: String(row.district || ''),
    market: String(row.market || ''),
    commodity: String(row.commodity || ''),
    variety: String(row.variety || ''),
    grade: String(row.grade || ''),
    arrival_date: String(row.arrival_date || ''),
    min_price: row.min_price !== undefined && row.min_price !== '' ? Number(row.min_price) : null,
    max_price: row.max_price !== undefined && row.max_price !== '' ? Number(row.max_price) : null,
    modal_price: row.modal_price !== undefined && row.modal_price !== '' ? Number(row.modal_price) : null,
  }));

  return {
    configured: true,
    source: 'AGMARKNET via data.gov.in',
    sourceUpdatedAt: json.updated_date || null,
    fetchedAt: new Date().toISOString(),
    total: json.total ?? records.length,
    disclaimer: 'Indicative mandi prices sourced from AGMARKNET (data.gov.in). Actual farm-gate or auction prices depend on grade, moisture, and local mandi conditions.',
    records,
  };
}

mandiRouter.get('/prices', async (req, res) => {
  try {
    const commodity = typeof req.query.commodity === 'string' ? req.query.commodity : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const market = typeof req.query.market === 'string' ? req.query.market : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 25;

    const result = await fetchMandiPricesFromGov({ commodity, state, district, market, limit });

    if (result.configured && result.records.length > 0) {
      logActivity(
        'mandimitra',
        'mandi_search',
        `Fetched ${result.records.length} AGMARKNET records${commodity ? ` for ${commodity}` : ''}`,
        'external_api'
      );
    }

    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch AGMARKNET mandi data.';
    res.status(502).json({
      configured: Boolean(process.env.DATA_GOV_IN_API_KEY?.trim()),
      source: 'AGMARKNET via data.gov.in',
      fetchedAt: new Date().toISOString(),
      error: message,
      records: [],
    });
  }
});

mandiRouter.post('/explain', async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured.' });
    }
    const { language = 'en', records = [] } = req.body as { language?: string; records?: unknown[] };
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'No real mandi records provided to explain.' });
    }
    const explanation = await generateRegionalExplanation({
      contextType: 'mandi',
      language,
      dataPayload: records.slice(0, 10),
    });
    res.json({ explanation, source: 'AI-Generated Summary of AGMARKNET Data' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate explanation.';
    res.status(500).json({ error: message });
  }
});
