import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../components/BrandMark';
import { formatDateShort, formatINR, LANGUAGES } from '../i18n/languages';
import type {
  ActivityRecord,
  IntegrationStatus,
  LanguageCode,
  UserProfile,
} from '../types';

// 1. ACTIVITY HISTORY PAGE
export function ActivityHistoryPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [moduleFilter, setModuleFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadActivities = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/activity?module=${moduleFilter}`);
      const data = await res.json();
      setActivities(data.activities || []);
    } catch {
      onToast('error', 'Failed to load activity history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivities();
  }, [moduleFilter]);

  const deleteEntry = async (id: number) => {
    await fetch(`/api/activity/${id}`, { method: 'DELETE' });
    setActivities((prev) => prev.filter((a) => a.id !== id));
    onToast('info', 'Activity log entry removed.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Activity History</h1>
          <p className="text-sm text-neutral-400">
            Transparent audit trail separating user records, external API calls, AI-assisted actions, and demo data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#181316] border border-[#34252B]">
          {['all', 'dukaansaathi', 'mandimitra', 'kaamsaathi', 'seekhosaathi', 'exploresaathi', 'system'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModuleFilter(m)}
              className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors ${
                moduleFilter === m ? 'bg-[#B5122B] text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
        {loading ? (
          <div className="h-44 rounded-lg bg-[#09090B] animate-pulse" />
        ) : activities.length === 0 ? (
          <EmptyState
            title="No activity logs yet"
            description="Every sale, expense, work order, lesson, and API search gets logged here with its data source."
          />
        ) : (
          <div className="divide-y divide-[#34252B]">
            {activities.map((a) => (
              <div key={a.id} className="py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm text-white">{a.summary}</div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    <span className="capitalize">{a.module}</span>
                    <span className="mx-1.5">·</span>
                    <span>{a.action_type}</span>
                    <span className="mx-1.5">·</span>
                    <span className="text-neutral-300">
                      {a.data_source === 'demo'
                        ? 'DEMO DATA'
                        : a.data_source === 'external_api'
                        ? 'Real External API'
                        : a.data_source === 'ai_generated'
                        ? 'AI-Generated'
                        : 'User-Entered Data'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-neutral-500">
                    {formatDateShort(a.created_at)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteEntry(a.id)}
                    aria-label="Delete activity entry"
                    className="text-neutral-500 hover:text-[#E11D3F]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 2. REPORTS & ANALYTICS PAGE
export function ReportsPage({
  onToast,
}: {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [report, setReport] = useState<{
    salesByPayment: Array<{ payment_type: string; count: number; total: number }>;
    expensesByCategory: Array<{ category: string; count: number; total: number }>;
    topCustomers: Array<{ id: number; name: string; total_sales: number; outstanding: number }>;
    workSummary: Array<{ status: string; count: number; total_value: number; total_paid: number; total_hours: number }>;
    inventorySummary: { total_skus: number; inventory_value: number; low_stock_count: number };
  } | null>(null);

  const loadReports = async () => {
    try {
      const res = await fetch('/api/reports/summary');
      const data = await res.json();
      setReport(data);
    } catch {
      onToast('error', 'Failed to compute reports.');
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const downloadCsvReport = () => {
    if (!report) return;
    const rows = [
      ['Section', 'Label', 'Count', 'Amount_INR'],
      ...report.salesByPayment.map((s) => ['SalesByPayment', s.payment_type, String(s.count), String(s.total)]),
      ...report.expensesByCategory.map((e) => ['ExpensesByCategory', e.category, String(e.count), String(e.total)]),
      ...report.workSummary.map((w) => ['WorkOrders', w.status, String(w.count), String(w.total_paid)]),
    ];
    const csv = rows.map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lokmitra-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', 'CSV report downloaded.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Reports & Analytics</h1>
          <p className="text-sm text-neutral-400">
            Financial, udhaar, inventory, and work summaries calculated strictly from persistent records
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadReports}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#181316] text-white hover:bg-white/5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={downloadCsvReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {!report ? (
        <div className="h-48 rounded-xl bg-[#181316] border border-[#34252B] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Sales by Payment Mode */}
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <h2 className="text-base font-semibold text-white mb-4">Sales by Payment Mode</h2>
            {report.salesByPayment.length === 0 ? (
              <p className="text-xs text-neutral-400 py-6 text-center">No sales records yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                    <th className="py-2 font-medium">Mode</th>
                    <th className="py-2 font-medium text-right">Orders</th>
                    <th className="py-2 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#34252B]/60">
                  {report.salesByPayment.map((row) => (
                    <tr key={row.payment_type}>
                      <td className="py-2.5 uppercase text-white font-medium">{row.payment_type}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-neutral-300">{row.count}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-white">{formatINR(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Expenses by Category */}
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <h2 className="text-base font-semibold text-white mb-4">Expenses by Category</h2>
            {report.expensesByCategory.length === 0 ? (
              <p className="text-xs text-neutral-400 py-6 text-center">No expense records yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                    <th className="py-2 font-medium">Category</th>
                    <th className="py-2 font-medium text-right">Entries</th>
                    <th className="py-2 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#34252B]/60">
                  {report.expensesByCategory.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 text-white font-medium">{row.category}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-neutral-300">{row.count}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-white">{formatINR(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Outstanding Customer Udhaar */}
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <h2 className="text-base font-semibold text-white mb-4">Customer Balances & Outstanding Udhaar</h2>
            {report.topCustomers.length === 0 ? (
              <p className="text-xs text-neutral-400 py-6 text-center">No customers saved yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                    <th className="py-2 font-medium">Customer</th>
                    <th className="py-2 font-medium text-right">Total Sales</th>
                    <th className="py-2 font-medium text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#34252B]/60">
                  {report.topCustomers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 text-white">{c.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-neutral-300">
                        {formatINR(c.total_sales)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#E11D3F]">
                        {formatINR(Math.max(0, c.outstanding))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Work & Inventory Summary */}
          <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Work Orders & Inventory Valuation</h2>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#34252B] bg-[#09090B] p-3">
                <div className="text-xs text-neutral-400">Total SKUs</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                  {report.inventorySummary.total_skus}
                </div>
              </div>
              <div className="rounded-lg border border-[#34252B] bg-[#09090B] p-3">
                <div className="text-xs text-neutral-400">Stock Value</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                  {formatINR(report.inventorySummary.inventory_value)}
                </div>
              </div>
              <div className="rounded-lg border border-[#34252B] bg-[#09090B] p-3">
                <div className="text-xs text-neutral-400">Low Stock</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-400">
                  {report.inventorySummary.low_stock_count}
                </div>
              </div>
            </div>

            {report.workSummary.length === 0 ? (
              <p className="text-xs text-neutral-400 py-4 text-center">No KaamSaathi work orders recorded yet.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Jobs</th>
                    <th className="py-2 font-medium text-right">Hours</th>
                    <th className="py-2 font-medium text-right">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#34252B]/60">
                  {report.workSummary.map((w) => (
                    <tr key={w.status}>
                      <td className="py-2 capitalize text-white">{w.status.replace('_', ' ')}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-neutral-300">{w.count}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-neutral-300">{w.total_hours}h</td>
                      <td className="py-2 text-right font-mono tabular-nums text-white">{formatINR(w.total_paid)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// 3. INTEGRATIONS PAGE
export function IntegrationsPage() {
  const [integrations, setIntegrations] = useState<IntegrationStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/integrations/status');
      const data = await res.json();
      setIntegrations(data.integrations || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Integrations</h1>
          <p className="text-sm text-neutral-400">
            Environment-backed external API connections. Secret keys stay strictly on the server.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#181316] hover:bg-white/5 text-white"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Re-check Status
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrations.map((item) => (
          <div key={item.id} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">{item.name}</h2>
                  <div className="text-xs font-mono text-neutral-400 mt-0.5">Env: {item.envVar}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    item.configured ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {item.configured ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Configured
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-4 h-4" /> Not Configured
                    </>
                  )}
                </span>
              </div>
              <p className="mt-3 text-sm text-neutral-300 leading-relaxed">{item.purpose}</p>
            </div>

            <div className="pt-3 border-t border-[#34252B] text-xs text-neutral-400">
              <strong className="text-neutral-200">Setup: </strong>
              {item.setupInstructions}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 4. SETTINGS PAGE
export function SettingsPage({
  profile,
  demoDataCount,
  onSaveProfile,
  onLoadDemo,
  onClearDemo,
  onToast,
}: {
  profile: UserProfile;
  demoDataCount: number;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [autoSpeak, setAutoSpeak] = useState(profile.voice_auto_speak === 1);
  const [voiceRate, setVoiceRate] = useState(profile.voice_rate || 1.0);
  const [lang, setLang] = useState<LanguageCode>(profile.preferred_language);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile({
        preferred_language: lang,
        voice_auto_speak: autoSpeak ? 1 : 0,
        voice_rate: voiceRate,
      });
      onToast('success', 'Settings saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-white">Settings</h1>
        <p className="text-sm text-neutral-400">
          Configure voice speech output, default language, and demonstration records
        </p>
      </div>

      <form onSubmit={handleSave} className="rounded-xl border border-[#34252B] bg-[#181316] p-6 space-y-5">
        <h2 className="text-base font-semibold text-white">Voice & Language Preferences</h2>

        <div>
          <label className="block text-xs text-neutral-400 mb-1">Default Interface & Voice Language</label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as LanguageCode)}
            className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          >
            {Object.values(LANGUAGES).map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.name})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 py-2 border-t border-b border-[#34252B]">
          <div>
            <div className="text-sm font-medium text-white">Speak AI Replies Aloud Automatically</div>
            <div className="text-xs text-neutral-400">Uses browser speech synthesis when available</div>
          </div>
          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              autoSpeak ? 'bg-[#E11D3F] text-white' : 'border border-[#34252B] text-neutral-300'
            }`}
          >
            {autoSpeak ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs text-neutral-400 mb-1">
            <span>Voice Playback Speed</span>
            <span className="font-mono text-white">{voiceRate.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min="0.7"
            max="1.4"
            step="0.1"
            value={voiceRate}
            onChange={(e) => setVoiceRate(Number(e.target.value))}
            className="w-full accent-[#E11D3F]"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      <div className="rounded-xl border border-[#34252B] bg-[#181316] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-[#E11D3F]" />
          <h2 className="text-base font-semibold text-white">Demonstration Data Management</h2>
        </div>
        <p className="text-sm text-neutral-300">
          Currently {demoDataCount} DEMO DATA record(s) in the database. Demo data is always clearly marked as <strong className="text-white">DEMO DATA</strong> and can be removed at any time without affecting your real entries.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onLoadDemo}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#650D20] bg-[#650D20]/40 hover:bg-[#650D20]/60 text-white"
          >
            Load Sample DEMO DATA
          </button>
          <button
            type="button"
            onClick={onClearDemo}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#34252B] hover:border-[#E11D3F] text-neutral-200"
          >
            Clear All DEMO DATA
          </button>
        </div>
      </div>
    </div>
  );
}

// 5. USER PROFILE PAGE
export function ProfilePage({
  profile,
  onSaveProfile,
  onToast,
}: {
  profile: UserProfile;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [form, setForm] = useState({
    user_name: profile.user_name,
    business_name: profile.business_name,
    location: profile.location,
    role_focus: profile.role_focus,
    phone: profile.phone,
    email: profile.email,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      user_name: profile.user_name,
      business_name: profile.business_name,
      location: profile.location,
      role_focus: profile.role_focus,
      phone: profile.phone,
      email: profile.email,
    });
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile(form);
      onToast('success', 'User profile updated.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-white">User Profile</h1>
        <p className="text-sm text-neutral-400">
          Neutral defaults are used initially. Personalize your name, business, and location below.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-[#34252B] bg-[#181316] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">User Name</label>
            <input
              type="text"
              required
              value={form.user_name}
              onChange={(e) => setForm({ ...form, user_name: e.target.value })}
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Business Name</label>
            <input
              type="text"
              required
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Location (City / Village / State)</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="Not set"
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Primary Focus</label>
            <input
              type="text"
              value={form.role_focus}
              onChange={(e) => setForm({ ...form, role_focus: e.target.value })}
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Phone (Optional)</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Optional"
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Email (Optional)</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Optional"
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
