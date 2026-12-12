import React, { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  Search,
  Star,
  Volume2,
} from 'lucide-react';
import { LANGUAGES } from '../i18n/languages';
import type { LanguageCode, ModuleId, PlaceResult } from '../types';

interface ExploreSaathiPageProps {
  language: LanguageCode;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onNavigate: (module: ModuleId) => void;
}

export function ExploreSaathiPage({ language, onToast, onNavigate }: ExploreSaathiPageProps) {
  const [query, setQuery] = useState('Historical monuments and sightseeing in Bengaluru');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);

  const [explaining, setExplaining] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  const searchPlaces = async (customQuery?: string, customCoords?: { lat: number; lng: number } | null) => {
    const q = (customQuery ?? query).trim();
    if (!q) {
      onToast('error', 'Enter a city, attraction, or local place query.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setAiSummary(null);
    try {
      const params = new URLSearchParams({ query: q });
      const c = customCoords !== undefined ? customCoords : coords;
      if (c) {
        params.set('lat', String(c.lat));
        params.set('lng', String(c.lng));
      }
      const res = await fetch(`/api/explore/places?${params.toString()}`);
      const data = await res.json();
      setConfigured(Boolean(data.configured));
      setFetchedAt(data.fetchedAt || null);
      setPlaces(Array.isArray(data.places) ? data.places : []);
      if (data.error) setErrorMsg(data.error);
    } catch {
      setErrorMsg('Failed to reach ExploreSaathi backend.');
      setPlaces([]);
    } finally {
      setLoading(false);
    }
  };

  const handleUseLocation = () => {
    if (!('geolocation' in navigator)) {
      onToast('error', 'Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(nextCoords);
        const nearbyQ = 'Tourist attractions and local cultural places nearby';
        setQuery(nearbyQ);
        searchPlaces(nearbyQ, nextCoords);
      },
      () => {
        onToast('error', 'Location permission denied or unavailable. Enter a city name manually.');
      }
    );
  };

  const explainPlacesInLanguage = async () => {
    if (places.length === 0) return;
    setExplaining(true);
    try {
      const res = await fetch('/api/explore/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language, places }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not summarize places.');
      setAiSummary(data.explanation);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Summary failed.');
    } finally {
      setExplaining(false);
    }
  };

  const speakSummary = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGUAGES[language]?.speechLocale || 'en-IN';
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">ExploreSaathi</h1>
          <p className="text-sm text-neutral-400">
            Local sightseeing, cultural discovery, verified opening hours, and directions via Google Places API (New)
          </p>
        </div>
        <button
          type="button"
          onClick={handleUseLocation}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#181316] hover:border-[#E11D3F] text-white transition-colors whitespace-nowrap"
        >
          <Navigation className="w-3.5 h-3.5 text-[#E11D3F]" />
          Search Near Me
        </button>
      </div>

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          searchPlaces();
        }}
        className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a city, temple, museum, heritage site, or local attraction..."
            className="flex-1 rounded-lg border border-[#34252B] bg-[#09090B] px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Searching...' : 'Discover Places'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-neutral-400">Popular searches:</span>
          {[
            'Mysuru heritage palaces and gardens',
            'Jaipur forts and local culture',
            'Hampi historical monuments',
            'Varanasi cultural ghats',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setQuery(preset);
                searchPlaces(preset, null);
              }}
              className="px-2.5 py-1 rounded border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-neutral-300 hover:text-white transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>
      </form>

      {/* Unconfigured Integration Notice */}
      {configured === false && (
        <div className="rounded-xl border border-amber-700/50 bg-[#1A130D] p-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-white">
                  Google Maps & Places Service Not Configured
                </h2>
                <p className="mt-1 text-sm text-neutral-300 max-w-2xl">
                  {errorMsg ||
                    'GOOGLE_MAPS_API_KEY is not configured. ExploreSaathi never invents place names, addresses, ratings, or opening hours when live Google Places data is unavailable.'}
                </p>
                <p className="mt-2 text-xs text-neutral-400">
                  Required server environment variable: <code className="font-mono text-amber-300">GOOGLE_MAPS_API_KEY</code>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('integrations')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-amber-500/50 text-amber-200 hover:bg-amber-500/10 transition-colors whitespace-nowrap shrink-0"
            >
              Check Integrations <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {configured && errorMsg && (
        <div className="rounded-xl border border-[#E11D3F]/60 bg-[#1D0B10] p-4 text-sm text-neutral-200">
          {errorMsg}
        </div>
      )}

      {/* AI Regional Language Summary */}
      {configured && places.length > 0 && (
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Voice & Regional Guide ({LANGUAGES[language].nativeName})
              </h2>
              <p className="text-xs text-neutral-400">
                Grounded strictly in the verified Google Places results below
              </p>
            </div>
            <div className="flex items-center gap-2">
              {aiSummary && (
                <button
                  type="button"
                  onClick={() => speakSummary(aiSummary)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#34252B] text-white hover:bg-white/5"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#E11D3F]" />
                  Listen
                </button>
              )}
              <button
                type="button"
                disabled={explaining}
                onClick={explainPlacesInLanguage}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white transition-colors disabled:opacity-50"
              >
                {explaining ? 'Summarizing...' : `Explain in ${LANGUAGES[language].nativeName}`}
              </button>
            </div>
          </div>
          {aiSummary && (
            <div className="mt-3 pt-3 border-t border-[#34252B] text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">
              {aiSummary}
            </div>
          )}
        </div>
      )}

      {/* Results Grid */}
      {places.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Source: Google Places API (New)</span>
            {fetchedAt && <span className="font-mono">Checked: {new Date(fetchedAt).toLocaleTimeString()}</span>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {places.map((p) => (
              <div key={p.id || p.name} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold text-white">{p.name}</h3>
                    {typeof p.rating === 'number' && (
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-300 shrink-0">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {p.rating}
                        {p.userRatingCount ? ` (${p.userRatingCount})` : ''}
                      </span>
                    )}
                  </div>

                  {p.address && (
                    <p className="mt-1.5 text-xs text-neutral-300 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#E11D3F] shrink-0 mt-0.5" />
                      <span>{p.address}</span>
                    </p>
                  )}

                  {p.summary && <p className="mt-2 text-xs text-neutral-400 leading-relaxed">{p.summary}</p>}

                  {p.openingHours && p.openingHours.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[#34252B]/70 text-xs text-neutral-400">
                      <div className="flex items-center gap-1.5 text-neutral-300 font-medium mb-1">
                        <Clock className="w-3.5 h-3.5 text-[#E11D3F]" />
                        {p.isOpenNow === true ? 'Open now' : p.isOpenNow === false ? 'Closed now' : 'Opening Hours'}
                      </div>
                      <div className="space-y-0.5 text-[11px]">
                        {p.openingHours.slice(0, 3).map((h, i) => (
                          <div key={i}>{h}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {p.googleMapsUri && (
                  <div className="pt-2">
                    <a
                      href={p.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E11D3F] hover:text-white transition-colors"
                    >
                      Open Directions in Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        configured !== false &&
        !loading && (
          <div className="rounded-xl border border-dashed border-[#34252B] bg-[#181316]/60 px-6 py-12 text-center">
            <Compass className="w-7 h-7 text-[#E11D3F] mx-auto mb-2" />
            <h3 className="text-base font-semibold text-white">Explore Verified Local Places</h3>
            <p className="mt-1 text-sm text-neutral-400 max-w-md mx-auto">
              Enter a city or attraction above and click Discover Places to retrieve real addresses, opening hours, and directions.
            </p>
          </div>
        )
      )}
    </div>
  );
}
