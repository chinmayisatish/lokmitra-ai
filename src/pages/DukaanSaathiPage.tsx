import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Package,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { ConfirmDialog, EmptyState } from '../components/BrandMark';
import { formatDateShort, formatINR } from '../i18n/languages';
import type { Customer, ExpenseRecord, Product, SaleRecord, UdhaarPayment } from '../types';

interface DukaanSaathiPageProps {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataMutated: () => Promise<void>;
}

type DukaanTab = 'sales' | 'customers' | 'udhaar' | 'expenses' | 'inventory';

export function DukaanSaathiPage({ onToast, onDataMutated }: DukaanSaathiPageProps) {
  const [tab, setTab] = useState<DukaanTab>('sales');
  const [salesPeriod, setSalesPeriod] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [udhaar, setUdhaar] = useState<UdhaarPayment[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Form states
  const [saleForm, setSaleForm] = useState({
    customer_id: '',
    customer_name: '',
    item_summary: '',
    amount: '',
    payment_type: 'cash' as 'cash' | 'upi' | 'udhaar',
    sale_date: new Date().toISOString().slice(0, 10),
  });

  const [customerForm, setCustomerForm] = useState({ id: null as number | null, name: '', phone: '', notes: '' });
  const [udhaarForm, setUdhaarForm] = useState({
    customer_id: '',
    amount: '',
    type: 'repayment' as 'credit' | 'repayment',
    note: '',
    payment_date: new Date().toISOString().slice(0, 10),
  });
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'Inventory Purchase',
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    category: 'Groceries',
    unit: 'pcs',
    unit_price: '',
    stock_qty: '',
    low_stock_threshold: '5',
  });

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sRes, cRes, uRes, eRes, pRes] = await Promise.all([
        fetch(`/api/dukaan/sales?period=${salesPeriod}`),
        fetch('/api/dukaan/customers'),
        fetch('/api/dukaan/udhaar'),
        fetch('/api/dukaan/expenses'),
        fetch('/api/dukaan/products'),
      ]);
      const [sData, cData, uData, eData, pData] = await Promise.all([
        sRes.json(),
        cRes.json(),
        uRes.json(),
        eRes.json(),
        pRes.json(),
      ]);
      setSales(sData.sales || []);
      setCustomers(cData.customers || []);
      setUdhaar(uData.payments || []);
      setExpenses(eData.expenses || []);
      setProducts(pData.products || []);
    } catch {
      onToast('error', 'Failed to load DukaanSaathi records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [salesPeriod]);

  const totalRevenue = sales.reduce((acc, s) => acc + s.amount, 0);
  const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
  const totalOutstandingUdhaar = customers.reduce((acc, c) => acc + Math.max(0, c.outstanding_balance), 0);
  const lowStockCount = products.filter((p) => p.stock_qty <= p.low_stock_threshold).length;

  const handleAddSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(saleForm.amount);
    if (!saleForm.item_summary.trim() || !Number.isFinite(amt) || amt <= 0) {
      onToast('error', 'Enter an item description and valid amount.');
      return;
    }

    setPendingConfirm({
      title: 'Confirm Financial Entry',
      description: `Record ₹${amt.toLocaleString('en-IN')} (${saleForm.payment_type.toUpperCase()}) sale for "${saleForm.item_summary}"?`,
      onConfirm: async () => {
        const res = await fetch('/api/dukaan/sales', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_id: saleForm.customer_id ? Number(saleForm.customer_id) : null,
            customer_name: saleForm.customer_name,
            item_summary: saleForm.item_summary,
            amount: amt,
            payment_type: saleForm.payment_type,
            sale_date: saleForm.sale_date,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to save sale.');
        setSaleForm({
          customer_id: '',
          customer_name: '',
          item_summary: '',
          amount: '',
          payment_type: 'cash',
          sale_date: new Date().toISOString().slice(0, 10),
        });
        onToast('success', 'Sale recorded successfully.');
        await loadAll();
        await onDataMutated();
      },
    });
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerForm.name.trim()) {
      onToast('error', 'Customer name is required.');
      return;
    }
    const isEdit = customerForm.id !== null;
    const url = isEdit ? `/api/dukaan/customers/${customerForm.id}` : '/api/dukaan/customers';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: customerForm.name,
        phone: customerForm.phone,
        notes: customerForm.notes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast('error', data.error || 'Failed to save customer.');
      return;
    }
    setCustomerForm({ id: null, name: '', phone: '', notes: '' });
    onToast('success', isEdit ? 'Customer updated.' : 'Customer added.');
    await loadAll();
    await onDataMutated();
  };

  const handleAddUdhaar = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(udhaarForm.amount);
    if (!udhaarForm.customer_id || !Number.isFinite(amt) || amt <= 0) {
      onToast('error', 'Select a customer and enter a valid amount.');
      return;
    }
    const cust = customers.find((c) => c.id === Number(udhaarForm.customer_id));
    setPendingConfirm({
      title: `Confirm Udhaar ${udhaarForm.type === 'repayment' ? 'Repayment' : 'Credit'}`,
      description: `Record ₹${amt.toLocaleString('en-IN')} ${udhaarForm.type} for ${cust?.name || 'Customer'}?`,
      onConfirm: async () => {
        const res = await fetch('/api/dukaan/udhaar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer_id: Number(udhaarForm.customer_id),
            amount: amt,
            type: udhaarForm.type,
            note: udhaarForm.note,
            payment_date: udhaarForm.payment_date,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to record udhaar.');
        setUdhaarForm({
          customer_id: '',
          amount: '',
          type: 'repayment',
          note: '',
          payment_date: new Date().toISOString().slice(0, 10),
        });
        onToast('success', 'Udhaar ledger updated.');
        await loadAll();
        await onDataMutated();
      },
    });
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expenseForm.amount);
    if (!expenseForm.title.trim() || !Number.isFinite(amt) || amt <= 0) {
      onToast('error', 'Enter expense title and positive amount.');
      return;
    }
    const res = await fetch('/api/dukaan/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...expenseForm, amount: amt }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast('error', data.error || 'Failed to add expense.');
      return;
    }
    setExpenseForm({
      title: '',
      category: 'Inventory Purchase',
      amount: '',
      expense_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    onToast('success', 'Expense recorded.');
    await loadAll();
    await onDataMutated();
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      onToast('error', 'Product name is required.');
      return;
    }
    const res = await fetch('/api/dukaan/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...productForm,
        unit_price: Number(productForm.unit_price || 0),
        stock_qty: Number(productForm.stock_qty || 0),
        low_stock_threshold: Number(productForm.low_stock_threshold || 5),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast('error', data.error || 'Failed to add product.');
      return;
    }
    setProductForm({
      name: '',
      sku: '',
      category: 'Groceries',
      unit: 'pcs',
      unit_price: '',
      stock_qty: '',
      low_stock_threshold: '5',
    });
    onToast('success', 'Product added to inventory.');
    await loadAll();
    await onDataMutated();
  };

  const adjustStock = async (productId: number, delta: number) => {
    const res = await fetch(`/api/dukaan/products/${productId}/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta_qty: delta, reason: delta > 0 ? 'Restock' : 'Stock sold/used' }),
    });
    if (res.ok) {
      onToast('success', 'Stock updated.');
      await loadAll();
      await onDataMutated();
    }
  };

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header & Summary */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">DukaanSaathi</h1>
          <p className="text-sm text-neutral-400">
            Persistent sales ledger, customer udhaar tracking, expenses, and stock inventory
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#181316] border border-[#34252B]">
          {(
            [
              { id: 'sales', label: 'Sales' },
              { id: 'customers', label: 'Customers' },
              { id: 'udhaar', label: 'Udhaar' },
              { id: 'expenses', label: 'Expenses' },
              { id: 'inventory', label: 'Inventory' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id ? 'bg-[#B5122B] text-white' : 'text-neutral-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Calculated KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Filtered Sales Revenue</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">{formatINR(totalRevenue)}</div>
        </div>
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Pending Udhaar Collections</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#E11D3F]">
            {formatINR(totalOutstandingUdhaar)}
          </div>
        </div>
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Total Recorded Expenses</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">{formatINR(totalExpenses)}</div>
        </div>
        <div className="rounded-xl border border-[#34252B] bg-[#181316] p-4">
          <div className="text-xs text-neutral-400">Low Stock Products</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-white">{lowStockCount}</div>
        </div>
      </div>

      {/* SALES TAB */}
      {tab === 'sales' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddSale} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Record New Sale</h2>

            <div>
              <label className="block text-xs text-neutral-400 mb-1">Items Sold *</label>
              <input
                type="text"
                required
                value={saleForm.item_summary}
                onChange={(e) => setSaleForm({ ...saleForm, item_summary: e.target.value })}
                placeholder="e.g. 2x Rice Bags, Cooking Oil"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={saleForm.amount}
                  onChange={(e) => setSaleForm({ ...saleForm, amount: e.target.value })}
                  placeholder="450"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Payment Mode</label>
                <select
                  value={saleForm.payment_type}
                  onChange={(e) =>
                    setSaleForm({ ...saleForm, payment_type: e.target.value as 'cash' | 'upi' | 'udhaar' })
                  }
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="udhaar">Udhaar (Credit)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-neutral-400 mb-1">Saved Customer (Optional)</label>
              <select
                value={saleForm.customer_id}
                onChange={(e) => setSaleForm({ ...saleForm, customer_id: e.target.value })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              >
                <option value="">Walk-in / Custom Name</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {!saleForm.customer_id && (
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Customer Name (Optional)</label>
                <input
                  type="text"
                  value={saleForm.customer_name}
                  onChange={(e) => setSaleForm({ ...saleForm, customer_name: e.target.value })}
                  placeholder="Walk-in Customer"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-neutral-400 mb-1">Sale Date</label>
              <input
                type="date"
                value={saleForm.sale_date}
                onChange={(e) => setSaleForm({ ...saleForm, sale_date: e.target.value })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Save Sale
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-white">Sales History</h2>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#09090B] border border-[#34252B]">
                {(['all', 'daily', 'weekly', 'monthly'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setSalesPeriod(p)}
                    className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors ${
                      salesPeriod === p ? 'bg-[#650D20] text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="h-40 rounded-lg bg-[#09090B] animate-pulse" />
            ) : sales.length === 0 ? (
              <EmptyState
                title="No sales recorded for this period"
                description="Use the form on the left—or speak to LokMitra Voice Assistant—to log your first sale."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                      <th className="py-2.5 pr-3 font-medium">Date</th>
                      <th className="py-2.5 pr-3 font-medium">Customer</th>
                      <th className="py-2.5 pr-3 font-medium">Items</th>
                      <th className="py-2.5 pr-3 font-medium">Mode</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#34252B]/60">
                    {sales.map((s) => (
                      <tr key={s.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-neutral-400">
                          {formatDateShort(s.sale_date)}
                        </td>
                        <td className="py-2.5 pr-3 text-white">
                          {s.customer_name}
                          {s.is_demo === 1 && (
                            <span className="ml-2 text-[10px] text-amber-400 font-semibold">DEMO DATA</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-neutral-300">{s.item_summary}</td>
                        <td className="py-2.5 pr-3 text-xs uppercase text-neutral-300">{s.payment_type}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-medium text-white">
                          {formatINR(s.amount)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Delete Sale Record',
                                description: `Delete sale "${s.item_summary}" (${formatINR(s.amount)})?`,
                                onConfirm: async () => {
                                  await fetch(`/api/dukaan/sales/${s.id}`, { method: 'DELETE' });
                                  onToast('info', 'Sale deleted.');
                                  await loadAll();
                                  await onDataMutated();
                                },
                              })
                            }
                            aria-label="Delete sale"
                            className="text-neutral-500 hover:text-[#E11D3F] transition-colors"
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
      )}

      {/* CUSTOMERS TAB */}
      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSaveCustomer} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">
              {customerForm.id ? 'Edit Customer' : 'Add Customer'}
            </h2>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Full Name / Shop *</label>
              <input
                type="text"
                required
                value={customerForm.name}
                onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                placeholder="Customer name"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Phone</label>
              <input
                type="text"
                value={customerForm.phone}
                onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })}
                placeholder="10-digit phone"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Notes</label>
              <textarea
                rows={2}
                value={customerForm.notes}
                onChange={(e) => setCustomerForm({ ...customerForm, notes: e.target.value })}
                placeholder="Address or credit terms"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
              >
                <Users className="w-4 h-4" />
                {customerForm.id ? 'Update Customer' : 'Add Customer'}
              </button>
              {customerForm.id && (
                <button
                  type="button"
                  onClick={() => setCustomerForm({ id: null, name: '', phone: '', notes: '' })}
                  className="px-3 py-2 text-xs rounded-lg border border-[#34252B] text-neutral-300 hover:text-white"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-semibold text-white">Customer Directory</h2>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search name or phone..."
                  className="rounded-lg border border-[#34252B] bg-[#09090B] pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <EmptyState
                title="No customers found"
                description="Add regular buyers to track sales history and udhaar credit balances."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                      <th className="py-2.5 pr-3 font-medium">Name</th>
                      <th className="py-2.5 pr-3 font-medium">Phone</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Total Sales</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Udhaar Balance</th>
                      <th className="py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#34252B]/60">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 text-white font-medium">
                          {c.name}
                          {c.is_demo === 1 && (
                            <span className="ml-2 text-[10px] text-amber-400 font-semibold">DEMO DATA</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-neutral-400">{c.phone || '—'}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-neutral-300">
                          {formatINR(c.total_sales)}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono tabular-nums font-semibold ${
                            c.outstanding_balance > 0 ? 'text-[#E11D3F]' : 'text-emerald-400'
                          }`}
                        >
                          {formatINR(Math.max(0, c.outstanding_balance))}
                        </td>
                        <td className="py-2.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              setCustomerForm({
                                id: c.id,
                                name: c.name,
                                phone: c.phone,
                                notes: c.notes,
                              })
                            }
                            aria-label="Edit customer"
                            className="text-neutral-400 hover:text-white transition-colors"
                          >
                            <Edit3 className="w-4 h-4 inline" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Delete Customer',
                                description: `Delete "${c.name}" and their udhaar ledger entries?`,
                                onConfirm: async () => {
                                  await fetch(`/api/dukaan/customers/${c.id}`, { method: 'DELETE' });
                                  onToast('info', 'Customer deleted.');
                                  await loadAll();
                                  await onDataMutated();
                                },
                              })
                            }
                            aria-label="Delete customer"
                            className="text-neutral-500 hover:text-[#E11D3F] transition-colors"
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
      )}

      {/* UDHAAR TAB */}
      {tab === 'udhaar' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddUdhaar} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Record Credit or Repayment</h2>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Customer *</label>
              <select
                required
                value={udhaarForm.customer_id}
                onChange={(e) => setUdhaarForm({ ...udhaarForm, customer_id: e.target.value })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Due: {formatINR(Math.max(0, c.outstanding_balance))})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Entry Type</label>
                <select
                  value={udhaarForm.type}
                  onChange={(e) => setUdhaarForm({ ...udhaarForm, type: e.target.value as 'credit' | 'repayment' })}
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
                >
                  <option value="repayment">Repayment Received</option>
                  <option value="credit">Credit Given</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={udhaarForm.amount}
                  onChange={(e) => setUdhaarForm({ ...udhaarForm, amount: e.target.value })}
                  placeholder="500"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Note</label>
              <input
                type="text"
                value={udhaarForm.note}
                onChange={(e) => setUdhaarForm({ ...udhaarForm, note: e.target.value })}
                placeholder="e.g. Partial UPI settlement"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
            >
              <Wallet className="w-4 h-4" />
              Record Udhaar Entry
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <h2 className="text-base font-semibold text-white mb-4">Customer-Wise Udhaar Payment History</h2>
            {udhaar.length === 0 ? (
              <EmptyState
                title="No udhaar entries yet"
                description="Credit sales and customer repayments will appear here with running balances."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                      <th className="py-2.5 pr-3 font-medium">Date</th>
                      <th className="py-2.5 pr-3 font-medium">Customer</th>
                      <th className="py-2.5 pr-3 font-medium">Type</th>
                      <th className="py-2.5 pr-3 font-medium">Note</th>
                      <th className="py-2.5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#34252B]/60">
                    {udhaar.map((u) => (
                      <tr key={u.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-neutral-400">
                          {formatDateShort(u.payment_date)}
                        </td>
                        <td className="py-2.5 pr-3 text-white">{u.customer_name || `#${u.customer_id}`}</td>
                        <td
                          className={`py-2.5 pr-3 text-xs font-medium uppercase ${
                            u.type === 'repayment' ? 'text-emerald-400' : 'text-[#E11D3F]'
                          }`}
                        >
                          {u.type}
                        </td>
                        <td className="py-2.5 pr-3 text-neutral-300">{u.note || '—'}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-medium text-white">
                          {u.type === 'repayment' ? '-' : '+'}
                          {formatINR(u.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXPENSES TAB */}
      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddExpense} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Log Business Expense</h2>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Expense Title *</label>
              <input
                type="text"
                required
                value={expenseForm.title}
                onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                placeholder="e.g. Shop Electricity Bill"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Category</label>
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
                >
                  <option>Inventory Purchase</option>
                  <option>Rent</option>
                  <option>Utilities</option>
                  <option>Logistics</option>
                  <option>Staff Wages</option>
                  <option>Operations</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="850"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Date</label>
              <input
                type="date"
                value={expenseForm.expense_date}
                onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })}
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-white">Expense History</h2>
              <span className="text-xs font-mono tabular-nums text-neutral-400">
                Profit Estimate: {formatINR(totalRevenue - totalExpenses)}
              </span>
            </div>
            {expenses.length === 0 ? (
              <EmptyState
                title="No expenses recorded"
                description="Log rent, stock restocking, utilities, or transport costs to estimate business profit."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                      <th className="py-2.5 pr-3 font-medium">Date</th>
                      <th className="py-2.5 pr-3 font-medium">Title</th>
                      <th className="py-2.5 pr-3 font-medium">Category</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#34252B]/60">
                    {expenses.map((ex) => (
                      <tr key={ex.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-neutral-400">
                          {formatDateShort(ex.expense_date)}
                        </td>
                        <td className="py-2.5 pr-3 text-white">
                          {ex.title}
                          {ex.is_demo === 1 && (
                            <span className="ml-2 text-[10px] text-amber-400 font-semibold">DEMO DATA</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-neutral-300">{ex.category}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-white">
                          {formatINR(ex.amount)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Delete Expense',
                                description: `Delete "${ex.title}" (${formatINR(ex.amount)})?`,
                                onConfirm: async () => {
                                  await fetch(`/api/dukaan/expenses/${ex.id}`, { method: 'DELETE' });
                                  onToast('info', 'Expense deleted.');
                                  await loadAll();
                                  await onDataMutated();
                                },
                              })
                            }
                            aria-label="Delete expense"
                            className="text-neutral-500 hover:text-[#E11D3F] transition-colors"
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
      )}

      {/* INVENTORY TAB */}
      {tab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddProduct} className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
            <h2 className="text-base font-semibold text-white">Add Product to Inventory</h2>
            <div>
              <label className="block text-xs text-neutral-400 mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={productForm.name}
                onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                placeholder="e.g. Toor Dal 1kg"
                className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Category</label>
                <input
                  type="text"
                  value={productForm.category}
                  onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Unit</label>
                <input
                  type="text"
                  value={productForm.unit}
                  onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                  placeholder="kg / pcs"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Price (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={productForm.unit_price}
                  onChange={(e) => setProductForm({ ...productForm, unit_price: e.target.value })}
                  placeholder="150"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Stock Qty</label>
                <input
                  type="number"
                  min="0"
                  value={productForm.stock_qty}
                  onChange={(e) => setProductForm({ ...productForm, stock_qty: e.target.value })}
                  placeholder="20"
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Low Alert</label>
                <input
                  type="number"
                  min="0"
                  value={productForm.low_stock_threshold}
                  onChange={(e) => setProductForm({ ...productForm, low_stock_threshold: e.target.value })}
                  className="w-full rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-[#E11D3F]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
            >
              <Package className="w-4 h-4" />
              Add Product
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-5">
            <h2 className="text-base font-semibold text-white mb-4">Stock & Low-Stock Alerts</h2>
            {products.length === 0 ? (
              <EmptyState
                title="No inventory items added"
                description="Add products to monitor stock counts and receive low-stock warnings."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#34252B] text-xs text-neutral-400">
                      <th className="py-2.5 pr-3 font-medium">Product</th>
                      <th className="py-2.5 pr-3 font-medium">Category</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Price</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Stock</th>
                      <th className="py-2.5 font-medium text-right">Adjust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#34252B]/60">
                    {products.map((p) => {
                      const isLow = p.stock_qty <= p.low_stock_threshold;
                      return (
                        <tr key={p.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pr-3 text-white font-medium">
                            {p.name}
                            {isLow && (
                              <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-amber-400 font-medium">
                                <AlertTriangle className="w-3 h-3" /> Low
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-neutral-400">{p.category}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-neutral-300">
                            {formatINR(p.unit_price)}
                          </td>
                          <td
                            className={`py-2.5 pr-3 text-right font-mono tabular-nums font-semibold ${
                              isLow ? 'text-amber-400' : 'text-white'
                            }`}
                          >
                            {p.stock_qty} {p.unit}
                          </td>
                          <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => adjustStock(p.id, -1)}
                              className="px-2 py-1 text-xs rounded border border-[#34252B] hover:border-[#E11D3F] text-neutral-200"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustStock(p.id, 1)}
                              className="px-2 py-1 text-xs rounded border border-[#34252B] hover:border-emerald-500 text-neutral-200"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  title: 'Remove Product',
                                  description: `Remove "${p.name}" from inventory?`,
                                  onConfirm: async () => {
                                    await fetch(`/api/dukaan/products/${p.id}`, { method: 'DELETE' });
                                    onToast('info', 'Product removed.');
                                    await loadAll();
                                    await onDataMutated();
                                  },
                                })
                              }
                              aria-label="Delete product"
                              className="ml-1 text-neutral-500 hover:text-[#E11D3F]"
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description || ''}
        destructive={pendingConfirm?.title.toLowerCase().includes('delete') || pendingConfirm?.title.toLowerCase().includes('remove')}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          const fn = pendingConfirm.onConfirm;
          setPendingConfirm(null);
          try {
            await fn();
          } catch (err) {
            onToast('error', err instanceof Error ? err.message : 'Operation failed.');
          }
        }}
      />
    </div>
  );
}
