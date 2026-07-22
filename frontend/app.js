const API = 'http://localhost:5000/api';
let menu = [], cart = [], activeCategory = 'All', settings = {};

const $ = s => document.querySelector(s);
const fmt = n => '₹' + Number(n).toFixed(2);
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}
async function api(url, opts = {}) {
  const r = await fetch(API + url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  return r.json();
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    const v = btn.dataset.view;
    $('#view-' + v).classList.add('active');
    if (v === 'preparing') loadOrders('preparing', 'prepGrid');
    if (v === 'served') loadOrders('served', 'srvGrid');
    if (v === 'completed') loadOrders('completed', 'cmpGrid');
    if (v === 'dashboard') loadDashboard();
    if (v === 'admin') { loadAdmin(); loadSettings(); }
    if (v === 'menus') loadMenuImages();
  };
});

function tickClock() {
  const d = new Date();
  $('#clock').textContent = d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}
setInterval(tickClock, 1000); tickClock();

async function loadMenu() {
  menu = await api('/menu');
  renderCategories();
  renderMenu();
}
function renderCategories() {
  const cats = ['All', ...new Set(menu.map(m => m.category))];
  $('#categories').innerHTML = cats.map(c => `<button class="cat-btn ${c===activeCategory?'active':''}" data-cat="${c}">${c}</button>`).join('');
  document.querySelectorAll('.cat-btn').forEach(b => b.onclick = () => { activeCategory = b.dataset.cat; renderCategories(); renderMenu(); });
}
function renderMenu() {
  const q = $('#searchMenu').value.toLowerCase();
  const list = menu.filter(m => (activeCategory === 'All' || m.category === activeCategory) && m.name.toLowerCase().includes(q));
  $('#menuGrid').innerHTML = list.map(m => `
    <div class="menu-card" data-id="${m.id}">
      <div class="cat">${m.category}</div>
      <div class="name">${m.name}</div>
      <div class="desc">${m.description || ''}</div>
      <div class="price">${fmt(m.price)}</div>
    </div>`).join('') || '<p style="color:#666;padding:20px;">No items</p>';
  document.querySelectorAll('.menu-card').forEach(c => c.onclick = () => addToCart(+c.dataset.id));
}
$('#searchMenu').oninput = renderMenu;

function addToCart(id) {
  const item = menu.find(m => m.id === id);
  const existing = cart.find(c => c.id === id);
  if (existing) existing.qty++;
  else cart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
  renderCart();
}
function changeQty(id, d) {
  const it = cart.find(c => c.id === id);
  it.qty += d;
  if (it.qty <= 0) cart = cart.filter(c => c.id !== id);
  renderCart();
}
function renderCart() {
  if (!cart.length) { $('#cartItems').innerHTML = '<p class="empty">No items added</p>'; }
  else {
    $('#cartItems').innerHTML = cart.map(c => `
      <div class="cart-item">
        <div class="info"><div class="n">${c.name}</div><div class="p">${fmt(c.price)} × ${c.qty} = ${fmt(c.price*c.qty)}</div></div>
        <div class="qty-ctrl"><button onclick="changeQty(${c.id},-1)">−</button><span>${c.qty}</span><button onclick="changeQty(${c.id},1)">+</button></div>
      </div>`).join('');
  }
  const sub = cart.reduce((s,c) => s + c.price*c.qty, 0);
  const gst = sub * 0.05;
  $('#subtotal').textContent = fmt(sub);
  $('#gst').textContent = fmt(gst);
  $('#total').textContent = fmt(sub + gst);
}
window.changeQty = changeQty;

$('#placeOrder').onclick = async () => {
  if (!cart.length) return toast('Cart is empty!');
  const tableNo = $('#tableNo').value.trim();
  if (!tableNo) return toast('Enter table number');
  const res = await api('/orders', { method: 'POST', body: JSON.stringify({ table_no: tableNo, customer_name: $('#custName').value, items: cart }) });
  $('#tokenNum').textContent = '#' + res.token;
  $('#tokenTotal').textContent = `Total: ${fmt(res.total)} (incl. 5% GST)`;
  $('#tokenModal').classList.add('active');
  cart = [];
  $('#tableNo').value = ''; $('#custName').value = '';
  renderCart();
  refreshBadges();
};
$('#closeToken').onclick = () => $('#tokenModal').classList.remove('active');

async function loadOrders(status, gridId) {
  const orders = await api('/orders?status=' + status);
  const grid = $('#' + gridId);
  if (!orders.length) { grid.innerHTML = `<p style="color:#666;padding:20px;">No ${status} orders.</p>`; return; }
  grid.innerHTML = orders.map(o => {
    const itemsHtml = o.items.map(i => `<div><span>${i.name} × ${i.qty}</span><span>${fmt(i.price*i.qty)}</span></div>`).join('');
    let actions = '';
    const trashSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6"/></svg>`;
    const delBtn = `<button class="btn-delete" title="Delete Order" onclick="deleteOrder(${o.id}, '${status}')">${trashSvg}</button>`;
    if (status === 'preparing') actions = `<button class="btn-serve" onclick="serveOrder(${o.id})">Mark Served</button>` + delBtn;
    else if (status === 'served') actions = `<button class="btn-bill" onclick="openBill(${o.id})">Generate Bill</button>` + delBtn;
    else actions = `<button class="btn-bill" style="background: transparent; color: var(--accent-yellow); border: 1px solid var(--accent-yellow);" onclick="openBill(${o.id}, true)">View Bill</button><span class="payment-tag">Paid: ${o.payment_method?.toUpperCase()}</span>` + delBtn;
    return `<div class="order-card ${status}">
      <div class="order-head">
        <span class="order-token">#${o.token}</span>
        <span class="order-time">${new Date(o.created_at).toLocaleTimeString()}</span>
      </div>
      <div class="order-meta">🪑 Table ${o.table_no || '-'} ${o.customer_name ? '• ' + o.customer_name : ''}</div>
      <div class="order-items">${itemsHtml}</div>
      <div class="order-total">${fmt(o.total)}</div>
      <div class="order-actions">${actions}</div>
    </div>`;
  }).join('');
}
async function serveOrder(id) {
  await api(`/orders/${id}/serve`, { method: 'PUT' });
  toast('Order marked as served');
  loadOrders('preparing', 'prepGrid');
  refreshBadges();
}
window.serveOrder = serveOrder;

let currentBillId = null;
window.openBill = async (id, isViewOnly = false) => {
  const status = isViewOnly ? 'completed' : 'served';
  const orders = await api('/orders?status=' + status);
  const o = orders.find(x => x.id === id);
  currentBillId = id;
  const items = o.items.map(i => `<tr><td>${i.name}</td><td>${i.qty}</td><td>${fmt(i.price*i.qty)}</td></tr>`).join('');
  const gstinToDisplay = settings.gstin || 'Not Provided';
  const addressToDisplay = settings.address || '123 Food Street, India';
  $('#billContent').innerHTML = `
    <h3>BISTRO 360</h3>
    <div class="sub">Fine Dining Restaurant<br>${addressToDisplay}<br>GSTIN: ${gstinToDisplay}</div>
    <div class="meta">
      <div>Token: #${o.token}</div>
      <div>Table: ${o.table_no} ${o.customer_name ? '• Customer: ' + o.customer_name : ''}</div>
      <div>Date: ${new Date().toLocaleString()}</div>
    </div>
    <table><tr><th>Item</th><th>Qty</th><th>Amt</th></tr>${items}</table>
    <div class="totals">
      <div class="row"><span>Subtotal</span><span>${fmt(o.subtotal)}</span></div>
      <div class="row"><span>CGST 2.5%</span><span>${fmt(o.gst/2)}</span></div>
      <div class="row"><span>SGST 2.5%</span><span>${fmt(o.gst/2)}</span></div>
      <div class="row grand"><span>TOTAL</span><span>${fmt(o.total)}</span></div>
    </div>
    <div class="thanks">⭐ Thank you for dining with us! ⭐</div>`;
  
  if (isViewOnly) {
    document.querySelector('#billModal .bill-actions').style.display = 'none';
    document.getElementById('downloadPdfBtn').style.display = 'block';
  } else {
    document.querySelector('#billModal .bill-actions').style.display = 'flex';
    document.getElementById('downloadPdfBtn').style.display = 'none';
  }
  
  $('#billModal').classList.add('active');
};

$('#downloadPdfBtn').onclick = () => {
  const element = document.getElementById('billContent');
  const opt = {
    margin:       10,
    filename:     `Bistro360_Bill_${currentBillId}.pdf`,
    image:        { type: 'jpeg', quality: 1 },
    html2canvas:  { scale: 3 },
    jsPDF:        { unit: 'mm', format: 'a5', orientation: 'portrait' }
  };
  html2pdf().set(opt).from(element).save();
};

$('#confirmPay').onclick = async () => {
  await api(`/orders/${currentBillId}/pay`, { method: 'PUT', body: JSON.stringify({ payment_method: $('#payMethod').value }) });
  toast('Payment successful!');
  $('#billModal').classList.remove('active');
  loadOrders('served', 'srvGrid');
  refreshBadges();
};
$('#closeBill').onclick = () => $('#billModal').classList.remove('active');

async function clearCompleted() {
  await api('/orders/completed', { method: 'DELETE' });
  toast('Completed orders cleared!');
  loadOrders('completed', 'cmpGrid');
  refreshBadges();
}
window.clearCompleted = clearCompleted;

async function deleteOrder(id, status) {
  await api('/orders/' + id, { method: 'DELETE' });
  toast('Order deleted!');
  let gridId = status === 'preparing' ? 'prepGrid' : (status === 'served' ? 'srvGrid' : 'cmpGrid');
  loadOrders(status, gridId);
  refreshBadges();
}
window.deleteOrder = deleteOrder;

async function loadDashboard() {
  const s = await api('/stats/today');
  $('#statsGrid').innerHTML = `
    <div class="stat-card"><div class="icon">📦</div><div class="label">Total Orders Today</div><div class="value">${s.total_orders}</div></div>
    <div class="stat-card green"><div class="icon">💰</div><div class="label">Total Revenue</div><div class="value">${fmt(s.revenue)}</div></div>
    <div class="stat-card"><div class="icon">🧾</div><div class="label">GST Collected</div><div class="value">${fmt(s.gst_collected)}</div></div>
    <div class="stat-card"><div class="icon">🔥</div><div class="label">Preparing</div><div class="value">${s.preparing}</div></div>
    <div class="stat-card"><div class="icon">🍽️</div><div class="label">Served (Awaiting Pay)</div><div class="value">${s.served}</div></div>
    <div class="stat-card green"><div class="icon">✅</div><div class="label">Completed</div><div class="value">${s.completed}</div></div>
  `;
}

let adminMenuItems = [];

async function loadAdmin() {
  adminMenuItems = await api('/menu');
  renderAdminMenu();
}

function renderAdminMenu() {
  const select = $('#adminCategoryFilter');
  if (!select) return;
  const filter = select.value || 'All';
  
  const categories = [...new Set(adminMenuItems.map(m => m.category))];
  const currentVal = select.value;
  select.innerHTML = '<option value="All">All Categories</option>' + 
    categories.map(c => `<option value="${c}">${c}</option>`).join('');
  if (categories.includes(currentVal)) select.value = currentVal;
  else select.value = 'All';
  
  const activeFilter = select.value;
  const filtered = activeFilter === 'All' ? adminMenuItems : adminMenuItems.filter(m => m.category === activeFilter);
  
  $('#adminMenuGrid').innerHTML = filtered.map(m => `
    <div class="menu-row">
      <div class="info"><span class="nm">${m.name}</span><span class="ct">${m.category}</span><span class="pr">${fmt(m.price)}</span></div>
      <div style="display:flex; gap:8px;">
        <button class="del-btn" style="color: var(--accent-yellow); background: transparent; border: 1px solid var(--accent-yellow);" onclick="openEditMenu(${m.id})">Edit</button>
        <button class="del-btn" onclick="delMenu(${m.id})">Delete</button>
      </div>
    </div>`).join('');
}

if ($('#adminCategoryFilter')) {
  $('#adminCategoryFilter').addEventListener('change', renderAdminMenu);
}
async function delMenu(id) {
  await api('/menu/' + id, { method: 'DELETE' });
  loadAdmin(); loadMenu();
}
window.delMenu = delMenu;

let editingMenuId = null;

window.openEditMenu = async (id) => {
  const items = await api('/menu');
  const item = items.find(i => i.id === id);
  if(!item) return;
  editingMenuId = id;
  $('#em-name').value = item.name;
  $('#em-cat').value = item.category;
  $('#em-price').value = item.price;
  $('#em-desc').value = item.description || '';
  $('#editMenuModal').classList.add('active');
};

$('#closeEditMenuModal').onclick = () => {
  $('#editMenuModal').classList.remove('active');
};

$('#saveEditMenuBtn').onclick = async () => {
  const name = $('#em-name').value.trim();
  const category = $('#em-cat').value.trim();
  const price = +$('#em-price').value;
  const description = $('#em-desc').value.trim();
  if (!name || !price) return toast('Name & price required');
  
  await api('/menu/' + editingMenuId, { method: 'PUT', body: JSON.stringify({ name, category, price, description }) });
  $('#editMenuModal').classList.remove('active');
  toast('Item updated!');
  loadAdmin(); loadMenu();
};

$('#importImageBtn').onclick = async () => {
  const f = $('#menuImageFile').files[0];
  if (!f) return toast('Choose a file first');
  
  $('#ocrLoader').classList.add('active');
  $('#importImageBtn').disabled = true;

  try {
    const fd = new FormData(); fd.append('file', f);
    const res = await fetch(API + '/menu/ocr-import', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    toast('Menu items imported successfully!');
    loadAdmin(); loadMenu();
  } catch(e) {
    toast(e.message || 'Import failed');
  } finally {
    $('#ocrLoader').classList.remove('active');
    $('#importImageBtn').disabled = false;
    $('#menuImageFile').value = '';
  }
};

if ($('#uploadOriginalMenuBtn')) {
  $('#uploadOriginalMenuBtn').onclick = async () => {
    const f = $('#originalMenuFile').files[0];
    if (!f) return toast('Choose an image first');
    
    $('#uploadOriginalMenuBtn').disabled = true;
    $('#uploadOriginalMenuBtn').textContent = 'Uploading...';
    
    try {
      const fd = new FormData(); fd.append('file', f);
      const res = await fetch(API + '/menu-images', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Upload failed');
      toast('Menu image uploaded!');
      loadMenuImages();
    } catch(e) {
      toast(e.message);
    } finally {
      $('#uploadOriginalMenuBtn').disabled = false;
      $('#uploadOriginalMenuBtn').textContent = 'Upload Image';
      $('#originalMenuFile').value = '';
    }
  };
}

async function loadMenuImages() {
  const urls = await fetch(API + '/menu-images').then(r => r.json());
  $('#menuImagesGrid').innerHTML = urls.length === 0 
    ? '<div style="grid-column:1/-1; text-align:center; padding: 40px; color: var(--text-dim);">No menu images uploaded yet.</div>'
    : urls.map(url => `
      <div class="order-card" style="display: flex; flex-direction: column;">
        <div style="flex: 1; cursor: pointer; border-radius: 8px; overflow: hidden; margin-bottom: 12px;" onclick="openLightbox('http://localhost:5000${url}')">
          <img src="http://localhost:5000${url}" style="width: 100%; height: 200px; object-fit: cover; display: block; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
        </div>
        <div style="display: flex; justify-content: center;">
          <button class="btn-delete" style="width: 40px !important; height: 40px !important; border-radius: 50% !important; padding: 0 !important; display: flex; justify-content: center; align-items: center;" onclick="deleteMenuImage('${url.split('/').pop()}')" title="Delete">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6"/></svg>
          </button>
        </div>
      </div>
    `).join('');
}

window.openLightbox = (src) => {
  $('#lightboxImg').src = src;
  $('#lightboxOverlay').classList.add('active');
};

window.deleteMenuImage = async (filename) => {
  await fetch(API + '/menu-images/' + filename, { method: 'DELETE' });
  loadMenuImages();
};

window.deleteAllMenuImages = async () => {
  const urls = await fetch(API + '/menu-images').then(r => r.json());
  for (const url of urls) {
    await fetch(API + '/menu-images/' + url.split('/').pop(), { method: 'DELETE' });
  }
  loadMenuImages();
};

$('#addItemBtn').onclick = async () => {
  const name = $('#m-name').value, category = $('#m-cat').value, price = +$('#m-price').value, description = $('#m-desc').value;
  if (!name || !price) return toast('Name & price required');
  await api('/menu', { method: 'POST', body: JSON.stringify({ name, category, price, description }) });
  $('#m-name').value=''; $('#m-cat').value=''; $('#m-price').value=''; $('#m-desc').value='';
  loadAdmin(); loadMenu();
  toast('Item added');
};

async function loadSettings() {
  settings = await api('/settings');
}

let currentSettingKey = '';

$('#openGstinModalBtn').onclick = () => {
  currentSettingKey = 'gstin';
  $('#settingModalTitle').textContent = 'Update GSTIN Number';
  $('#settingInput').value = settings.gstin || '';
  $('#settingModal').classList.add('active');
};

$('#openAddressModalBtn').onclick = () => {
  currentSettingKey = 'address';
  $('#settingModalTitle').textContent = 'Update Restaurant Address';
  $('#settingInput').value = settings.address || '';
  $('#settingModal').classList.add('active');
};

$('#closeSettingModal').onclick = () => {
  $('#settingModal').classList.remove('active');
};

$('#confirmSettingBtn').onclick = async () => {
  const val = $('#settingInput').value.trim();
  if(!val) return toast('Value cannot be empty');
  await api('/settings', { method: 'PUT', body: JSON.stringify({ key: currentSettingKey, value: val }) });
  toast('Setting Updated!');
  loadSettings();
  $('#settingModal').classList.remove('active');
};

async function refreshBadges() {
  const s = await api('/stats/today');
  $('#b-prep').textContent = s.preparing;
  $('#b-srv').textContent = s.served;
  $('#b-cmp').textContent = s.completed;
}

loadMenu();
loadSettings();
refreshBadges();
setInterval(refreshBadges, 10000);

// Theme Toggle
const themeToggle = document.getElementById('themeToggle');
const isLight = localStorage.getItem('theme') === 'light';
if (isLight) {
  document.body.classList.add('light-theme');
  themeToggle.textContent = '🌙 Dark Mode';
}

themeToggle.onclick = () => {
  document.body.classList.toggle('light-theme');
  const light = document.body.classList.contains('light-theme');
  localStorage.setItem('theme', light ? 'light' : 'dark');
  themeToggle.textContent = light ? '🌙 Dark Mode' : '🌞 Light Mode';
};
