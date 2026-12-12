import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Compass,
  History,
  LayoutDashboard,
  Menu,
  Mic,
  Plug,
  Search,
  Settings,
  ShoppingBag,
  Sprout,
  User,
  X,
} from 'lucide-react';
import { BrandLogo, ToastMessage, ToastStack } from './components/BrandMark';
import { LANGUAGES } from './i18n/languages';
import { DashboardPage } from './pages/DashboardPage';
import { DukaanSaathiPage } from './pages/DukaanSaathiPage';
import { ExploreSaathiPage } from './pages/ExploreSaathiPage';
import { KaamSaathiPage } from './pages/KaamSaathiPage';
import { MandiMitraPage } from './pages/MandiMitraPage';
import { SeekhoSaathiPage } from './pages/SeekhoSaathiPage';
import {
  ActivityHistoryPage,
  IntegrationsPage,
  ProfilePage,
  ReportsPage,
  SettingsPage,
} from './pages/SystemPages';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import type {
  DashboardData,
  LanguageCode,
  ModuleId,
  NotificationItem,
  UserProfile,
} from './types';

interface NavItem {
  id: ModuleId;
  icon: React.ComponentType<{ className?: string }>;
  group: 'core' | 'modules' | 'system';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', icon: LayoutDashboard, group: 'core' },
  { id: 'assistant', icon: Mic, group: 'core' },
  { id: 'dukaansaathi', icon: ShoppingBag, group: 'modules' },
  { id: 'mandimitra', icon: Sprout, group: 'modules' },
  { id: 'kaamsaathi', icon: Briefcase, group: 'modules' },
  { id: 'seekhosaathi', icon: BookOpen, group: 'modules' },
  { id: 'exploresaathi', icon: Compass, group: 'modules' },
  { id: 'activity', icon: History, group: 'system' },
  { id: 'reports', icon: BarChart3, group: 'system' },
  { id: 'integrations', icon: Plug, group: 'system' },
  { id: 'settings', icon: Settings, group: 'system' },
  { id: 'profile', icon: User, group: 'system' },
];

export default function App() {
  const [activePage, setActivePage] = useState<ModuleId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ type: string; module: ModuleId; title: string; subtitle: string; id: number }>
  >([]);
  const [searchFocused, setSearchFocused] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const fetchDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const [dashRes, notifRes] = await Promise.all([
        fetch('/api/dashboard'),
        fetch('/api/notifications'),
      ]);
      if (dashRes.ok) {
        const dash = (await dashRes.json()) as DashboardData;
        setDashboardData(dash);
        if (dash.profile?.preferred_language) {
          setLanguage(dash.profile.preferred_language as LanguageCode);
        }
      }
      if (notifRes.ok) {
        const nData = (await notifRes.json()) as { notifications: NotificationItem[] };
        setNotifications(nData.notifications || []);
      }
    } catch {
      addToast('error', 'Unable to connect to LokMitra AI backend.');
    } finally {
      setDashboardLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Global search handler across pages & database records
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const data = await res.json();
        const dbMatches = (data.results || []) as Array<{
          type: string;
          module: ModuleId;
          title: string;
          subtitle: string;
          id: number;
        }>;

        const pageMatches = NAV_ITEMS.filter((item) => {
          const label = LANGUAGES[language].navLabels[item.id].toLowerCase();
          return label.includes(q.toLowerCase()) || item.id.includes(q.toLowerCase());
        }).map((item, idx) => ({
          type: 'Page',
          module: item.id,
          title: LANGUAGES[language].navLabels[item.id],
          subtitle: 'Navigate to page',
          id: -100 - idx,
        }));

        setSearchResults([...pageMatches, ...dbMatches].slice(0, 8));
      } catch {
        setSearchResults([]);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [searchQuery, language]);

  const handleSaveProfile = async (patch: Partial<UserProfile>) => {
    const current = dashboardData?.profile;
    const payload = {
      user_name: patch.user_name ?? current?.user_name ?? 'Demo User',
      business_name: patch.business_name ?? current?.business_name ?? 'My Business',
      location: patch.location ?? current?.location ?? 'Not set',
      preferred_language: patch.preferred_language ?? language,
      voice_auto_speak: patch.voice_auto_speak ?? current?.voice_auto_speak ?? 1,
      voice_rate: patch.voice_rate ?? current?.voice_rate ?? 1.0,
      role_focus: patch.role_focus ?? current?.role_focus ?? 'Small Business & Multi-Module',
      phone: patch.phone ?? current?.phone ?? '',
      email: patch.email ?? current?.email ?? '',
    };

    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      addToast('error', 'Failed to save profile.');
      return;
    }
    if (patch.preferred_language) {
      setLanguage(patch.preferred_language);
    }
    await fetchDashboard();
  };

  const handleLanguageSwitch = async (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    await handleSaveProfile({ preferred_language: nextLang });
    addToast('info', `Language set to ${LANGUAGES[nextLang].nativeName}`);
  };

  const handleLoadDemo = async () => {
    const res = await fetch('/api/demo-data/load', { method: 'POST' });
    const data = await res.json();
    addToast(data.loaded ? 'success' : 'info', data.message);
    await fetchDashboard();
  };

  const handleClearDemo = async () => {
    const res = await fetch('/api/demo-data/clear', { method: 'POST' });
    const data = await res.json();
    addToast('info', data.message);
    await fetchDashboard();
  };

  const markAllNotificationsRead = async () => {
    await fetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;
  const langConfig = LANGUAGES[language];

  const navigateTo = (mod: ModuleId) => {
    setActivePage(mod);
    setMobileNavOpen(false);
    setSearchFocused(false);
    setNotifOpen(false);
  };

  const renderNavGroup = (group: 'core' | 'modules' | 'system', heading: string) => (
    <div className="space-y-1">
      {!sidebarCollapsed && (
        <div className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          {heading}
        </div>
      )}
      {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
        const Icon = item.icon;
        const active = activePage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigateTo(item.id)}
            title={sidebarCollapsed ? langConfig.navLabels[item.id] : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              active
                ? 'bg-gradient-to-r from-[#650D20] to-[#B5122B]/80 text-white'
                : 'text-neutral-300 hover:bg-white/[0.04] hover:text-white'
            } ${sidebarCollapsed ? 'justify-center' : ''}`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-neutral-400'}`} />
            {!sidebarCollapsed && (
              <span className="truncate whitespace-nowrap">{langConfig.navLabels[item.id]}</span>
            )}
          </button>
        );
      })}
    </div>
  );

  const profile: UserProfile = dashboardData?.profile ?? {
    id: 1,
    user_name: 'Demo User',
    business_name: 'My Business',
    location: 'Not set',
    preferred_language: language,
    voice_auto_speak: 1,
    voice_rate: 1.0,
    role_focus: 'Small Business & Multi-Module',
    phone: '',
    email: '',
    updated_at: '',
  };

  return (
    <div className="min-h-screen lokmitra-canvas text-[#FAFAFA] flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-[#34252B] bg-[#0D0A0C]/95 shrink-0 transition-all duration-150 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#34252B] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <BrandLogo size={34} />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-base font-bold tracking-tight text-white whitespace-nowrap">
                  LokMitra AI
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/5 transition-colors shrink-0"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-2">
          {renderNavGroup('core', 'Workspace')}
          {renderNavGroup('modules', 'Five Pillars')}
          {renderNavGroup('system', 'System & Analytics')}
        </nav>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#0D0A0C] border-r border-[#34252B] flex flex-col h-full z-10">
            <div className="h-16 px-4 border-b border-[#34252B] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={32} />
                <span className="text-base font-bold text-white">LokMitra AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-neutral-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                      active ? 'bg-[#B5122B] text-white' : 'text-neutral-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{langConfig.navLabels[item.id]}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#34252B] bg-[#09090B]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-2 rounded-lg border border-[#34252B] text-neutral-300 hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pages, customers, products, orders..."
                className="w-full rounded-lg border border-[#34252B] bg-[#181316] pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-[#E11D3F]"
              />
              {searchFocused && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-[#34252B] bg-[#181316] shadow-2xl overflow-hidden z-40">
                  {searchResults.map((res) => (
                    <button
                      key={`${res.type}-${res.id}`}
                      type="button"
                      onMouseDown={() => {
                        navigateTo(res.module);
                        setSearchQuery('');
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-white/[0.04] flex items-center justify-between gap-3 border-b border-[#34252B]/60 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">{res.title}</div>
                        <div className="text-xs text-neutral-400 truncate">{res.subtitle}</div>
                      </div>
                      <span className="text-[11px] text-[#E11D3F] font-medium shrink-0">{res.type}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <select
              aria-label="Global language selector"
              value={language}
              onChange={(e) => handleLanguageSwitch(e.target.value as LanguageCode)}
              className="rounded-lg border border-[#34252B] bg-[#181316] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
            >
              {Object.values(LANGUAGES).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName}
                </option>
              ))}
            </select>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg border border-[#34252B] bg-[#181316] hover:border-[#B5122B] text-neutral-300 hover:text-white transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D3F] text-[10px] font-mono font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-[#34252B] bg-[#181316] shadow-2xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#34252B] flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] text-[#E11D3F] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[#34252B]/60">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-neutral-400 text-center">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`p-3 text-xs ${n.is_read ? 'opacity-65' : 'bg-[#650D20]/15'}`}>
                          <div className="font-semibold text-white">{n.title}</div>
                          <div className="text-neutral-300 mt-0.5">{n.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Link */}
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#34252B] bg-[#181316] hover:border-[#B5122B] text-xs font-medium text-neutral-200 transition-colors whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5 text-[#E11D3F]" />
              <span className="max-w-[110px] truncate">{profile.user_name}</span>
            </button>

            {/* Primary Voice Shortcut */}
            <button
              type="button"
              onClick={() => navigateTo('assistant')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voice AI</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardPage
              data={dashboardData}
              loading={dashboardLoading}
              language={language}
              onNavigate={navigateTo}
              onRefresh={fetchDashboard}
              onLoadDemo={handleLoadDemo}
              onClearDemo={handleClearDemo}
            />
          )}
          {activePage === 'assistant' && (
            <VoiceAssistantPage
              language={language}
              voiceAutoSpeak={profile.voice_auto_speak === 1}
              voiceRate={profile.voice_rate || 1.0}
              onLanguageChange={handleLanguageSwitch}
              onToast={addToast}
              onDataMutated={fetchDashboard}
              onNavigate={navigateTo}
            />
          )}
          {activePage === 'dukaansaathi' && (
            <DukaanSaathiPage onToast={addToast} onDataMutated={fetchDashboard} />
          )}
          {activePage === 'mandimitra' && (
            <MandiMitraPage language={language} onToast={addToast} onNavigate={navigateTo} />
          )}
          {activePage === 'kaamsaathi' && (
            <KaamSaathiPage
              onToast={addToast}
              onDataMutated={fetchDashboard}
              onNavigate={navigateTo}
            />
          )}
          {activePage === 'seekhosaathi' && (
            <SeekhoSaathiPage
              language={language}
              onToast={addToast}
              onDataMutated={fetchDashboard}
            />
          )}
          {activePage === 'exploresaathi' && (
            <ExploreSaathiPage language={language} onToast={addToast} onNavigate={navigateTo} />
          )}
          {activePage === 'activity' && <ActivityHistoryPage onToast={addToast} />}
          {activePage === 'reports' && <ReportsPage onToast={addToast} />}
          {activePage === 'integrations' && <IntegrationsPage />}
          {activePage === 'settings' && (
            <SettingsPage
              profile={profile}
              demoDataCount={dashboardData?.demoDataCount || 0}
              onSaveProfile={handleSaveProfile}
              onLoadDemo={handleLoadDemo}
              onClearDemo={handleClearDemo}
              onToast={addToast}
            />
          )}
          {activePage === 'profile' && (
            <ProfilePage
              profile={profile}
              onSaveProfile={handleSaveProfile}
              onToast={addToast}
            />
          )}
        </main>
      </div>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
