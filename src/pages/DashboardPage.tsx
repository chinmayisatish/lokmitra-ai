import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Compass,
  Database,
  Mic,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sprout,
  Trash2,
} from 'lucide-react';
import { CashflowChart } from '../components/BrandMark';
import { formatDateShort, formatINR, LANGUAGES } from '../i18n/languages';
import type { DashboardData, LanguageCode, ModuleId } from '../types';

interface DashboardPageProps {
  data: DashboardData | null;
  loading: boolean;
  language: LanguageCode;
  onNavigate: (module: ModuleId) => void;
  onRefresh: () => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
}

export function DashboardPage({
  data,
  loading,
  language,
  onNavigate,
  onRefresh,
  onLoadDemo,
  onClearDemo,
}: DashboardPageProps) {
  const [demoBusy, setDemoBusy] = useState(false);
  const langConfig = LANGUAGES[language];
  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-28 rounded-xl bg-[#181316] border border-[#34252B] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 rounded-xl bg-[#181316] border border-[#34252B] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const m = data?.metrics ?? {
    totalSales: 0,
    todaySales: 0,
    totalExpenses: 0,
    netProfitEstimate: 0,
    pendingUdhaar: 0,
    lowStockCount: 0,
    activeWorkOrders: 0,
    completedWorkOrders: 0,
    workEarningsPaid: 0,
    workPendingPayments: 0,
    completedLessons: 0,
    totalLessons: 0,
  };

  const hasDemo = (data?.demoDataCount || 0) > 0;
  const isEmptyDatabase =
    m.totalSales === 0 &&
    m.totalExpenses === 0 &&
    m.pendingUdhaar === 0 &&
    m.activeWorkOrders === 0 &&
    m.completedWorkOrders === 0 &&
    m.totalLessons === 0;

  const handleLoadDemo = async () => {
    setDemoBusy(true);
    try {
      await onLoadDemo();
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setDemoBusy(true);
    try {
      await onClearDemo();
    } finally {
      setDemoBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-xl border border-[#34252B] bg-gradient-to-br from-[#160609] via-[#181316] to-[#120E10] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
              <span>{todayFormatted}</span>
              <span aria-hidden="true">·</span>
              <span>Language: {langConfig.nativeName}</span>
              <span aria-hidden="true">·</span>
              <span>{data?.profile.business_name || 'My Business'}</span>
              {data?.profile.location && data.profile.location !== 'Not set' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{data.profile.location}</span>
                </>
              )}
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {langConfig.welcome}, {data?.profile.user_name || 'Demo User'}
            </h1>
            <p className="mt-1 text-sm text-neutral-300 max-w-2xl">
              {langConfig.tagline} Manage your shop ledger, mandi rates, freelance orders, practical lessons, and local discovery from one voice-first workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium rounded-lg border border-[#34252B] bg-[#181316] hover:bg-white/5 text-neutral-200 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors whitespace-nowrap"
            >
              <Mic className="w-4 h-4" />
              Speak to LokMitra
            </button>
          </div>
        </div>

        {/* Honest Empty / Demo Data Controls */}
        {(isEmptyDatabase || hasDemo) && (
          <div className="mt-5 pt-4 border-t border-[#34252B]/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-xs text-neutral-300">
              <Database className="w-4 h-4 text-[#E11D3F] shrink-0 mt-0.5 sm:mt-0" />
              {hasDemo ? (
                <span>
                  <strong className="text-white font-semibold">DEMO DATA active</strong> ({data?.demoDataCount} clearly labelled sample records in database). All figures below reflect actual saved rows.
                </span>
              ) : (
                <span>
                  Your database currently has <strong className="text-white">zero records</strong>. Add your own real entries below, or load clearly labelled <strong className="text-white">DEMO DATA</strong> to explore.
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!hasDemo ? (
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={handleLoadDemo}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#650D20] bg-[#650D20]/30 hover:bg-[#650D20]/50 text-white transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {demoBusy ? 'Loading...' : 'Load DEMO DATA'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={demoBusy}
                  onClick={handleClearDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#34252B] hover:border-[#E11D3F]/60 text-neutral-300 hover:text-white transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {demoBusy ? 'Clearing...' : 'Clear DEMO DATA'}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Primary KPI Grid — Strictly Calculated From Database */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Total Sales</span>
            <span>Today: {formatINR(m.todaySales)}</span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatINR(m.totalSales)}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dukaansaathi')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#E11D3F] hover:text-white transition-colors"
          >
            Open DukaanSaathi <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Total Expenses</span>
            <span>Est. Net: {formatINR(m.netProfitEstimate)}</span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatINR(m.totalExpenses)}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
          >
            View Financial Reports <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Pending Payments</span>
            <span>Udhaar + Work</span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatINR(m.pendingUdhaar + m.workPendingPayments)}
          </div>
          <div className="mt-3 text-xs text-neutral-400 tabular-nums">
            Shop Udhaar: {formatINR(m.pendingUdhaar)} · Work: {formatINR(m.workPendingPayments)}
          </div>
        </div>

        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>Work & Learning</span>
            <span>KaamSaathi · SeekhoSaathi</span>
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {m.activeWorkOrders} Active · {m.completedWorkOrders} Done
          </div>
          <div className="mt-3 text-xs text-neutral-400 tabular-nums">
            Lessons completed: {m.completedLessons} / {m.totalLessons}
          </div>
        </div>
      </section>

      {/* Quick Actions Strip */}
      <section className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Quick Actions
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('dukaansaathi')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#E11D3F]" />
              Add Sale / Expense
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kaamsaathi')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-white transition-colors whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5 text-[#E11D3F]" />
              Log Work Order
            </button>
            <button
              type="button"
              onClick={() => onNavigate('mandimitra')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-white transition-colors whitespace-nowrap"
            >
              <Sprout className="w-3.5 h-3.5 text-[#E11D3F]" />
              Check Mandi Rates
            </button>
            <button
              type="button"
              onClick={() => onNavigate('seekhosaathi')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-white transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#E11D3F]" />
              Practice Skill Lesson
            </button>
            <button
              type="button"
              onClick={() => onNavigate('exploresaathi')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-white transition-colors whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-[#E11D3F]" />
              Discover Places
            </button>
          </div>
        </div>
      </section>

      {/* Main Split: Cashflow Chart + Module Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">14-Day Income & Expense Cashflow</h2>
              <p className="text-xs text-neutral-400">
                Computed directly from saved DukaanSaathi & KaamSaathi database entries
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-neutral-400">
              Low-stock alerts: {m.lowStockCount}
            </span>
          </div>
          <CashflowChart data={data?.cashflowSeries || []} />
        </section>

        <section className="rounded-xl border border-[#34252B] bg-[#181316] p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">Connected Modules</h2>
            <p className="text-xs text-neutral-400 mt-0.5">Live module status and quick entry</p>

            <div className="mt-4 divide-y divide-[#34252B]">
              <button
                type="button"
                onClick={() => onNavigate('dukaansaathi')}
                className="w-full py-3 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ShoppingBag className="w-4 h-4 text-[#E11D3F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">DukaanSaathi</div>
                    <div className="text-xs text-neutral-400 truncate">
                      {m.lowStockCount > 0 ? `${m.lowStockCount} low-stock alert(s)` : 'Sales, Udhaar & Stock'}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('mandimitra')}
                className="w-full py-3 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Sprout className="w-4 h-4 text-[#E11D3F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">MandiMitra</div>
                    <div className="text-xs text-neutral-400 truncate">
                      {data?.mandiStatus.configured ? 'AGMARKNET Connected' : 'API Key Not Configured'}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('kaamsaathi')}
                className="w-full py-3 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Briefcase className="w-4 h-4 text-[#E11D3F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">KaamSaathi</div>
                    <div className="text-xs text-neutral-400 truncate">
                      Earned: {formatINR(m.workEarningsPaid)}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('seekhosaathi')}
                className="w-full py-3 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#E11D3F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">SeekhoSaathi</div>
                    <div className="text-xs text-neutral-400 truncate">
                      {m.completedLessons} completed · {m.totalLessons} saved
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('exploresaathi')}
                className="w-full py-3 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Compass className="w-4 h-4 text-[#E11D3F] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">ExploreSaathi</div>
                    <div className="text-xs text-neutral-400 truncate">Local culture & sightseeing</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-500 shrink-0" />
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-[#34252B] text-xs text-neutral-400 leading-relaxed">
            {data?.mandiStatus.message}
          </div>
        </section>
      </div>

      {/* Recent Activities */}
      <section className="rounded-xl border border-[#34252B] bg-[#181316] p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">Recent Activities</h2>
            <p className="text-xs text-neutral-400">Verified timeline from your workspace database</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('activity')}
            className="text-xs font-medium text-[#E11D3F] hover:text-white transition-colors whitespace-nowrap"
          >
            View All History
          </button>
        </div>

        {!data?.recentActivities || data.recentActivities.length === 0 ? (
          <p className="text-sm text-neutral-400 py-6 text-center border border-dashed border-[#34252B] rounded-lg">
            No activities recorded yet. Actions you perform across any module will appear here.
          </p>
        ) : (
          <div className="divide-y divide-[#34252B]">
            {data.recentActivities.slice(0, 6).map((act) => (
              <div key={act.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div className="min-w-0">
                  <div className="text-sm text-white truncate">{act.summary}</div>
                  <div className="text-xs text-neutral-400 mt-0.5">
                    <span className="capitalize">{act.module}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>
                      {act.data_source === 'demo'
                        ? 'DEMO DATA'
                        : act.data_source === 'external_api'
                        ? 'External API'
                        : act.data_source === 'ai_generated'
                        ? 'AI-Assisted'
                        : 'User Record'}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums text-neutral-500 shrink-0">
                  {formatDateShort(act.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
