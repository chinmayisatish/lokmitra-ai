import { Router } from 'express';
import { logActivity } from '../db.js';
import { generateRegionalExplanation, isGeminiConfigured } from '../gemini.js';

export const exploreRouter = Router();

exploreRouter.get('/places', async (req, res) => {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return res.json({
      configured: false,
      source: 'Google Places API (New)',
      fetchedAt: new Date().toISOString(),
      error: 'GOOGLE_MAPS_API_KEY is not configured. Enable Google Maps Platform or configure GOOGLE_MAPS_API_KEY in server secrets to search live places.',
      places: [],
    });
  }

  const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';
  const lat = typeof req.query.lat === 'string' ? Number(req.query.lat) : null;
  const lng = typeof req.query.lng === 'string' ? Number(req.query.lng) : null;

  if (!query) {
    return res.status(400).json({ error: 'Please provide a search query or city name.' });
  }

  try {
    const body: Record<string, unknown> = {
      textQuery: query,
      pageSize: 12,
    };

    if (lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng)) {
      body.locationBias = {
        circle: {
          center: { latitude: lat, longitude: lng },
          radius: 25000.0,
        },
      };
    }

    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.regularOpeningHours,places.currentOpeningHours,places.location,places.googleMapsUri,places.types,places.editorialSummary',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({
        configured: true,
        source: 'Google Places API (New)',
        fetchedAt: new Date().toISOString(),
        error: `Google Places API error (${response.status}): ${errText.slice(0, 240)}`,
        places: [],
      });
    }

    const data = (await response.json()) as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        rating?: number;
        userRatingCount?: number;
        currentOpeningHours?: { openNow?: boolean; weekdayDescriptions?: string[] };
        regularOpeningHours?: { weekdayDescriptions?: string[] };
        location?: { latitude: number; longitude: number };
        googleMapsUri?: string;
        types?: string[];
        editorialSummary?: { text?: string };
      }>;
    };

    const places = (data.places || []).map((p) => ({
      id: p.id || '',
      name: p.displayName?.text || '',
      address: p.formattedAddress || '',
      rating: p.rating,
      userRatingCount: p.userRatingCount,
      isOpenNow: p.currentOpeningHours?.openNow,
      openingHours: p.currentOpeningHours?.weekdayDescriptions || p.regularOpeningHours?.weekdayDescriptions,
      location: p.location,
      googleMapsUri: p.googleMapsUri,
      types: p.types || [],
      summary: p.editorialSummary?.text,
    }));

    logActivity('exploresaathi', 'place_search', `Searched Google Places for "${query}" (${places.length} results)`, 'external_api');

    res.json({
      configured: true,
      source: 'Google Places API (New)',
      fetchedAt: new Date().toISOString(),
      places,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to query Google Places API.';
    res.status(502).json({
      configured: true,
      source: 'Google Places API (New)',
      fetchedAt: new Date().toISOString(),
      error: message,
      places: [],
    });
  }
});

exploreRouter.post('/explain', async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured.' });
    }
    const { language = 'en', places = [] } = req.body as { language?: string; places?: unknown[] };
    if (!Array.isArray(places) || places.length === 0) {
      return res.status(400).json({ error: 'No verified place records provided to explain.' });
    }
    const explanation = await generateRegionalExplanation({
      contextType: 'place',
      language,
      dataPayload: places.slice(0, 6),
    });
    res.json({ explanation, source: 'AI-Generated Summary of Google Places Data' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate place summary.';
    res.status(500).json({ error: message });
  }
});
