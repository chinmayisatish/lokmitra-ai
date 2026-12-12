import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Search,
  Sprout,
  Volume2,
} from 'lucide-react';
import { LANGUAGES } from '../i18n/languages';
import type { LanguageCode, MandiRecord, ModuleId } from '../types';

interface MandiMitraPageProps {
  language: LanguageCode;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onNavigate: (module: ModuleId) => void;
}

export function MandiMitraPage({ language, onToast, onNavigate }: MandiMitraPageProps) {
  const [commodity, setCommodity] = useState('Tomato');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [marketFilter, setMarketFilter] = useState('');

  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [records, setRecords] = useState<MandiRecord[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [sourceUpdatedAt, setSourceUpdatedAt] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);

  const [explaining, setExplaining] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);

  const fetchPrices = async (overrideCommodity?: string) => {
    setLoading(true);
    setErrorMsg(null);
    setAiExplanation(null);
    try {
      const params = new URLSearchParams();
      const comm = overrideCommodity !== undefined ? overrideCommodity : commodity;
      if (comm.trim()) params.set('commodity', comm.trim());
      if (stateFilter.trim()) params.set('state', stateFilter.trim());
      if (districtFilter.trim()) params.set('district', districtFilter.trim());
      if (marketFilter.trim()) params.set('market', marketFilter.trim());
      params.set('limit', '30');

      const res = await fetch(`/api/mandi/prices?${params.toString()}`);
      const data = await res.json();

      setConfigured(Boolean(data.configured));
      setFetchedAt(data.fetchedAt || null);
      setSourceUpdatedAt(data.sourceUpdatedAt || null);
      setDisclaimer(data.disclaimer || null);
      setRecords(Array.isArray(data.records) ? data.records : []);
      if (data.error) {
        setErrorMsg(data.error);
      }
    } catch {
      setErrorMsg('Network error while querying AGMARKNET backend.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrices();
  }, []);

  const explainInRegionalLanguage = async () => {
    if (records.length === 0) return;
    setExplaining(true);
    try {
      const res = await fetch('/api/mandi/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language, records }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate explanation.');
      setAiExplanation(data.explanation);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Explanation failed.');
    } finally {
      setExplaining(false);
    }
  };

  const speakExplanation = (text: string) => {
    if (!('speechSynthesis' in window)) {
      onToast('info', 'Speech synthesis is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGUAGES[language]?.speechLocale || 'en-IN';
    window.speechSynthesis.speak(u);
  };

  // Market comparison summary computed strictly from returned real records
  const validModal = records.map((r) => r.modal_price).filter((v): v is number => v !== null && v > 0);
  const lowestModal = validModal.length > 0 ? Math.min(...validModal) : null;
  const highestModal = validModal.length > 0 ? Math.max(...validModal) : null;
  const avgModal =
    validModal.length > 0
      ? Math.round(validModal.reduce((a, b) => a + b, 0) / validModal.length)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">MandiMitra</h1>
          <p className="text-sm text-neutral-400">
            Agricultural commodity market intelligence powered by official AGMARKNET / data.gov.in records
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchPrices()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#181316] hover:bg-white/5 text-white transition-colors whitespace-nowrap disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Market Data
        </button>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchPrices();
        }}
        className="rounded-xl border border-[#34252B] bg-[#181316] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div>
          <label className="block text-xs text-neutral-400 mb-1">Commodity</label>
          <input
            type="text"
            value={commodity}
            onChange={(e) => setCommodity(e.target.value)}
            placeholder="e.g. Tomato, Onion, Rice"
            className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-400 mb-1">State</label>
          <input
            type="text"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            placeholder="e.g. Karnataka"
            className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-400 mb-1">District</label>
          <input
            type="text"
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            placeholder="Optional district"
            className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          />
        </div>
        <div>
          <label className="block text-xs text-neutral-400 mb-1">Market</label>
          <input
            type="text"
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value)}
            placeholder="Optional mandi name"
            className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors disabled:opacity-50"
          >
            <Search className="w-4 h-4" />
            Search Mandi
          </button>
        </div>

        <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-neutral-400">Quick commodities:</span>
          {['Tomato', 'Onion', 'Potato', 'Paddy(Dhan)(Common)', 'Wheat'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCommodity(c);
                fetchPrices(c);
              }}
              className="px-2.5 py-1 text-xs rounded border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-neutral-300 hover:text-white transition-colors"
            >
              {c}
            </button>
          ))}
        </div>
      </form>

      {/* Honest Integration-Not-Configured or Error Banner */}
      {configured === false && (
        <div className="rounded-xl border border-amber-700/50 bg-[#1A130D] p-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-white">
                  AGMARKNET Live Feed Not Configured
                </h2>
                <p className="mt-1 text-sm text-neutral-300 max-w-2xl">
                  {errorMsg ||
                    'DATA_GOV_IN_API_KEY is missing from server environment variables. LokMitra AI never fabricates mandi prices when live government data is unavailable.'}
                </p>
                <p className="mt-2 text-xs text-neutral-400">
                  Source target: data.gov.in AGMARKNET API · Environment variable required: <code className="font-mono text-amber-300">DATA_GOV_IN_API_KEY</code>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('integrations')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-amber-500/50 text-amber-200 hover:bg-amber-500/10 transition-colors whitespace-nowrap shrink-0"
            >
              View Setup in Integrations <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {configured && errorMsg && (
        <div className="rounded-xl border border-[#E11D3F]/60 bg-[#1D0B10] p-4 text-sm text-neutral-200">
          {errorMsg}
        </div>
      )}

      {/* Market Comparison Strip (only when real records are returned) */}
      {configured && records.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
            <div className="text-xs text-neutral-400">Lowest Modal Price (₹/Quintal)</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">
              {lowestModal !== null ? `₹${lowestModal.toLocaleString('en-IN')}` : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
            <div className="text-xs text-neutral-400">Average Modal Price (₹/Quintal)</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">
              {avgModal !== null ? `₹${avgModal.toLocaleString('en-IN')}` : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
            <div className="text-xs text-neutral-400">Highest Modal Price (₹/Quintal)</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#E11D3F]">
              {highestModal !== null ? `₹${highestModal.toLocaleString('en-IN')}` : '—'}
            </div>
          </div>
        </div>
      )}

      {/* Regional AI Explanation Card */}
      {configured && records.length > 0 && (
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Regional Language Market Summary ({LANGUAGES[language].nativeName})
              </h2>
              <p className="text-xs text-neutral-400">
                Explain the retrieved AGMARKNET prices clearly using AI
              </p>
            </div>
            <div className="flex items-center gap-2">
              {aiExplanation && (
                <button
                  type="button"
                  onClick={() => speakExplanation(aiExplanation)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#34252B] text-white hover:bg-white/5"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#E11D3F]" />
                  Listen
                </button>
              )}
              <button
                type="button"
                disabled={explaining}
                onClick={explainInRegionalLanguage}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white transition-colors disabled:opacity-50"
              >
                {explaining ? 'Summarizing...' : `Explain in ${LANGUAGES[language].nativeName}`}
              </button>
            </div>
          </div>
          {aiExplanation && (
            <div className="mt-3 pt-3 border-t border-[#34252B] text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">
              <div className="text-[11px] text-neutral-400 mb-1">AI-Generated Summary of AGMARKNET Data</div>
              {aiExplanation}
            </div>
          )}
        </div>
      )}

      {/* Live Results Table */}
      <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-neutral-400">
          <div className="flex items-center gap-2">
            <Sprout className="w-4 h-4 text-[#E11D3F]" />
            <span className="font-semibold text-white text-sm">Mandi Price Feed</span>
            <span>· Source: AGMARKNET (data.gov.in)</span>
          </div>
          <div className="font-mono tabular-nums">
            {sourceUpdatedAt ? `Source updated: ${sourceUpdatedAt}` : ''}
            {fetchedAt ? ` · Checked: ${new Date(fetchedAt).toLocaleTimeString()}` : ''}
          </div>
        </div>

        {loading ? (
          <div className="h-44 rounded-lg bg-[#09090B] animate-pulse" />
        ) : records.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-[#34252B] rounded-lg text-sm text-neutral-400">
            {configured
              ? 'No mandi records matched your current filters. Try clearing district/market or searching another commodity.'
              : 'Live AGMARKNET records will display here once DATA_GOV_IN_API_KEY is configured.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                  <th className="py-2.5 pr-3 font-medium">Commodity</th>
                  <th className="py-2.5 pr-3 font-medium">Market / District</th>
                  <th className="py-2.5 pr-3 font-medium">State</th>
                  <th className="py-2.5 pr-3 font-medium">Arrival Date</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Min (₹/q)</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Modal (₹/q)</th>
                  <th className="py-2.5 font-medium text-right">Max (₹/q)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#34252B]/60">
                {records.map((r, i) => (
                  <tr key={`${r.market}-${r.commodity}-${i}`} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 text-white font-medium">
                      {r.commodity}
                      {r.variety ? <span className="text-xs text-neutral-400 ml-1">({r.variety})</span> : null}
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-200">
                      {r.market} <span className="text-xs text-neutral-400">· {r.district}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-neutral-300">{r.state}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-neutral-400">
                      {r.arrival_date || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-neutral-300">
                      {r.min_price !== null ? `₹${r.min_price.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-white">
                      {r.modal_price !== null ? `₹${r.modal_price.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-neutral-300">
                      {r.max_price !== null ? `₹${r.max_price.toLocaleString('en-IN')}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {disclaimer && (
          <p className="mt-4 text-xs text-neutral-500">{disclaimer}</p>
        )}
      </div>
    </div>
  );
}
