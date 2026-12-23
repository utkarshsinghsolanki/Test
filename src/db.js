const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'medicare.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 salt TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 brand TEXT DEFAULT '',
 composition TEXT DEFAULT '',
 category TEXT DEFAULT 'General',
 strength TEXT DEFAULT '',
 form TEXT DEFAULT '',
 manufacturer TEXT DEFAULT '',
 hsn TEXT DEFAULT '',
 gst_rate REAL NOT NULL DEFAULT 0,
 mrp REAL NOT NULL DEFAULT 0,
 sale_price REAL NOT NULL DEFAULT 0,
 prescription_required INTEGER NOT NULL DEFAULT 0,
 active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS batches (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 product_id INTEGER NOT NULL REFERENCES products(id),
 batch_no TEXT NOT NULL,
 expiry TEXT NOT NULL,
 qty INTEGER NOT NULL DEFAULT 0,
 purchase_price REAL NOT NULL DEFAULT 0,
 mrp REAL NOT NULL DEFAULT 0,
 supplier TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS suppliers (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 gstin TEXT DEFAULT '',
 phone TEXT DEFAULT '',
 address TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS purchases (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 supplier TEXT NOT NULL,
 supplier_invoice TEXT DEFAULT '',
 invoice_date TEXT NOT NULL,
 total REAL NOT NULL DEFAULT 0,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sales (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 invoice_no TEXT NOT NULL UNIQUE,
 customer_name TEXT DEFAULT 'Walk-in customer',
 customer_phone TEXT DEFAULT '',
 subtotal REAL NOT NULL,
 discount REAL NOT NULL DEFAULT 0,
 taxable REAL NOT NULL,
 cgst REAL NOT NULL,
 sgst REAL NOT NULL,
 igst REAL NOT NULL,
 total REAL NOT NULL,
 payment_method TEXT NOT NULL DEFAULT 'Cash',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sale_items (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 sale_id INTEGER NOT NULL REFERENCES sales(id),
 product_id INTEGER NOT NULL REFERENCES products(id),
 batch_id INTEGER NOT NULL REFERENCES batches(id),
 product_name TEXT NOT NULL,
 batch_no TEXT NOT NULL,
 qty INTEGER NOT NULL,
 unit_price REAL NOT NULL,
 gst_rate REAL NOT NULL,
 taxable REAL NOT NULL,
 cgst REAL NOT NULL,
 sgst REAL NOT NULL,
 igst REAL NOT NULL,
 line_total REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory_movements (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 product_id INTEGER NOT NULL REFERENCES products(id),
 batch_id INTEGER REFERENCES batches(id),
 movement_type TEXT NOT NULL,
 qty INTEGER NOT NULL,
 note TEXT DEFAULT '',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS expenses (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 description TEXT NOT NULL,
 amount REAL NOT NULL,
 expense_date TEXT NOT NULL
);
`);

module.exports = db;
