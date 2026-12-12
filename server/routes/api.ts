import { Router } from 'express';
import {
  addNotification,
  clearDemoData,
  db,
  getDemoDataCount,
  loadDemoData,
  logActivity,
} from '../db.js';
import {
  generateSeekhoLesson,
  isGeminiConfigured,
  runVoiceAssistantQuery,
} from '../gemini.js';
import { fetchMandiPricesFromGov } from './mandi.js';

export const apiRouter = Router();

// --- Dashboard Aggregation ---
apiRouter.get('/dashboard', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const profile = db.prepare(`SELECT * FROM users_profile WHERE id = 1`).get();
  const demoDataCount = getDemoDataCount();

  const totalSalesRow = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM sales`).get() as { total: number };
  const todaySalesRow = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM sales WHERE sale_date = ?`).get(today) as { total: number };
  const totalExpensesRow = db.prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM expenses`).get() as { total: number };

  const udhaarRow = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'credit' THEN amount ELSE 0 END), 0) -
      COALESCE(SUM(CASE WHEN type = 'repayment' THEN amount ELSE 0 END), 0) AS pending
    FROM udhaar_payments
  `).get() as { pending: number };

  const lowStockRow = db.prepare(`SELECT COUNT(*) AS count FROM products WHERE stock_qty <= low_stock_threshold`).get() as { count: number };

  const workRow = db.prepare(`
    SELECT
      COUNT(CASE WHEN status IN ('pending', 'in_progress') THEN 1 END) AS activeOrders,
      COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completedOrders,
      COALESCE(SUM(paid_amount), 0) AS workEarningsPaid,
      COALESCE(SUM(CASE WHEN amount > paid_amount THEN amount - paid_amount ELSE 0 END), 0) AS workPendingPayments
    FROM work_orders
  `).get() as {
    activeOrders: number;
    completedOrders: number;
    workEarningsPaid: number;
    workPendingPayments: number;
  };

  const lessonsRow = db.prepare(`
    SELECT
      COUNT(CASE WHEN status = 'completed' THEN 1 END) AS completedLessons,
      COUNT(*) AS totalLessons
    FROM learning_lessons
  `).get() as { completedLessons: number; totalLessons: number };

  // Build 14-day cashflow chart series strictly from database records
  const days: string[] = [];
  for (let i = 13; i >= 0; i--) {
    days.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
  }

  const salesByDate = new Map<string, number>();
  for (const r of db.prepare(`SELECT sale_date AS d, COALESCE(SUM(amount), 0) AS t FROM sales GROUP BY sale_date`).all() as Array<{ d: string; t: number }>) {
    salesByDate.set(r.d, r.t);
  }
  const expByDate = new Map<string, number>();
  for (const r of db.prepare(`SELECT expense_date AS d, COALESCE(SUM(amount), 0) AS t FROM expenses GROUP BY expense_date`).all() as Array<{ d: string; t: number }>) {
    expByDate.set(r.d, r.t);
  }
  const workByDate = new Map<string, number>();
  for (const r of db.prepare(`SELECT substr(created_at, 1, 10) AS d, COALESCE(SUM(paid_amount), 0) AS t FROM work_orders GROUP BY substr(created_at, 1, 10)`).all() as Array<{ d: string; t: number }>) {
    workByDate.set(r.d, r.t);
  }

  const cashflowSeries = days.map((date) => ({
    date,
    sales: salesByDate.get(date) || 0,
    expenses: expByDate.get(date) || 0,
    workIncome: workByDate.get(date) || 0,
  }));

  const recentActivities = db.prepare(`SELECT * FROM activity_history ORDER BY id DESC LIMIT 12`).all();

  const mandiConfigured = Boolean(process.env.DATA_GOV_IN_API_KEY?.trim());

  res.json({
    profile,
    demoDataCount,
    metrics: {
      totalSales: totalSalesRow.total,
      todaySales: todaySalesRow.total,
      totalExpenses: totalExpensesRow.total,
      netProfitEstimate: totalSalesRow.total - totalExpensesRow.total,
      pendingUdhaar: Math.max(0, udhaarRow.pending),
      lowStockCount: lowStockRow.count,
      activeWorkOrders: workRow.activeOrders,
      completedWorkOrders: workRow.completedOrders,
      workEarningsPaid: workRow.workEarningsPaid,
      workPendingPayments: workRow.workPendingPayments,
      completedLessons: lessonsRow.completedLessons,
      totalLessons: lessonsRow.totalLessons,
    },
    cashflowSeries,
    recentActivities,
    mandiStatus: {
      configured: mandiConfigured,
      message: mandiConfigured
        ? 'AGMARKNET (data.gov.in) integration is active. Open MandiMitra to search live commodity prices.'
        : 'AGMARKNET (data.gov.in) API key is not configured. Live mandi prices are unavailable until DATA_GOV_IN_API_KEY is set.',
    },
  });
});

// --- Global Search ---
apiRouter.get('/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    return res.json({ results: [] });
  }
  const like = `%${q}%`;
  const customers = db.prepare(`SELECT id, name, phone FROM customers WHERE name LIKE ? OR phone LIKE ? LIMIT 5`).all(like, like) as Array<{ id: number; name: string; phone: string }>;
  const products = db.prepare(`SELECT id, name, category, stock_qty FROM products WHERE name LIKE ? OR category LIKE ? LIMIT 5`).all(like, like) as Array<{ id: number; name: string; category: string; stock_qty: number }>;
  const workOrders = db.prepare(`SELECT id, title, client_name, status FROM work_orders WHERE title LIKE ? OR client_name LIKE ? LIMIT 5`).all(like, like) as Array<{ id: number; title: string; client_name: string; status: string }>;
  const lessons = db.prepare(`SELECT id, title, category FROM learning_lessons WHERE title LIKE ? OR category LIKE ? LIMIT 5`).all(like, like) as Array<{ id: number; title: string; category: string }>;

  const results = [
    ...customers.map((c) => ({ type: 'Customer', module: 'dukaansaathi', title: c.name, subtitle: c.phone || 'Customer record', id: c.id })),
    ...products.map((p) => ({ type: 'Product', module: 'dukaansaathi', title: p.name, subtitle: `${p.category} · Stock: ${p.stock_qty}`, id: p.id })),
    ...workOrders.map((w) => ({ type: 'Work Order', module: 'kaamsaathi', title: w.title, subtitle: `${w.client_name || 'Client'} · ${w.status}`, id: w.id })),
    ...lessons.map((l) => ({ type: 'Lesson', module: 'seekhosaathi', title: l.title, subtitle: l.category, id: l.id })),
  ];
  res.json({ results });
});

// --- Profile & Settings ---
apiRouter.get('/profile', (_req, res) => {
  const profile = db.prepare(`SELECT * FROM users_profile WHERE id = 1`).get();
  res.json(profile);
});

apiRouter.put('/profile', (req, res) => {
  const {
    user_name,
    business_name,
    location,
    preferred_language,
    voice_auto_speak,
    voice_rate,
    role_focus,
    phone,
    email,
  } = req.body as Record<string, unknown>;

  const cleanName = typeof user_name === 'string' && user_name.trim() ? user_name.trim().slice(0, 80) : 'Demo User';
  const cleanBiz = typeof business_name === 'string' && business_name.trim() ? business_name.trim().slice(0, 100) : 'My Business';
  const cleanLoc = typeof location === 'string' && location.trim() ? location.trim().slice(0, 100) : 'Not set';
  const validLangs = ['en', 'kn', 'hi', 'ta', 'te'];
  const cleanLang = typeof preferred_language === 'string' && validLangs.includes(preferred_language) ? preferred_language : 'en';
  const autoSpeak = voice_auto_speak === false || voice_auto_speak === 0 ? 0 : 1;
  const rate = typeof voice_rate === 'number' && voice_rate >= 0.6 && voice_rate <= 1.5 ? voice_rate : 1.0;

  db.prepare(`
    UPDATE users_profile
    SET user_name = ?, business_name = ?, location = ?, preferred_language = ?,
        voice_auto_speak = ?, voice_rate = ?, role_focus = ?, phone = ?, email = ?,
        updated_at = datetime('now')
    WHERE id = 1
  `).run(
    cleanName,
    cleanBiz,
    cleanLoc,
    cleanLang,
    autoSpeak,
    rate,
    typeof role_focus === 'string' ? role_focus.slice(0, 80) : 'Small Business & Multi-Module',
    typeof phone === 'string' ? phone.slice(0, 30) : '',
    typeof email === 'string' ? email.slice(0, 100) : ''
  );

  logActivity('profile', 'update_profile', `Updated profile for ${cleanName} (${cleanBiz})`, 'user');
  const updated = db.prepare(`SELECT * FROM users_profile WHERE id = 1`).get();
  res.json(updated);
});

apiRouter.get('/settings', (_req, res) => {
  const rows = db.prepare(`SELECT key, value FROM app_settings`).all() as Array<{ key: string; value: string }>;
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.key] = r.value;
  res.json({ settings, demoDataCount: getDemoDataCount() });
});

apiRouter.put('/settings', (req, res) => {
  const { settings } = req.body as { settings?: Record<string, string> };
  if (!settings || typeof settings !== 'object') {
    return res.status(400).json({ error: 'Invalid settings payload.' });
  }
  const stmt = db.prepare(`
    INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  const tx = db.transaction(() => {
    for (const [k, v] of Object.entries(settings)) {
      if (typeof k === 'string' && typeof v === 'string') {
        stmt.run(k.slice(0, 50), v.slice(0, 200));
      }
    }
  });
  tx();
  logActivity('settings', 'update_settings', 'Updated application preferences', 'user');
  res.json({ ok: true });
});

apiRouter.post('/demo-data/load', (_req, res) => {
  const result = loadDemoData();
  res.json({ ...result, demoDataCount: getDemoDataCount() });
});

apiRouter.post('/demo-data/clear', (_req, res) => {
  const result = clearDemoData();
  res.json({ ...result, demoDataCount: getDemoDataCount() });
});

// --- DukaanSaathi: Sales ---
apiRouter.get('/dukaan/sales', (req, res) => {
  const period = typeof req.query.period === 'string' ? req.query.period : 'all';
  let where = '';
  if (period === 'daily') {
    where = `WHERE sale_date = date('now')`;
  } else if (period === 'weekly') {
    where = `WHERE sale_date >= date('now', '-6 days')`;
  } else if (period === 'monthly') {
    where = `WHERE sale_date >= date('now', '-29 days')`;
  }
  const sales = db.prepare(`SELECT * FROM sales ${where} ORDER BY sale_date DESC, id DESC`).all();
  res.json({ sales });
});

apiRouter.post('/dukaan/sales', (req, res) => {
  const { customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes } = req.body as Record<string, unknown>;
  const numAmount = Number(amount);
  if (typeof item_summary !== 'string' || !item_summary.trim()) {
    return res.status(400).json({ error: 'Item summary is required.' });
  }
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0.' });
  }
  const validPaymentTypes = ['cash', 'upi', 'udhaar'];
  const pType = typeof payment_type === 'string' && validPaymentTypes.includes(payment_type) ? payment_type : 'cash';
  const sDate = typeof sale_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sale_date) ? sale_date : new Date().toISOString().slice(0, 10);

  let resolvedCustomerId: number | null = customer_id ? Number(customer_id) : null;
  let resolvedCustomerName = typeof customer_name === 'string' && customer_name.trim() ? customer_name.trim() : 'Walk-in Customer';

  if (resolvedCustomerId) {
    const cust = db.prepare(`SELECT id, name FROM customers WHERE id = ?`).get(resolvedCustomerId) as { id: number; name: string } | undefined;
    if (cust) resolvedCustomerName = cust.name;
    else resolvedCustomerId = null;
  }

  const tx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO sales (customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).run(resolvedCustomerId, resolvedCustomerName, item_summary.trim(), numAmount, pType, sDate, typeof notes === 'string' ? notes.trim() : '');

    if (pType === 'udhaar') {
      if (!resolvedCustomerId) {
        const createdCust = db.prepare(`INSERT INTO customers (name, phone, notes, is_demo) VALUES (?, '', 'Auto-created from udhaar sale', 0)`).run(resolvedCustomerName);
        resolvedCustomerId = Number(createdCust.lastInsertRowid);
        db.prepare(`UPDATE sales SET customer_id = ? WHERE id = ?`).run(resolvedCustomerId, info.lastInsertRowid);
      }
      db.prepare(`
        INSERT INTO udhaar_payments (customer_id, amount, type, note, payment_date, is_demo)
        VALUES (?, ?, 'credit', ?, ?, 0)
      `).run(resolvedCustomerId, numAmount, `Udhaar sale: ${item_summary.trim()}`, sDate);
    }

    logActivity('dukaansaathi', 'add_sale', `Recorded ₹${numAmount} (${pType.toUpperCase()}) sale: ${item_summary.trim()}`, 'user');
    return db.prepare(`SELECT * FROM sales WHERE id = ?`).get(info.lastInsertRowid);
  });

  const created = tx();
  res.status(201).json(created);
});

apiRouter.delete('/dukaan/sales/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM sales WHERE id = ?`).get(id) as { item_summary: string; amount: number } | undefined;
  if (!existing) return res.status(404).json({ error: 'Sale record not found.' });
  db.prepare(`DELETE FROM sales WHERE id = ?`).run(id);
  logActivity('dukaansaathi', 'delete_sale', `Deleted sale ₹${existing.amount} (${existing.item_summary})`, 'user');
  res.json({ ok: true });
});

// --- DukaanSaathi: Customers & Udhaar ---
apiRouter.get('/dukaan/customers', (_req, res) => {
  const customers = db.prepare(`
    SELECT
      c.*,
      COALESCE((SELECT SUM(CASE WHEN u.type = 'credit' THEN u.amount ELSE -u.amount END) FROM udhaar_payments u WHERE u.customer_id = c.id), 0) AS outstanding_balance,
      COALESCE((SELECT SUM(s.amount) FROM sales s WHERE s.customer_id = c.id), 0) AS total_sales
    FROM customers c
    ORDER BY c.id DESC
  `).all();
  res.json({ customers });
});

apiRouter.post('/dukaan/customers', (req, res) => {
  const { name, phone, notes } = req.body as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Customer name is required.' });
  }
  const info = db.prepare(`INSERT INTO customers (name, phone, notes, is_demo) VALUES (?, ?, ?, 0)`).run(
    name.trim(),
    typeof phone === 'string' ? phone.trim() : '',
    typeof notes === 'string' ? notes.trim() : ''
  );
  logActivity('dukaansaathi', 'add_customer', `Added customer: ${name.trim()}`, 'user');
  const created = db.prepare(`SELECT *, 0 AS outstanding_balance, 0 AS total_sales FROM customers WHERE id = ?`).get(info.lastInsertRowid);
  res.status(201).json(created);
});

apiRouter.put('/dukaan/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name, phone, notes } = req.body as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Customer name is required.' });
  }
  const result = db.prepare(`UPDATE customers SET name = ?, phone = ?, notes = ? WHERE id = ?`).run(
    name.trim(),
    typeof phone === 'string' ? phone.trim() : '',
    typeof notes === 'string' ? notes.trim() : '',
    id
  );
  if (result.changes === 0) return res.status(404).json({ error: 'Customer not found.' });
  logActivity('dukaansaathi', 'update_customer', `Updated customer: ${name.trim()}`, 'user');
  res.json({ ok: true });
});

apiRouter.delete('/dukaan/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT name FROM customers WHERE id = ?`).get(id) as { name: string } | undefined;
  if (!existing) return res.status(404).json({ error: 'Customer not found.' });
  db.prepare(`DELETE FROM customers WHERE id = ?`).run(id);
  logActivity('dukaansaathi', 'delete_customer', `Deleted customer: ${existing.name}`, 'user');
  res.json({ ok: true });
});

apiRouter.get('/dukaan/udhaar', (req, res) => {
  const customerId = req.query.customerId ? Number(req.query.customerId) : null;
  const rows = customerId
    ? db.prepare(`
        SELECT u.*, c.name AS customer_name
        FROM udhaar_payments u
        JOIN customers c ON c.id = u.customer_id
        WHERE u.customer_id = ?
        ORDER BY u.payment_date DESC, u.id DESC
      `).all(customerId)
    : db.prepare(`
        SELECT u.*, c.name AS customer_name
        FROM udhaar_payments u
        JOIN customers c ON c.id = u.customer_id
        ORDER BY u.payment_date DESC, u.id DESC
      `).all();
  res.json({ payments: rows });
});

apiRouter.post('/dukaan/udhaar', (req, res) => {
  const { customer_id, amount, type, note, payment_date } = req.body as Record<string, unknown>;
  const cid = Number(customer_id);
  const numAmount = Number(amount);
  if (!cid || !Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Valid customer and positive amount are required.' });
  }
  const cust = db.prepare(`SELECT id, name FROM customers WHERE id = ?`).get(cid) as { id: number; name: string } | undefined;
  if (!cust) return res.status(404).json({ error: 'Customer not found.' });

  const entryType = type === 'repayment' ? 'repayment' : 'credit';
  const pDate = typeof payment_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payment_date) ? payment_date : new Date().toISOString().slice(0, 10);

  const info = db.prepare(`
    INSERT INTO udhaar_payments (customer_id, amount, type, note, payment_date, is_demo)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(cid, numAmount, entryType, typeof note === 'string' ? note.trim() : '', pDate);

  logActivity(
    'dukaansaathi',
    entryType === 'repayment' ? 'udhaar_repayment' : 'udhaar_credit',
    `${entryType === 'repayment' ? 'Collected repayment' : 'Recorded credit'} of ₹${numAmount} for ${cust.name}`,
    'user'
  );

  res.status(201).json({ id: info.lastInsertRowid });
});

// --- DukaanSaathi: Expenses ---
apiRouter.get('/dukaan/expenses', (_req, res) => {
  const expenses = db.prepare(`SELECT * FROM expenses ORDER BY expense_date DESC, id DESC`).all();
  res.json({ expenses });
});

apiRouter.post('/dukaan/expenses', (req, res) => {
  const { title, category, amount, expense_date, notes } = req.body as Record<string, unknown>;
  const numAmount = Number(amount);
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Expense title is required.' });
  }
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Expense amount must be greater than 0.' });
  }
  const eDate = typeof expense_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expense_date) ? expense_date : new Date().toISOString().slice(0, 10);
  const cat = typeof category === 'string' && category.trim() ? category.trim() : 'Operations';

  const info = db.prepare(`
    INSERT INTO expenses (title, category, amount, expense_date, notes, is_demo)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(title.trim(), cat, numAmount, eDate, typeof notes === 'string' ? notes.trim() : '');

  logActivity('dukaansaathi', 'add_expense', `Logged ₹${numAmount} expense: ${title.trim()} (${cat})`, 'user');
  const created = db.prepare(`SELECT * FROM expenses WHERE id = ?`).get(info.lastInsertRowid);
  res.status(201).json(created);
});

apiRouter.delete('/dukaan/expenses/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT title, amount FROM expenses WHERE id = ?`).get(id) as { title: string; amount: number } | undefined;
  if (!existing) return res.status(404).json({ error: 'Expense not found.' });
  db.prepare(`DELETE FROM expenses WHERE id = ?`).run(id);
  logActivity('dukaansaathi', 'delete_expense', `Deleted expense ₹${existing.amount} (${existing.title})`, 'user');
  res.json({ ok: true });
});

// --- DukaanSaathi: Products & Inventory ---
apiRouter.get('/dukaan/products', (_req, res) => {
  const products = db.prepare(`SELECT * FROM products ORDER BY id DESC`).all();
  const movements = db.prepare(`
    SELECT m.*, p.name AS product_name
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    ORDER BY m.id DESC LIMIT 30
  `).all();
  res.json({ products, movements });
});

apiRouter.post('/dukaan/products', (req, res) => {
  const { name, sku, category, unit, unit_price, stock_qty, low_stock_threshold } = req.body as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Product name is required.' });
  }
  const price = Number(unit_price || 0);
  const qty = Number(stock_qty || 0);
  const threshold = Number(low_stock_threshold ?? 5);

  const info = db.prepare(`
    INSERT INTO products (name, sku, category, unit, unit_price, stock_qty, low_stock_threshold, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    name.trim(),
    typeof sku === 'string' ? sku.trim() : '',
    typeof category === 'string' && category.trim() ? category.trim() : 'General',
    typeof unit === 'string' && unit.trim() ? unit.trim() : 'pcs',
    Number.isFinite(price) ? price : 0,
    Number.isFinite(qty) ? qty : 0,
    Number.isFinite(threshold) ? threshold : 5
  );

  if (qty !== 0) {
    db.prepare(`INSERT INTO stock_movements (product_id, delta_qty, reason) VALUES (?, ?, ?)`).run(info.lastInsertRowid, qty, 'Initial stock');
  }
  logActivity('dukaansaathi', 'add_product', `Added product "${name.trim()}" (${qty} in stock)`, 'user');
  const created = db.prepare(`SELECT * FROM products WHERE id = ?`).get(info.lastInsertRowid);
  res.status(201).json(created);
});

apiRouter.post('/dukaan/products/:id/adjust', (req, res) => {
  const id = Number(req.params.id);
  const { delta_qty, reason } = req.body as Record<string, unknown>;
  const delta = Number(delta_qty);
  if (!Number.isFinite(delta) || delta === 0) {
    return res.status(400).json({ error: 'Non-zero stock adjustment quantity is required.' });
  }
  const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id) as { id: number; name: string; stock_qty: number } | undefined;
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const newQty = Math.max(0, product.stock_qty + delta);
  const tx = db.transaction(() => {
    db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?`).run(newQty, id);
    db.prepare(`INSERT INTO stock_movements (product_id, delta_qty, reason) VALUES (?, ?, ?)`).run(id, delta, typeof reason === 'string' && reason.trim() ? reason.trim() : 'Manual stock update');
    logActivity('dukaansaathi', 'adjust_stock', `Updated stock for "${product.name}": ${delta > 0 ? '+' : ''}${delta} (new: ${newQty})`, 'user');
  });
  tx();
  const updated = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
  res.json(updated);
});

apiRouter.delete('/dukaan/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const product = db.prepare(`SELECT name FROM products WHERE id = ?`).get(id) as { name: string } | undefined;
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
  logActivity('dukaansaathi', 'delete_product', `Removed product: ${product.name}`, 'user');
  res.json({ ok: true });
});

// --- KaamSaathi ---
apiRouter.get('/kaam', (_req, res) => {
  const workProfile = db.prepare(`SELECT * FROM work_profiles WHERE id = 1`).get();
  const clients = db.prepare(`SELECT * FROM work_clients ORDER BY id DESC`).all();
  const orders = db.prepare(`SELECT * FROM work_orders ORDER BY id DESC`).all();
  res.json({ workProfile, clients, orders });
});

apiRouter.put('/kaam/profile', (req, res) => {
  const { title, skills, hourly_rate, availability, bio } = req.body as Record<string, unknown>;
  db.prepare(`
    UPDATE work_profiles
    SET title = ?, skills = ?, hourly_rate = ?, availability = ?, bio = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(
    typeof title === 'string' && title.trim() ? title.trim() : 'Independent Service Provider',
    typeof skills === 'string' ? skills.trim() : '',
    Number(hourly_rate || 0),
    typeof availability === 'string' && availability.trim() ? availability.trim() : 'Available',
    typeof bio === 'string' ? bio.trim() : ''
  );
  logActivity('kaamsaathi', 'update_work_profile', 'Updated KaamSaathi work profile', 'user');
  res.json(db.prepare(`SELECT * FROM work_profiles WHERE id = 1`).get());
});

apiRouter.post('/kaam/clients', (req, res) => {
  const { name, contact, organization } = req.body as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Client name is required.' });
  }
  const info = db.prepare(`INSERT INTO work_clients (name, contact, organization, is_demo) VALUES (?, ?, ?, 0)`).run(
    name.trim(),
    typeof contact === 'string' ? contact.trim() : '',
    typeof organization === 'string' ? organization.trim() : ''
  );
  logActivity('kaamsaathi', 'add_client', `Added work client: ${name.trim()}`, 'user');
  res.status(201).json(db.prepare(`SELECT * FROM work_clients WHERE id = ?`).get(info.lastInsertRowid));
});

apiRouter.delete('/kaam/clients/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT name FROM work_clients WHERE id = ?`).get(id) as { name: string } | undefined;
  if (!existing) return res.status(404).json({ error: 'Client not found.' });
  db.prepare(`DELETE FROM work_clients WHERE id = ?`).run(id);
  logActivity('kaamsaathi', 'delete_client', `Deleted work client: ${existing.name}`, 'user');
  res.json({ ok: true });
});

apiRouter.post('/kaam/orders', (req, res) => {
  const { client_id, client_name, title, status, amount, paid_amount, hours_worked, due_date, notes } = req.body as Record<string, unknown>;
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Work order title is required.' });
  }
  const validStatus = ['pending', 'in_progress', 'completed'];
  const cleanStatus = typeof status === 'string' && validStatus.includes(status) ? status : 'pending';
  const totalAmt = Number(amount || 0);
  const paidAmt = Number(paid_amount || 0);
  const hrs = Number(hours_worked || 0);

  let resolvedClientId: number | null = client_id ? Number(client_id) : null;
  let resolvedClientName = typeof client_name === 'string' && client_name.trim() ? client_name.trim() : 'Direct Client';
  if (resolvedClientId) {
    const client = db.prepare(`SELECT id, name FROM work_clients WHERE id = ?`).get(resolvedClientId) as { id: number; name: string } | undefined;
    if (client) resolvedClientName = client.name;
    else resolvedClientId = null;
  }

  const completedAt = cleanStatus === 'completed' ? new Date().toISOString().slice(0, 10) : null;

  const info = db.prepare(`
    INSERT INTO work_orders (client_id, client_name, title, status, amount, paid_amount, hours_worked, due_date, notes, is_demo, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    resolvedClientId,
    resolvedClientName,
    title.trim(),
    cleanStatus,
    totalAmt,
    paidAmt,
    hrs,
    typeof due_date === 'string' ? due_date : '',
    typeof notes === 'string' ? notes.trim() : '',
    completedAt
  );

  logActivity('kaamsaathi', 'add_work_order', `Created work order "${title.trim()}" (₹${totalAmt}, status: ${cleanStatus})`, 'user');
  res.status(201).json(db.prepare(`SELECT * FROM work_orders WHERE id = ?`).get(info.lastInsertRowid));
});

apiRouter.put('/kaam/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM work_orders WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'Work order not found.' });

  const { title, status, amount, paid_amount, hours_worked, due_date, notes } = req.body as Record<string, unknown>;
  const validStatus = ['pending', 'in_progress', 'completed'];
  const cleanStatus = typeof status === 'string' && validStatus.includes(status) ? status : String(existing.status);
  const completedAt = cleanStatus === 'completed' ? (existing.completed_at || new Date().toISOString().slice(0, 10)) : null;

  db.prepare(`
    UPDATE work_orders
    SET title = ?, status = ?, amount = ?, paid_amount = ?, hours_worked = ?, due_date = ?, notes = ?, completed_at = ?
    WHERE id = ?
  `).run(
    typeof title === 'string' && title.trim() ? title.trim() : existing.title,
    cleanStatus,
    amount !== undefined ? Number(amount) : existing.amount,
    paid_amount !== undefined ? Number(paid_amount) : existing.paid_amount,
    hours_worked !== undefined ? Number(hours_worked) : existing.hours_worked,
    typeof due_date === 'string' ? due_date : existing.due_date,
    typeof notes === 'string' ? notes.trim() : existing.notes,
    completedAt,
    id
  );

  logActivity('kaamsaathi', 'update_work_order', `Updated work order #${id} (${cleanStatus})`, 'user');
  res.json(db.prepare(`SELECT * FROM work_orders WHERE id = ?`).get(id));
});

apiRouter.delete('/kaam/orders/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT title FROM work_orders WHERE id = ?`).get(id) as { title: string } | undefined;
  if (!existing) return res.status(404).json({ error: 'Work order not found.' });
  db.prepare(`DELETE FROM work_orders WHERE id = ?`).run(id);
  logActivity('kaamsaathi', 'delete_work_order', `Deleted work order: ${existing.title}`, 'user');
  res.json({ ok: true });
});

// --- SeekhoSaathi ---
apiRouter.get('/seekho/lessons', (_req, res) => {
  const lessons = db.prepare(`SELECT * FROM learning_lessons ORDER BY id DESC`).all();
  res.json({ lessons });
});

apiRouter.post('/seekho/generate', async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is not configured. Configure it to generate SeekhoSaathi lessons.' });
    }
    const { topic, category = 'Workplace Communication', language = 'en', difficulty = 'Beginner' } = req.body as Record<string, string>;
    if (!topic || !topic.trim()) {
      return res.status(400).json({ error: 'Please enter a learning topic.' });
    }

    const generated = await generateSeekhoLesson({
      topic: topic.trim(),
      category,
      language,
      difficulty,
    });

    const info = db.prepare(`
      INSERT INTO learning_lessons (topic_key, title, category, language, difficulty, content_json, status, is_ai_generated)
      VALUES (?, ?, ?, ?, ?, ?, 'in_progress', 1)
    `).run(
      topic.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 60),
      generated.title || topic.trim(),
      category,
      language,
      difficulty,
      JSON.stringify(generated)
    );

    logActivity('seekhosaathi', 'generate_lesson', `Generated AI lesson: ${generated.title || topic.trim()}`, 'ai_generated');
    const created = db.prepare(`SELECT * FROM learning_lessons WHERE id = ?`).get(info.lastInsertRowid);
    res.status(201).json(created);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate lesson.';
    res.status(500).json({ error: message });
  }
});

apiRouter.put('/seekho/lessons/:id/complete', (req, res) => {
  const id = Number(req.params.id);
  const { score = 100 } = req.body as { score?: number };
  const existing = db.prepare(`SELECT title FROM learning_lessons WHERE id = ?`).get(id) as { title: string } | undefined;
  if (!existing) return res.status(404).json({ error: 'Lesson not found.' });

  db.prepare(`
    UPDATE learning_lessons SET status = 'completed', score = ?, completed_at = datetime('now') WHERE id = ?
  `).run(Math.min(100, Math.max(0, Number(score))), id);

  logActivity('seekhosaathi', 'complete_lesson', `Completed lesson "${existing.title}" (Score: ${score}%)`, 'user');
  res.json(db.prepare(`SELECT * FROM learning_lessons WHERE id = ?`).get(id));
});

apiRouter.delete('/seekho/lessons/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM learning_lessons WHERE id = ?`).run(id);
  res.json({ ok: true });
});

// --- Voice-First AI Assistant ---
apiRouter.get('/assistant/conversations', (_req, res) => {
  const conversations = db.prepare(`SELECT * FROM conversations ORDER BY updated_at DESC, id DESC`).all();
  res.json({ conversations });
});

apiRouter.get('/assistant/conversations/:id/messages', (req, res) => {
  const id = Number(req.params.id);
  const messages = db.prepare(`SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY id ASC`).all(id);
  res.json({ messages });
});

apiRouter.delete('/assistant/conversations/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM conversations WHERE id = ?`).run(id);
  res.json({ ok: true });
});

apiRouter.post('/assistant/query', async (req, res) => {
  try {
    const { text, language = 'en', autoDetect = true, conversationId } = req.body as {
      text?: string;
      language?: string;
      autoDetect?: boolean;
      conversationId?: number | null;
    };

    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Please speak or type a message.' });
    }

    if (!isGeminiConfigured()) {
      return res.status(400).json({
        error: 'GEMINI_API_KEY is not configured in the server environment. Voice AI responses require Gemini API access.',
      });
    }

    let convId = conversationId ? Number(conversationId) : null;
    if (!convId) {
      const created = db.prepare(`INSERT INTO conversations (title, language) VALUES (?, ?)`).run(
        text.trim().slice(0, 50),
        language
      );
      convId = Number(created.lastInsertRowid);
    }

    db.prepare(`
      INSERT INTO conversation_messages (conversation_id, role, content, language, detected_module, source_label)
      VALUES (?, 'user', ?, ?, 'general', 'User Voice/Text')
    `).run(convId, text.trim(), language);

    // Check if user is asking about mandi/crop prices and try live AGMARKNET fetch if configured
    let mandiLiveNote = '';
    const lower = text.toLowerCase();
    if (/mandi|price|tomato|onion|potato|rice|wheat|paddy|crop|rate|market|ಬೆಲೆ|ಟೊಮೆಟೊ|ಮಂಡಿ|दाम|टमाटर|மண்டி|ధర/.test(lower)) {
      let commodityGuess = '';
      if (/tomato|ಟೊಮೆಟೊ|टमाटर/.test(lower)) commodityGuess = 'Tomato';
      else if (/onion|ಈರುಳ್ಳಿ|प्याज/.test(lower)) commodityGuess = 'Onion';
      else if (/potato|ಆಲೂಗಡ್ಡೆ|आलू/.test(lower)) commodityGuess = 'Potato';
      else if (/rice|paddy|ಅಕ್ಕಿ|चावल/.test(lower)) commodityGuess = 'Rice';
      else if (/wheat|ಗೋಧಿ|गेहूँ/.test(lower)) commodityGuess = 'Wheat';

      try {
        const mandiRes = await fetchMandiPricesFromGov({ commodity: commodityGuess || undefined, limit: 8 });
        if (!mandiRes.configured) {
          mandiLiveNote = 'DATA_GOV_IN_API_KEY is NOT configured. Live AGMARKNET mandi prices are unavailable.';
        } else if (mandiRes.records.length === 0) {
          mandiLiveNote = `AGMARKNET returned 0 records for query (${commodityGuess || 'general'}).`;
        } else {
          mandiLiveNote = `AGMARKNET LIVE RECORDS (Fetched at ${mandiRes.fetchedAt}): ${JSON.stringify(mandiRes.records.slice(0, 6))}`;
        }
      } catch (mandiErr) {
        mandiLiveNote = `AGMARKNET fetch failed: ${mandiErr instanceof Error ? mandiErr.message : 'Error'}`;
      }
    }

    const aiResult = await runVoiceAssistantQuery({
      text: text.trim(),
      language,
      autoDetect,
      mandiLiveNote,
    });

    const msgInfo = db.prepare(`
      INSERT INTO conversation_messages (conversation_id, role, content, language, detected_module, action_json, source_label)
      VALUES (?, 'assistant', ?, ?, ?, ?, ?)
    `).run(
      convId,
      aiResult.replyText,
      aiResult.detectedLanguage,
      aiResult.module,
      aiResult.pendingAction ? JSON.stringify(aiResult.pendingAction) : null,
      mandiLiveNote.includes('LIVE RECORDS') ? 'AI + AGMARKNET Live Data' : 'AI Assistant (Grounded in App DB)'
    );

    db.prepare(`UPDATE conversations SET updated_at = datetime('now'), language = ? WHERE id = ?`).run(
      aiResult.detectedLanguage,
      convId
    );

    logActivity(
      aiResult.module,
      'voice_assistant_query',
      `Voice/AI query routed to ${aiResult.module}: "${text.trim().slice(0, 60)}"`,
      'ai_generated'
    );

    res.json({
      conversationId: convId,
      messageId: Number(msgInfo.lastInsertRowid),
      ...aiResult,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Voice assistant failed to respond.';
    res.status(500).json({ error: message });
  }
});

apiRouter.post('/assistant/confirm-action', (req, res) => {
  const { conversationId, messageId, action } = req.body as {
    conversationId?: number;
    messageId?: number;
    action?: {
      type: string;
      summary: string;
      payload: Record<string, unknown>;
    };
  };

  if (!action || !action.type || !action.payload) {
    return res.status(400).json({ error: 'Invalid pending action payload.' });
  }

  const today = new Date().toISOString().slice(0, 10);
  const p = action.payload;
  const amount = Number(p.amount || 0);
  const paidAmount = Number(p.paid_amount ?? amount);
  const title = typeof p.title === 'string' && p.title.trim() ? p.title.trim() : 'Voice Entry';
  const party = typeof p.customer_or_client === 'string' && p.customer_or_client.trim() ? p.customer_or_client.trim() : 'Walk-in Customer';

  let resultMessage = '';

  const tx = db.transaction(() => {
    if (action.type === 'add_sale') {
      const pType = ['cash', 'upi', 'udhaar'].includes(String(p.payment_type)) ? String(p.payment_type) : 'cash';
      db.prepare(`
        INSERT INTO sales (customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes, is_demo)
        VALUES (NULL, ?, ?, ?, ?, ?, 'Added via Voice Assistant confirmation', 0)
      `).run(party, title, amount, pType, today);
      logActivity('dukaansaathi', 'voice_add_sale', `Confirmed ₹${amount} (${pType.toUpperCase()}) sale: ${title}`, 'user');
      addNotification('Sale Recorded', `Saved ₹${amount} sale (${title}) via Voice Assistant.`, 'dukaansaathi');
      resultMessage = `Saved sale of ₹${amount} (${title}) to DukaanSaathi.`;
    } else if (action.type === 'add_expense') {
      const cat = typeof p.category === 'string' && p.category.trim() ? p.category.trim() : 'Operations';
      db.prepare(`
        INSERT INTO expenses (title, category, amount, expense_date, notes, is_demo)
        VALUES (?, ?, ?, ?, 'Added via Voice Assistant confirmation', 0)
      `).run(title, cat, amount, today);
      logActivity('dukaansaathi', 'voice_add_expense', `Confirmed ₹${amount} expense: ${title}`, 'user');
      addNotification('Expense Recorded', `Saved ₹${amount} expense (${title}) via Voice Assistant.`, 'dukaansaathi');
      resultMessage = `Saved expense of ₹${amount} (${title}) to DukaanSaathi.`;
    } else if (action.type === 'add_udhaar') {
      let cust = db.prepare(`SELECT id FROM customers WHERE lower(name) = lower(?)`).get(party) as { id: number } | undefined;
      if (!cust) {
        const createdCust = db.prepare(`INSERT INTO customers (name, phone, notes, is_demo) VALUES (?, '', 'Created via Voice Assistant', 0)`).run(party);
        cust = { id: Number(createdCust.lastInsertRowid) };
      }
      const uType = String(p.payment_type) === 'repayment' ? 'repayment' : 'credit';
      db.prepare(`
        INSERT INTO udhaar_payments (customer_id, amount, type, note, payment_date, is_demo)
        VALUES (?, ?, ?, ?, ?, 0)
      `).run(cust.id, amount, uType, title, today);
      logActivity('dukaansaathi', 'voice_add_udhaar', `Confirmed ₹${amount} ${uType} for ${party}`, 'user');
      resultMessage = `Saved ₹${amount} ${uType} for ${party}.`;
    } else if (action.type === 'add_work_order') {
      const status = ['pending', 'in_progress', 'completed'].includes(String(p.status)) ? String(p.status) : 'completed';
      const completedAt = status === 'completed' ? today : null;
      db.prepare(`
        INSERT INTO work_orders (client_id, client_name, title, status, amount, paid_amount, hours_worked, due_date, notes, is_demo, completed_at)
        VALUES (NULL, ?, ?, ?, ?, ?, 0, ?, ?, 0, ?)
      `).run(party, title, status, amount, paidAmount, today, String(p.quantity_note || 'Added via Voice Assistant confirmation'), completedAt);
      logActivity('kaamsaathi', 'voice_add_work_order', `Confirmed work order "${title}" (₹${amount}, received ₹${paidAmount})`, 'user');
      addNotification('Work Order Saved', `Saved "${title}" (₹${paidAmount} received) to KaamSaathi.`, 'kaamsaathi');
      resultMessage = `Saved work order "${title}" (₹${paidAmount} received out of ₹${amount}) to KaamSaathi.`;
    } else {
      throw new Error('Unsupported action type.');
    }

    if (messageId) {
      db.prepare(`UPDATE conversation_messages SET action_json = NULL WHERE id = ?`).run(Number(messageId));
    }
    if (conversationId) {
      db.prepare(`
        INSERT INTO conversation_messages (conversation_id, role, content, language, detected_module, source_label)
        VALUES (?, 'assistant', ?, 'en', 'system', 'Confirmed Database Action')
      `).run(Number(conversationId), resultMessage);
    }
  });

  tx();
  res.json({ ok: true, message: resultMessage });
});

// --- Activity History ---
apiRouter.get('/activity', (req, res) => {
  const moduleFilter = typeof req.query.module === 'string' ? req.query.module : '';
  const rows = moduleFilter && moduleFilter !== 'all'
    ? db.prepare(`SELECT * FROM activity_history WHERE module = ? ORDER BY id DESC LIMIT 100`).all(moduleFilter)
    : db.prepare(`SELECT * FROM activity_history ORDER BY id DESC LIMIT 100`).all();
  res.json({ activities: rows });
});

apiRouter.delete('/activity/:id', (req, res) => {
  db.prepare(`DELETE FROM activity_history WHERE id = ?`).run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Reports & Analytics ---
apiRouter.get('/reports/summary', (_req, res) => {
  const salesByPayment = db.prepare(`
    SELECT payment_type, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM sales GROUP BY payment_type
  `).all();

  const expensesByCategory = db.prepare(`
    SELECT category, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM expenses GROUP BY category ORDER BY total DESC
  `).all();

  const topCustomers = db.prepare(`
    SELECT c.id, c.name,
      COALESCE((SELECT SUM(s.amount) FROM sales s WHERE s.customer_id = c.id), 0) AS total_sales,
      COALESCE((SELECT SUM(CASE WHEN u.type = 'credit' THEN u.amount ELSE -u.amount END) FROM udhaar_payments u WHERE u.customer_id = c.id), 0) AS outstanding
    FROM customers c
    ORDER BY total_sales DESC, outstanding DESC LIMIT 10
  `).all();

  const workSummary = db.prepare(`
    SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total_value, COALESCE(SUM(paid_amount), 0) AS total_paid, COALESCE(SUM(hours_worked), 0) AS total_hours
    FROM work_orders GROUP BY status
  `).all();

  const inventorySummary = db.prepare(`
    SELECT COUNT(*) AS total_skus,
      COALESCE(SUM(stock_qty * unit_price), 0) AS inventory_value,
      COUNT(CASE WHEN stock_qty <= low_stock_threshold THEN 1 END) AS low_stock_count
    FROM products
  `).get();

  res.json({
    salesByPayment,
    expensesByCategory,
    topCustomers,
    workSummary,
    inventorySummary,
  });
});

// --- Notifications ---
apiRouter.get('/notifications', (_req, res) => {
  const notifications = db.prepare(`SELECT * FROM notifications ORDER BY id DESC LIMIT 25`).all();
  res.json({ notifications });
});

apiRouter.post('/notifications/read-all', (_req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1`).run();
  res.json({ ok: true });
});

apiRouter.post('/notifications/:id/read', (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(Number(req.params.id));
  res.json({ ok: true });
});

// --- Integrations Status (Boolean / Safe Metadata Only — Never Exposes Keys) ---
apiRouter.get('/integrations/status', async (_req, res) => {
  const geminiConfigured = isGeminiConfigured();
  const mandiConfigured = Boolean(process.env.DATA_GOV_IN_API_KEY?.trim());
  const mapsConfigured = Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim());

  const integrations = [
    {
      id: 'gemini',
      name: 'Google Gemini AI (@google/genai)',
      envVar: 'GEMINI_API_KEY',
      configured: geminiConfigured,
      status: geminiConfigured ? 'connected' : 'not_configured',
      purpose: 'Powers multilingual voice intent understanding, conversational replies across 5 Indian languages, SeekhoSaathi practical lessons, and regional explanations.',
      setupInstructions: 'Set GEMINI_API_KEY in the AI Studio Secrets panel or server environment.',
    },
    {
      id: 'agmarknet',
      name: 'AGMARKNET / data.gov.in',
      envVar: 'DATA_GOV_IN_API_KEY',
      configured: mandiConfigured,
      status: mandiConfigured ? 'connected' : 'not_configured',
      purpose: 'Fetches real-time agricultural commodity mandi prices (min, max, modal prices) across Indian states and markets for MandiMitra.',
      setupInstructions: 'Register on data.gov.in, obtain an API key for AGMARKNET resource 9ef84268-d588-465a-a308-a864a43d0070, and set DATA_GOV_IN_API_KEY in server secrets.',
    },
    {
      id: 'google-maps',
      name: 'Google Maps Platform',
      envVar: 'GOOGLE_MAPS_API_KEY',
      configured: mapsConfigured,
      status: mapsConfigured ? 'connected' : 'not_configured',
      purpose: 'Provides interactive mapping and location context for ExploreSaathi local discovery.',
      setupInstructions: 'Enable Google Maps Platform and configure GOOGLE_MAPS_API_KEY in server secrets.',
    },
    {
      id: 'google-places',
      name: 'Google Places API (New)',
      envVar: 'GOOGLE_MAPS_API_KEY',
      configured: mapsConfigured,
      status: mapsConfigured ? 'connected' : 'not_configured',
      purpose: 'Retrieves verified local tourist attractions, addresses, opening hours, and Maps links for ExploreSaathi.',
      setupInstructions: 'Uses GOOGLE_MAPS_API_KEY on the backend with Places API (New) enabled in Google Cloud.',
    },
  ];

  res.json({ integrations });
});
