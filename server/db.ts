import fs from 'fs';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';

type SqlParam = string | number | bigint | Uint8Array | null;

interface CompatStatement {
  run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
}

export interface CompatDatabase {
  pragma: (cmd: string) => void;
  exec: (sql: string) => void;
  prepare: (sql: string) => CompatStatement;
  transaction: <T extends (...args: never[]) => unknown>(fn: T) => T;
}

function normalizeParams(params: unknown[]): SqlParam[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'string' || typeof p === 'number' || typeof p === 'bigint' || p instanceof Uint8Array) {
      return p;
    }
    return String(p);
  });
}

function resolveDataDir(): string {
  if (process.env.VERCEL) {
    const tmpDir = path.join(os.tmpdir(), 'lokmitra-data');
    fs.mkdirSync(tmpDir, { recursive: true });
    return tmpDir;
  }
  const localDir = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    return localDir;
  } catch {
    const fallbackDir = path.join(os.tmpdir(), 'lokmitra-data');
    fs.mkdirSync(fallbackDir, { recursive: true });
    return fallbackDir;
  }
}

const require = createRequire(import.meta.url);

function openSqliteDatabase(dbPath: string): CompatDatabase {
  const tryBetterSqlite = (): CompatDatabase => {
    const BetterSqlite3 = require('better-sqlite3') as new (file: string) => CompatDatabase;
    return new BetterSqlite3(dbPath);
  };

  const tryNodeSqlite = (): CompatDatabase => {
    const { DatabaseSync } = require('node:sqlite') as {
      DatabaseSync: new (file: string) => {
        exec: (sql: string) => void;
        prepare: (sql: string) => CompatStatement;
      };
    };
    const raw = new DatabaseSync(dbPath);
    return {
      pragma(cmd: string) {
        raw.exec(`PRAGMA ${cmd}`);
      },
      exec(sql: string) {
        raw.exec(sql);
      },
      prepare(sql: string) {
        const stmt = raw.prepare(sql);
        return {
          run(...params: unknown[]) {
            return stmt.run(...normalizeParams(params));
          },
          get(...params: unknown[]) {
            return stmt.get(...normalizeParams(params));
          },
          all(...params: unknown[]) {
            return stmt.all(...normalizeParams(params));
          },
        };
      },
      transaction<T extends (...args: never[]) => unknown>(fn: T): T {
        return ((...args: Parameters<T>) => {
          raw.exec('BEGIN');
          try {
            const result = fn(...args);
            raw.exec('COMMIT');
            return result;
          } catch (err) {
            try {
              raw.exec('ROLLBACK');
            } catch {
              // ignore rollback error
            }
            throw err;
          }
        }) as T;
      },
    };
  };

  if (process.env.VERCEL) {
    try {
      return tryNodeSqlite();
    } catch {
      return tryBetterSqlite();
    }
  }

  try {
    return tryBetterSqlite();
  } catch {
    return tryNodeSqlite();
  }
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, 'lokmitra.db');
export const db: CompatDatabase = openSqliteDatabase(DB_PATH);

try {
  db.pragma('journal_mode = WAL');
} catch {
  // Serverless /tmp filesystems may prefer default journal mode
}
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      user_name TEXT NOT NULL DEFAULT 'Demo User',
      business_name TEXT NOT NULL DEFAULT 'My Business',
      location TEXT NOT NULL DEFAULT 'Not set',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      voice_auto_speak INTEGER NOT NULL DEFAULT 1,
      voice_rate REAL NOT NULL DEFAULT 1.0,
      role_focus TEXT NOT NULL DEFAULT 'Small Business & Multi-Module',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General',
      unit TEXT NOT NULL DEFAULT 'pcs',
      unit_price REAL NOT NULL DEFAULT 0,
      stock_qty REAL NOT NULL DEFAULT 0,
      low_stock_threshold REAL NOT NULL DEFAULT 5,
      is_demo INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      delta_qty REAL NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER,
      customer_name TEXT NOT NULL DEFAULT 'Walk-in Customer',
      item_summary TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL CHECK (payment_type IN ('cash', 'upi', 'udhaar')),
      sale_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS udhaar_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('credit', 'repayment')),
      note TEXT NOT NULL DEFAULT '',
      payment_date TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Operations',
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS work_profiles (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      title TEXT NOT NULL DEFAULT 'Independent Service Provider',
      skills TEXT NOT NULL DEFAULT '',
      hourly_rate REAL NOT NULL DEFAULT 0,
      availability TEXT NOT NULL DEFAULT 'Available',
      bio TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS work_clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact TEXT NOT NULL DEFAULT '',
      organization TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS work_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER,
      client_name TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
      amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      hours_worked REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      FOREIGN KEY (client_id) REFERENCES work_clients(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS learning_lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_key TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      difficulty TEXT NOT NULL DEFAULT 'Beginner',
      content_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
      score INTEGER NOT NULL DEFAULT 0,
      is_ai_generated INTEGER NOT NULL DEFAULT 1,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      detected_module TEXT NOT NULL DEFAULT 'general',
      action_json TEXT,
      source_label TEXT NOT NULL DEFAULT 'AI Assistant',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      module TEXT NOT NULL,
      action_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      data_source TEXT NOT NULL DEFAULT 'user',
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      module TEXT NOT NULL DEFAULT 'system',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Neutral initial user profile & work profile (no fabricated personal details)
  db.prepare(`
    INSERT OR IGNORE INTO users_profile (id, user_name, business_name, location, preferred_language)
    VALUES (1, 'Demo User', 'My Business', 'Not set', 'en')
  `).run();

  db.prepare(`
    INSERT OR IGNORE INTO work_profiles (id, title, skills, hourly_rate, availability, bio)
    VALUES (1, 'Independent Service Provider', '', 0, 'Available', '')
  `).run();

  db.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value) VALUES ('currency', 'INR')
  `).run();
  db.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value) VALUES ('auto_detect_language', 'true')
  `).run();
}

export function logActivity(
  module: string,
  actionType: string,
  summary: string,
  dataSource: 'user' | 'external_api' | 'ai_generated' | 'demo' = 'user',
  metadata?: Record<string, unknown>
) {
  db.prepare(`
    INSERT INTO activity_history (module, action_type, summary, data_source, metadata_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(module, actionType, summary, dataSource, metadata ? JSON.stringify(metadata) : null);
}

export function addNotification(title: string, message: string, module = 'system') {
  db.prepare(`
    INSERT INTO notifications (title, message, module) VALUES (?, ?, ?)
  `).run(title, message, module);
}

export function getDemoDataCount(): number {
  const counts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM customers WHERE is_demo = 1) +
      (SELECT COUNT(*) FROM products WHERE is_demo = 1) +
      (SELECT COUNT(*) FROM sales WHERE is_demo = 1) +
      (SELECT COUNT(*) FROM udhaar_payments WHERE is_demo = 1) +
      (SELECT COUNT(*) FROM expenses WHERE is_demo = 1) +
      (SELECT COUNT(*) FROM work_clients WHERE is_demo = 1) +
      (SELECT COUNT(*) FROM work_orders WHERE is_demo = 1) AS total
  `).get() as { total: number };
  return counts.total;
}

export function loadDemoData() {
  const existing = getDemoDataCount();
  if (existing > 0) {
    return { loaded: false, message: 'Demo data is already loaded.' };
  }

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const threeDaysAgo = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);

  const tx = db.transaction(() => {
    const c1 = db.prepare(`INSERT INTO customers (name, phone, notes, is_demo) VALUES (?, ?, ?, 1)`).run('DEMO DATA - Ramesh Kirana', '9800000001', 'DEMO DATA sample regular buyer');
    const c2 = db.prepare(`INSERT INTO customers (name, phone, notes, is_demo) VALUES (?, ?, ?, 1)`).run('DEMO DATA - Anita Traders', '9800000002', 'DEMO DATA sample wholesale buyer');

    const c1Id = Number(c1.lastInsertRowid);
    const c2Id = Number(c2.lastInsertRowid);

    db.prepare(`INSERT INTO products (name, sku, category, unit, unit_price, stock_qty, low_stock_threshold, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run('DEMO DATA - Sona Masoori Rice (25kg)', 'DM-RICE-25', 'Groceries', 'bags', 1350, 18, 5);
    db.prepare(`INSERT INTO products (name, sku, category, unit, unit_price, stock_qty, low_stock_threshold, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run('DEMO DATA - Cold-Pressed Groundnut Oil (1L)', 'DM-OIL-1L', 'Oils', 'bottles', 210, 4, 6);
    db.prepare(`INSERT INTO products (name, sku, category, unit, unit_price, stock_qty, low_stock_threshold, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run('DEMO DATA - Toor Dal (1kg)', 'DM-DAL-1K', 'Pulses', 'packs', 155, 24, 8);

    db.prepare(`INSERT INTO sales (customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run(c1Id, 'DEMO DATA - Ramesh Kirana', '2x Rice Bags (25kg)', 2700, 'upi', today, 'DEMO DATA entry', );
    db.prepare(`INSERT INTO sales (customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run(c2Id, 'DEMO DATA - Anita Traders', '5x Toor Dal + 4x Oil Bottles', 1615, 'udhaar', yesterday, 'DEMO DATA entry');
    db.prepare(`INSERT INTO sales (customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run(null, 'DEMO DATA - Walk-in Buyer', 'Retail groceries basket', 940, 'cash', twoDaysAgo, 'DEMO DATA entry');
    db.prepare(`INSERT INTO sales (customer_id, customer_name, item_summary, amount, payment_type, sale_date, notes, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`).run(c1Id, 'DEMO DATA - Ramesh Kirana', '3x Oil Bottles', 630, 'cash', threeDaysAgo, 'DEMO DATA entry');

    db.prepare(`INSERT INTO udhaar_payments (customer_id, amount, type, note, payment_date, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run(c2Id, 1615, 'credit', 'DEMO DATA credit invoice', yesterday);
    db.prepare(`INSERT INTO udhaar_payments (customer_id, amount, type, note, payment_date, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run(c2Id, 500, 'repayment', 'DEMO DATA partial repayment', today);

    db.prepare(`INSERT INTO expenses (title, category, amount, expense_date, notes, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run('DEMO DATA - Shop Electricity Bill', 'Utilities', 850, yesterday, 'DEMO DATA monthly bill');
    db.prepare(`INSERT INTO expenses (title, category, amount, expense_date, notes, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run('DEMO DATA - Local Tempo Transport', 'Logistics', 420, twoDaysAgo, 'DEMO DATA delivery charge');

    const wc1 = db.prepare(`INSERT INTO work_clients (name, contact, organization, is_demo) VALUES (?, ?, ?, 1)`).run('DEMO DATA - GreenLeaf Boutique', '9800000003', 'DEMO DATA Retail');
    const wc1Id = Number(wc1.lastInsertRowid);

    db.prepare(`INSERT INTO work_orders (client_id, client_name, title, status, amount, paid_amount, hours_worked, due_date, notes, is_demo, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`).run(wc1Id, 'DEMO DATA - GreenLeaf Boutique', 'DEMO DATA - Tailoring & Alterations Batch', 'completed', 1200, 1200, 5, yesterday, 'DEMO DATA completed job', yesterday);
    db.prepare(`INSERT INTO work_orders (client_id, client_name, title, status, amount, paid_amount, hours_worked, due_date, notes, is_demo, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NULL)`).run(wc1Id, 'DEMO DATA - GreenLeaf Boutique', 'DEMO DATA - Festival Display Setup', 'in_progress', 1800, 600, 4, today, 'DEMO DATA ongoing order');

    logActivity('system', 'load_demo_data', 'Loaded clearly labelled DEMO DATA records across DukaanSaathi and KaamSaathi', 'demo');
    addNotification('Demo Data Loaded', 'Sample records marked as DEMO DATA have been added for exploration.', 'system');
  });

  tx();
  return { loaded: true, message: 'Sample DEMO DATA records loaded successfully.' };
}

export function clearDemoData() {
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM udhaar_payments WHERE is_demo = 1`).run();
    db.prepare(`DELETE FROM sales WHERE is_demo = 1`).run();
    db.prepare(`DELETE FROM expenses WHERE is_demo = 1`).run();
    db.prepare(`DELETE FROM products WHERE is_demo = 1`).run();
    db.prepare(`DELETE FROM customers WHERE is_demo = 1`).run();
    db.prepare(`DELETE FROM work_orders WHERE is_demo = 1`).run();
    db.prepare(`DELETE FROM work_clients WHERE is_demo = 1`).run();
    logActivity('system', 'clear_demo_data', 'Cleared all DEMO DATA records', 'user');
  });
  tx();
  return { cleared: true, message: 'All DEMO DATA records removed.' };
}
