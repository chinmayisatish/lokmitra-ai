import React, { useEffect, useState } from 'react';
import { Briefcase, CheckCircle2, Clock, Mic, Plus, Trash2, UserPlus } from 'lucide-react';
import { ConfirmDialog, EmptyState } from '../components/BrandMark';
import { formatDateShort, formatINR } from '../i18n/languages';
import type { ModuleId, WorkClient, WorkOrder, WorkProfile } from '../types';

interface KaamSaathiPageProps {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataMutated: () => Promise<void>;
  onNavigate: (module: ModuleId) => void;
}

export function KaamSaathiPage({ onToast, onDataMutated, onNavigate }: KaamSaathiPageProps) {
  const [workProfile, setWorkProfile] = useState<WorkProfile>({
    id: 1,
    title: 'Independent Service Provider',
    skills: '',
    hourly_rate: 0,
    availability: 'Available',
    bio: '',
    updated_at: '',
  });
  const [clients, setClients] = useState<WorkClient[]>([]);
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all');
  const [loading, setLoading] = useState(true);

  const [clientForm, setClientForm] = useState({ name: '', contact: '', organization: '' });
  const [orderForm, setOrderForm] = useState({
    client_id: '',
    client_name: '',
    title: '',
    status: 'in_progress' as 'pending' | 'in_progress' | 'completed',
    amount: '',
    paid_amount: '',
    hours_worked: '',
    due_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const [confirmDelete, setConfirmDelete] = useState<{
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadKaam = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/kaam');
      const data = await res.json();
      if (data.workProfile) setWorkProfile(data.workProfile);
      setClients(data.clients || []);
      setOrders(data.orders || []);
    } catch {
      onToast('error', 'Failed to load KaamSaathi data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKaam();
  }, []);

  const saveWorkProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/kaam/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workProfile),
    });
    if (res.ok) {
      onToast('success', 'Work profile saved.');
    } else {
      onToast('error', 'Failed to update work profile.');
    }
  };

  const addClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientForm.name.trim()) return;
    const res = await fetch('/api/kaam/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clientForm),
    });
    if (res.ok) {
      setClientForm({ name: '', contact: '', organization: '' });
      onToast('success', 'Client added.');
      await loadKaam();
    }
  };

  const addOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderForm.title.trim()) {
      onToast('error', 'Order title is required.');
      return;
    }
    const res = await fetch('/api/kaam/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...orderForm,
        client_id: orderForm.client_id ? Number(orderForm.client_id) : null,
        amount: Number(orderForm.amount || 0),
        paid_amount: Number(orderForm.paid_amount || 0),
        hours_worked: Number(orderForm.hours_worked || 0),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast('error', data.error || 'Failed to save work order.');
      return;
    }
    setOrderForm({
      client_id: '',
      client_name: '',
      title: '',
      status: 'in_progress',
      amount: '',
      paid_amount: '',
      hours_worked: '',
      due_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    onToast('success', 'Work order saved.');
    await loadKaam();
    await onDataMutated();
  };

  const updateOrderStatus = async (order: WorkOrder, status: 'pending' | 'in_progress' | 'completed') => {
    const res = await fetch(`/api/kaam/orders/${order.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        paid_amount: status === 'completed' && order.paid_amount === 0 ? order.amount : order.paid_amount,
      }),
    });
    if (res.ok) {
      onToast('success', `Order marked ${status.replace('_', ' ')}.`);
      await loadKaam();
      await onDataMutated();
    }
  };

  const totalEarned = orders.reduce((acc, o) => acc + o.paid_amount, 0);
  const totalPending = orders.reduce((acc, o) => acc + Math.max(0, o.amount - o.paid_amount), 0);
  const totalHours = orders.reduce((acc, o) => acc + o.hours_worked, 0);
  const filteredOrders = statusFilter === 'all' ? orders : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">KaamSaathi</h1>
          <p className="text-sm text-neutral-400">
            Organize freelance jobs, client orders, working hours, and earnings
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors whitespace-nowrap"
        >
          <Mic className="w-4 h-4" />
          Log Order by Voice
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Earnings Received</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">{formatINR(totalEarned)}</div>
        </div>
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Pending Collections</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#E11D3F]">{formatINR(totalPending)}</div>
        </div>
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Active / Completed</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">
            {orders.filter((o) => o.status !== 'completed').length} /{' '}
            {orders.filter((o) => o.status === 'completed').length}
          </div>
        </div>
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Logged Working Hours</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">{totalHours} hrs</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Work Order */}
        <form onSubmit={addOrder} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">New Work Order / Job</h2>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Job / Order Title *</label>
            <input
              type="text"
              required
              value={orderForm.title}
              onChange={(e) => setOrderForm({ ...orderForm, title: e.target.value })}
              placeholder="e.g. Home Electrical Wiring"
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>

          <div>
            <label className="block text-xs text-neutral-400 mb-1">Client</label>
            <select
              value={orderForm.client_id}
              onChange={(e) => setOrderForm({ ...orderForm, client_id: e.target.value })}
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            >
              <option value="">Direct Client / Custom Name</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {!orderForm.client_id && (
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Client Name</label>
              <input
                type="text"
                value={orderForm.client_name}
                onChange={(e) => setOrderForm({ ...orderForm, client_name: e.target.value })}
                placeholder="Direct Client"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Order Value (₹)</label>
              <input
                type="number"
                min="0"
                value={orderForm.amount}
                onChange={(e) => setOrderForm({ ...orderForm, amount: e.target.value })}
                placeholder="800"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Paid (₹)</label>
              <input
                type="number"
                min="0"
                value={orderForm.paid_amount}
                onChange={(e) => setOrderForm({ ...orderForm, paid_amount: e.target.value })}
                placeholder="400"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Hours</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={orderForm.hours_worked}
                onChange={(e) => setOrderForm({ ...orderForm, hours_worked: e.target.value })}
                placeholder="3"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Status</label>
              <select
                value={orderForm.status}
                onChange={(e) =>
                  setOrderForm({ ...orderForm, status: e.target.value as 'pending' | 'in_progress' | 'completed' })
                }
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              >
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Due Date</label>
              <input
                type="date"
                value={orderForm.due_date}
                onChange={(e) => setOrderForm({ ...orderForm, due_date: e.target.value })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
          >
            <Plus className="w-4 h-4" />
            Save Work Order
          </button>
        </form>

        {/* Orders Table */}
        <div className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-white">Work Orders & Jobs</h2>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#09090B] border border-[#34252B]">
              {(['all', 'pending', 'in_progress', 'completed'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors ${
                    statusFilter === s ? 'bg-[#650D20] text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {s.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="h-40 rounded-lg bg-[#09090B] animate-pulse" />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              title="No work orders found"
              description="Add a client job on the left or tell LokMitra Voice Assistant: “I completed two orders today and received 800 rupees.”"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                    <th className="py-2.5 pr-3 font-medium">Job / Client</th>
                    <th className="py-2.5 pr-3 font-medium">Status</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Hours</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Paid / Total</th>
                    <th className="py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#34252B]/60">
                  {filteredOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3">
                        <div className="font-medium text-white">
                          {o.title}
                          {o.is_demo === 1 && (
                            <span className="ml-2 text-[10px] text-amber-400 font-semibold">DEMO DATA</span>
                          )}
                        </div>
                        <div className="text-xs text-neutral-400">
                          {o.client_name || 'Direct Client'}
                          {o.due_date ? ` · Due ${formatDateShort(o.due_date)}` : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <select
                          aria-label="Update work order status"
                          value={o.status}
                          onChange={(e) =>
                            updateOrderStatus(o, e.target.value as 'pending' | 'in_progress' | 'completed')
                          }
                          className="rounded border border-[#34252B] bg-[#09090B] px-2 py-1 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-xs tabular-nums text-neutral-300">
                        {o.hours_worked}h
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-white">
                        {formatINR(o.paid_amount)} / {formatINR(o.amount)}
                      </td>
                      <td className="py-3 text-right space-x-2">
                        {o.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => updateOrderStatus(o, 'completed')}
                            title="Mark completed"
                            className="text-emerald-400 hover:text-emerald-300"
                          >
                            <CheckCircle2 className="w-4 h-4 inline" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              title: 'Delete Work Order',
                              description: `Delete "${o.title}"?`,
                              onConfirm: async () => {
                                await fetch(`/api/kaam/orders/${o.id}`, { method: 'DELETE' });
                                onToast('info', 'Work order deleted.');
                                await loadKaam();
                                await onDataMutated();
                              },
                            })
                          }
                          aria-label="Delete order"
                          className="text-neutral-500 hover:text-[#E11D3F]"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Work Profile + Clients Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveWorkProfile} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#E11D3F]" />
            <h2 className="text-base font-semibold text-white">Work Profile</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Service / Trade Title</label>
              <input
                type="text"
                value={workProfile.title}
                onChange={(e) => setWorkProfile({ ...workProfile, title: e.target.value })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Hourly / Base Rate (₹)</label>
              <input
                type="number"
                min="0"
                value={workProfile.hourly_rate}
                onChange={(e) => setWorkProfile({ ...workProfile, hourly_rate: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Skills</label>
            <input
              type="text"
              value={workProfile.skills}
              onChange={(e) => setWorkProfile({ ...workProfile, skills: e.target.value })}
              placeholder="e.g. Tailoring, Home Plumbing, Catering, Design"
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Bio / Availability</label>
            <input
              type="text"
              value={workProfile.availability}
              onChange={(e) => setWorkProfile({ ...workProfile, availability: e.target.value })}
              className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white transition-colors"
          >
            Save Work Profile
          </button>
        </form>

        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#E11D3F]" />
            <h2 className="text-base font-semibold text-white">Saved Work Clients</h2>
          </div>

          <form onSubmit={addClient} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={clientForm.name}
              onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
              placeholder="Client name *"
              className="rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
            />
            <input
              type="text"
              value={clientForm.contact}
              onChange={(e) => setClientForm({ ...clientForm, contact: e.target.value })}
              placeholder="Phone / contact"
              className="rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#B5122B] hover:bg-[#E11D3F] text-white"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Client
            </button>
          </form>

          {clients.length === 0 ? (
            <p className="text-xs text-neutral-400 py-4 text-center border border-dashed border-[#34252B] rounded-lg">
              No work clients saved yet.
            </p>
          ) : (
            <div className="divide-y divide-[#34252B] max-h-44 overflow-y-auto">
              {clients.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-white font-medium">{c.name}</span>
                    {c.contact && <span className="text-neutral-400 ml-2 font-mono">{c.contact}</span>}
                    {c.is_demo === 1 && <span className="ml-2 text-amber-400 font-semibold">DEMO DATA</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({
                        title: 'Delete Work Client',
                        description: `Remove client "${c.name}"?`,
                        onConfirm: async () => {
                          await fetch(`/api/kaam/clients/${c.id}`, { method: 'DELETE' });
                          onToast('info', 'Client deleted.');
                          await loadKaam();
                        },
                      })
                    }
                    className="text-neutral-500 hover:text-[#E11D3F]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete?.title || ''}
        description={confirmDelete?.description || ''}
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const fn = confirmDelete.onConfirm;
          setConfirmDelete(null);
          await fn();
        }}
      />
    </div>
  );
}
