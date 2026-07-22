const Database = require('better-sqlite3');
const db = new Database('restaurant.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS menu (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT,
    price REAL NOT NULL,
    description TEXT,
    available INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token INTEGER NOT NULL,
    table_no TEXT,
    customer_name TEXT,
    items TEXT NOT NULL,
    subtotal REAL NOT NULL,
    gst REAL NOT NULL,
    total REAL NOT NULL,
    status TEXT DEFAULT 'preparing',
    payment_method TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    served_at DATETIME,
    completed_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  INSERT OR IGNORE INTO settings (key, value) VALUES ('gstin', '22AAAAA0000A1Z5');
`);

module.exports = db;
