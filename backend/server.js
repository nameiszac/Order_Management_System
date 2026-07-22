const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const db = require('./database');
const Tesseract = require('tesseract.js');
const sharp = require('sharp');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const xlsx = require('xlsx');

const app = express();
const upload = multer({ dest: 'uploads/' });

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

if (!fs.existsSync(path.join(__dirname, 'uploads', 'menus'))) {
  fs.mkdirSync(path.join(__dirname, 'uploads', 'menus'), { recursive: true });
}

// Seed menu if empty
const count = db.prepare('SELECT COUNT(*) as c FROM menu').get().c;
if (count === 0 && fs.existsSync('./menu.json')) {
  const items = JSON.parse(fs.readFileSync('./menu.json', 'utf8'));
  const ins = db.prepare('INSERT INTO menu (name, category, price, description) VALUES (?, ?, ?, ?)');
  items.forEach(i => ins.run(i.name, i.category, i.price, i.description || ''));
  console.log('Menu seeded.');
}

// MENU ROUTES
app.get('/api/menu', (req, res) => {
  const rows = db.prepare('SELECT * FROM menu WHERE available = 1 ORDER BY category, name').all();
  res.json(rows);
});

app.post('/api/menu/ocr-import', upload.single('file'), async (req, res) => {
  let finalPath = '';
  try {
    if (!req.file) throw new Error('No file uploaded');
    
    let text = '';
    const ext = path.extname(req.file.originalname).toLowerCase();
    
    if (ext === '.pdf') {
      const dataBuffer = fs.readFileSync(req.file.path);
      const data = await pdfParse(dataBuffer);
      text = data.text;
      fs.unlinkSync(req.file.path);
    } else if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: req.file.path });
      text = result.value;
      fs.unlinkSync(req.file.path);
    } else if (ext === '.xlsx' || ext === '.xls' || ext === '.csv') {
      const workbook = xlsx.readFile(req.file.path);
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      text = xlsx.utils.sheet_to_csv(sheet);
      fs.unlinkSync(req.file.path);
    } else {
      // Normalize AVIF, WebP, HEIC to standard JPG so Tesseract doesn't crash
      finalPath = req.file.path + '.jpg';
      await sharp(req.file.path).jpeg().toFile(finalPath);
        
      // Delete the original raw upload immediately
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      
      try {
        const result = await Tesseract.recognize(finalPath, 'eng');
        text = result.data.text;
      } catch (err) {
        console.error('OCR Error:', err);
        if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
        return res.status(400).json({ error: 'Image processing failed. Ensure the image is clear.' });
      }
      
      if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    }

    // Basic parser
    const lines = text.split('\n').filter(line => line.trim().length > 0);
    const extractedItems = [];
    
    // Looks for: "Item Name 12.50" or "Item Name - 150" or "Burger $10" or "Gobi 65 £6.25"
    const regex = /^(.+?)\s*(?:[\-:,]|[$£€₹]|Rs\.?|USD)*\s*(\d+(?:\.\d+)?)\s*$/i;
    
    for (const line of lines) {
      const match = line.match(regex);
      if (match) {
        let name = match[1].trim();
        let price = parseFloat(match[2]);
        // Require at least one letter in the name to avoid false positives
        if (name.length > 2 && /[a-zA-Z]/.test(name) && price > 0) {
          extractedItems.push({ name, price, category: 'Imported', description: 'From Menu Image' });
        }
      }
    }

    if (extractedItems.length === 0) {
      return res.status(400).json({ error: 'Could not read any items and prices clearly. Try a clearer image.' });
    }

    const ins = db.prepare('INSERT INTO menu (name, category, price, description) VALUES (?, ?, ?, ?)');
    extractedItems.forEach(i => ins.run(i.name, i.category, i.price, i.description));
    
    res.json({ success: true, count: extractedItems.length });
  } catch (e) {
    if(req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(400).json({ error: e.message });
  }
});

// MENU IMAGES ROUTES
app.get('/api/menu-images', (req, res) => {
  const dir = path.join(__dirname, 'uploads', 'menus');
  if (!fs.existsSync(dir)) return res.json([]);
  const files = fs.readdirSync(dir);
  res.json(files.map(f => '/uploads/menus/' + f));
});

app.post('/api/menu-images', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const ext = path.extname(req.file.originalname) || '.png';
  const newFilename = req.file.filename + ext;
  const newPath = path.join(__dirname, 'uploads', 'menus', newFilename);
  fs.renameSync(req.file.path, newPath);
  res.json({ success: true, url: '/uploads/menus/' + newFilename });
});

app.delete('/api/menu-images/:filename', (req, res) => {
  const filePath = path.join(__dirname, 'uploads', 'menus', req.params.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'File not found' });
  }
});

app.post('/api/menu', (req, res) => {
  const { name, category, price, description } = req.body;
  const r = db.prepare('INSERT INTO menu (name, category, price, description) VALUES (?, ?, ?, ?)').run(name, category, price, description || '');
  res.json({ id: r.lastInsertRowid });
});

app.put('/api/menu/:id', (req, res) => {
  const { name, category, price, description } = req.body;
  db.prepare('UPDATE menu SET name=?, category=?, price=?, description=? WHERE id=?')
    .run(name, category, price, description, req.params.id);
  res.json({ success: true });
});

app.delete('/api/menu/:id', (req, res) => {
  db.prepare('DELETE FROM menu WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ORDER ROUTES
app.post('/api/orders', (req, res) => {
  const { table_no, customer_name, items } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'No items' });

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const gst = +(subtotal * 0.05).toFixed(2);
  const total = +(subtotal + gst).toFixed(2);

  const today = new Date().toISOString().slice(0, 10);
  const tokenRow = db.prepare("SELECT COUNT(*) as c FROM orders WHERE date(created_at) = ?").get(today);
  const token = tokenRow.c + 1;

  const r = db.prepare(`INSERT INTO orders (token, table_no, customer_name, items, subtotal, gst, total)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(token, table_no || '', customer_name || '', JSON.stringify(items), subtotal, gst, total);

  res.json({ id: r.lastInsertRowid, token, subtotal, gst, total });
});

app.get('/api/orders', (req, res) => {
  const { status } = req.query;
  let rows;
  if (status) {
    rows = db.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC').all(status);
  } else {
    rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  }
  rows.forEach(r => r.items = JSON.parse(r.items));
  res.json(rows);
});

app.put('/api/orders/:id/serve', (req, res) => {
  db.prepare("UPDATE orders SET status = 'served', served_at = CURRENT_TIMESTAMP WHERE id = ?").run(req.params.id);
  res.json({ success: true });
});

app.put('/api/orders/:id/pay', (req, res) => {
  const { payment_method } = req.body;
  db.prepare("UPDATE orders SET status = 'completed', payment_method = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?").run(payment_method || 'cash', req.params.id);
  res.json({ success: true });
});

app.delete('/api/orders/completed', (req, res) => {
  db.prepare("DELETE FROM orders WHERE status = 'completed'").run();
  res.json({ success: true });
});

app.delete('/api/orders/:id', (req, res) => {
  db.prepare('DELETE FROM orders WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// SETTINGS
app.get('/api/settings', (req, res) => {
  const rows = db.prepare('SELECT * FROM settings').all();
  const settings = {};
  rows.forEach(r => settings[r.key] = r.value);
  res.json(settings);
});

app.put('/api/settings', (req, res) => {
  const { key, value } = req.body;
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  res.json({ success: true });
});

// STATS
app.get('/api/stats/today', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const stats = db.prepare(`
    SELECT 
      COUNT(*) as total_orders,
      COALESCE(SUM(CASE WHEN status='completed' THEN total END),0) as revenue,
      COALESCE(SUM(CASE WHEN status='completed' THEN gst END),0) as gst_collected,
      COUNT(CASE WHEN status='preparing' THEN 1 END) as preparing,
      COUNT(CASE WHEN status='served' THEN 1 END) as served,
      COUNT(CASE WHEN status='completed' THEN 1 END) as completed
    FROM orders WHERE date(created_at) = ?
  `).get(today);
  res.json(stats);
});

const PORT = 5000;
app.listen(PORT, () => console.log(`\u2705 Server running on http://localhost:${PORT}`));
