import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { Pool, type PoolClient } from 'pg';
import { env, isServerless } from '../config/env.js';

export class DatabaseConfigError extends Error {
  code = 'DATABASE_NOT_CONFIGURED';
  status = 503;
  constructor() {
    super(
      'Persistent cloud database is not configured for serverless production. Add DATABASE_URL (or POSTGRES_URL) from Supabase PostgreSQL or Vercel/Neon Postgres in Vercel Environment Variables.'
    );
  }
}

export interface RunResult {
  changes: number;
}

export interface DbClient {
  dialect: 'sqlite' | 'postgres';
  get<T = Record<string, any>>(sql: string, params?: any[]): Promise<T | undefined>;
  all<T = Record<string, any>>(sql: string, params?: any[]): Promise<T[]>;
  run(sql: string, params?: any[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Kirana / General Store',
    phone TEXT,
    address TEXT,
    gstin TEXT,
    currency TEXT NOT NULL DEFAULT 'INR',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(shop_id, name)
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    gstin TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    sku TEXT,
    unit TEXT NOT NULL DEFAULT 'pcs',
    purchase_price DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
    selling_price DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
    gst_rate DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (gst_rate >= 0),
    quantity DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    min_stock_level DOUBLE PRECISION NOT NULL DEFAULT 5 CHECK (min_stock_level >= 0),
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    total_purchases DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_paid DOUBLE PRECISION NOT NULL DEFAULT 0,
    pending_udhar DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (pending_udhar >= 0),
    notes TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS customer_payments (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    amount DOUBLE PRECISION NOT NULL CHECK (amount > 0),
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    reference_note TEXT,
    paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sales (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
    subtotal DOUBLE PRECISION NOT NULL DEFAULT 0,
    discount DOUBLE PRECISION NOT NULL DEFAULT 0,
    tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_amount DOUBLE PRECISION NOT NULL CHECK (total_amount >= 0),
    payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'UPI', 'Card', 'Credit')),
    notes TEXT,
    sold_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id TEXT PRIMARY KEY,
    sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
    unit_price DOUBLE PRECISION NOT NULL CHECK (unit_price >= 0),
    cost_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    total_price DOUBLE PRECISION NOT NULL CHECK (total_price >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS uploaded_files (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN ('Rent', 'Electricity', 'Transportation', 'Salary', 'Stock Purchase', 'Maintenance', 'Other')),
    amount DOUBLE PRECISION NOT NULL CHECK (amount >= 0),
    expense_date TEXT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    description TEXT,
    receipt_path TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
    sale_id TEXT REFERENCES sales(id) ON DELETE SET NULL,
    invoice_number TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    customer_address TEXT,
    subtotal DOUBLE PRECISION NOT NULL DEFAULT 0,
    discount DOUBLE PRECISION NOT NULL DEFAULT 0,
    gst_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
    tax_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
    grand_total DOUBLE PRECISION NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'Paid' CHECK (payment_status IN ('Paid', 'Pending', 'Partial')),
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(shop_id, invoice_number)
  );

  CREATE TABLE IF NOT EXISTS invoice_items (
    id TEXT PRIMARY KEY,
    invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    quantity DOUBLE PRECISION NOT NULL CHECK (quantity > 0),
    unit_price DOUBLE PRECISION NOT NULL CHECK (unit_price >= 0),
    gst_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
    line_total DOUBLE PRECISION NOT NULL CHECK (line_total >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS uploaded_documents (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    ocr_text TEXT,
    extracted_json TEXT,
    validation_status TEXT NOT NULL DEFAULT 'yellow' CHECK (validation_status IN ('green', 'yellow', 'red')),
    missing_fields TEXT NOT NULL DEFAULT '[]',
    inconsistencies TEXT NOT NULL DEFAULT '[]',
    verified INTEGER NOT NULL DEFAULT 0,
    saved_record_type TEXT,
    saved_record_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS ai_analysis (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    analysis_type TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    tool_calls TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_shops_owner ON shops(owner_id);
  CREATE INDEX IF NOT EXISTS idx_products_shop ON products(shop_id);
  CREATE INDEX IF NOT EXISTS idx_sales_shop_date ON sales(shop_id, sold_at);
  CREATE INDEX IF NOT EXISTS idx_expenses_shop_date ON expenses(shop_id, expense_date);
  CREATE INDEX IF NOT EXISTS idx_customers_shop ON customers(shop_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_shop ON invoices(shop_id, issued_at);
  CREATE INDEX IF NOT EXISTS idx_uploaded_files_shop ON uploaded_files(shop_id);
`;

function toPostgresSql(sql: string): string {
  let out = '';
  let inSingleQuote = false;
  let paramIdx = 1;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }
    if (!inSingleQuote && ch === '?') {
      out += `$${paramIdx++}`;
      continue;
    }
    out += ch;
  }

  return out.replace(/datetime\('now'\)/gi, 'CURRENT_TIMESTAMP');
}

function wrapSqlite(db: DatabaseSync): DbClient {
  const client: DbClient = {
    dialect: 'sqlite',
    async get<T>(sql: string, params: any[] = []) {
      const row = db.prepare(sql).get(...(params as SQLInputValue[]));
      return row as T | undefined;
    },
    async all<T>(sql: string, params: any[] = []) {
      const rows = db.prepare(sql).all(...(params as SQLInputValue[]));
      return rows as T[];
    },
    async run(sql: string, params: any[] = []) {
      const res = db.prepare(sql).run(...(params as SQLInputValue[]));
      return { changes: Number(res.changes || 0) };
    },
    async exec(sql: string) {
      db.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      db.exec('BEGIN');
      try {
        const result = await fn(client);
        db.exec('COMMIT');
        return result;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
  return client;
}

function wrapPgQueryable(queryable: Pool | PoolClient, pool?: Pool): DbClient {
  const client: DbClient = {
    dialect: 'postgres',
    async get<T>(sql: string, params: any[] = []) {
      const pgSql = toPostgresSql(sql);
      const res = await queryable.query(pgSql, params);
      return res.rows[0] as T | undefined;
    },
    async all<T>(sql: string, params: any[] = []) {
      const pgSql = toPostgresSql(sql);
      const res = await queryable.query(pgSql, params);
      return res.rows as T[];
    },
    async run(sql: string, params: any[] = []) {
      const pgSql = toPostgresSql(sql);
      const res = await queryable.query(pgSql, params);
      return { changes: res.rowCount || 0 };
    },
    async exec(sql: string) {
      await queryable.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (!pool) {
        return fn(client);
      }
      const pgClient = await pool.connect();
      const txClient = wrapPgQueryable(pgClient);
      try {
        await pgClient.query('BEGIN');
        const result = await fn(txClient);
        await pgClient.query('COMMIT');
        return result;
      } catch (err) {
        await pgClient.query('ROLLBACK');
        throw err;
      } finally {
        pgClient.release();
      }
    },
  };
  return client;
}

let cachedClient: DbClient | null = null;
let readyPromise: Promise<DbClient> | null = null;
let activeSqlite: DatabaseSync | null = null;
let activePool: Pool | null = null;

export function setDbForTesting(sqliteDb: DatabaseSync) {
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  sqliteDb.exec(SCHEMA_SQL);
  activeSqlite = sqliteDb;
  cachedClient = wrapSqlite(sqliteDb);
  readyPromise = Promise.resolve(cachedClient);
}

export function resetDbForTesting() {
  try {
    activeSqlite?.close();
  } catch {
    // ignore
  }
  activeSqlite = null;
  if (activePool) {
    activePool.end().catch(() => {});
    activePool = null;
  }
  cachedClient = null;
  readyPromise = null;
}

export async function getDb(): Promise<DbClient> {
  if (cachedClient) return cachedClient;
  if (readyPromise) return readyPromise;

  readyPromise = (async () => {
    try {
      const runtimeDatabaseUrl =
        process.env.DATABASE_URL ||
        process.env.POSTGRES_URL ||
        process.env.SUPABASE_DB_URL ||
        process.env.POSTGRES_URL_NON_POOLING ||
        env.DATABASE_URL;

      if (runtimeDatabaseUrl) {
        const pool = new Pool({
          connectionString: runtimeDatabaseUrl,
          ssl:
            runtimeDatabaseUrl.includes('localhost') || runtimeDatabaseUrl.includes('127.0.0.1')
              ? false
              : { rejectUnauthorized: false },
          max: 5,
        });
        activePool = pool;
        const client = wrapPgQueryable(pool, pool);
        await client.exec(SCHEMA_SQL);
        cachedClient = client;
        return client;
      }

      // Never fall back to ephemeral /tmp storage in serverless production
      const runningServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || isServerless);
      if (runningServerless) {
        throw new DatabaseConfigError();
      }

      const sqliteDb = new DatabaseSync(env.DB_PATH);
      activeSqlite = sqliteDb;
      sqliteDb.exec('PRAGMA foreign_keys = ON;');
      if (env.DB_PATH !== ':memory:') {
        sqliteDb.exec('PRAGMA journal_mode = WAL;');
      }
      sqliteDb.exec(SCHEMA_SQL);
      const client = wrapSqlite(sqliteDb);
      cachedClient = client;
      return client;
    } catch (err) {
      // Allow retry if transient connection/config error occurred
      readyPromise = null;
      throw err;
    }
  })();

  return readyPromise;
}
