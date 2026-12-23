const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

let allMedicines = [];
let allOrders = [];

async function api(url, body, method) {
  const opts = body !== undefined ? {
    method: method || 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  } : (method ? { method } : undefined);
  const r = await fetch(url, opts);
  const d = await r.json();
  if (!r.ok) throw Error(d.error || 'Request failed');
  return d;
}

function showToast(msg, type = 'default') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

async function checkAdmin() {
  try {
    const u = await api('/api/admin/me');
    $('login-view').hidden = true;
    $('app-view').hidden = false;
    $('admin-user-pill').textContent = `${u.name} (${u.email})`;
    loadAll();
  } catch {
    $('login-view').hidden = false;
    $('app-view').hidden = true;
  }
}

async function adminLogin(e) {
  e.preventDefault();
  $('login-err').textContent = '';
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) { btn.disabled = true; btn.textContent = 'Signing in...'; }
  const d = Object.fromEntries(new FormData(e.target));
  try {
    await api('/api/admin/login', d);
    await checkAdmin();
  } catch (err) {
    $('login-err').textContent = err.message;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Sign In to Admin Portal'; }
  }
}

async function adminLogout() {
  await api('/api/logout', {});
  checkAdmin();
}

function switchTab(tab, btn) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.tab-pane').forEach(p => p.hidden = true);
  $('tab-' + tab).hidden = false;
  const titles = {
    overview: 'Overview',
    medicines: 'Medicines & Stock Management',
    orders: 'Customer Orders',
    settings: 'Store & Cashfree Settings'
  };
  $('page-title').textContent = titles[tab] || 'Admin';
  if (tab === 'overview') loadOverview();
  if (tab === 'medicines') loadMedicines();
  if (tab === 'orders') loadOrders();
  if (tab === 'settings') loadSettings();
}

async function loadAll() {
  await Promise.all([loadOverview(), loadMedicines(), loadOrders(), loadSettings()]);
}

async function loadOverview() {
  const d = await api('/api/admin/dashboard');
  const k = d.kpis;
  $('kpi-grid').innerHTML = `
    <div class="kpi-card"><span>Total Revenue</span><strong>₹${k.total_revenue.toFixed(0)}</strong></div>
    <div class="kpi-card"><span>Online Paid (Cashfree)</span><strong>₹${k.paid_revenue.toFixed(0)}</strong></div>
    <div class="kpi-card"><span>Total Orders</span><strong>${k.total_orders}</strong></div>
    <div class="kpi-card"><span>Active Medicines</span><strong>${k.active_medicines} / ${k.total_medicines}</strong></div>
    <div class="kpi-card warn"><span>Low / Out of Stock</span><strong>${k.low_stock_count + k.out_of_stock_count}</strong></div>
  `;

  $('low-stock-list').innerHTML = d.low_stock.length
    ? d.low_stock.map(m => `
        <div class="alert-row">
          <div><b>${esc(m.name)}</b> <small>(₹${m.price})</small></div>
          <span class="pill ${m.stock <= 0 ? 'out' : 'low'}">${m.stock <= 0 ? 'Out of stock' : `${m.stock} left`}</span>
        </div>
      `).join('')
    : '<p style="color:var(--muted);font-size:13px">All active medicines are well stocked.</p>';

  $('recent-orders-list').innerHTML = d.recent_orders.length
    ? d.recent_orders.map(o => `
        <div class="alert-row">
          <div><b>#${esc(o.order_code)}</b> · ${esc(o.customer_name)} <small>(${esc(o.payment_method)})</small></div>
          <div><b>₹${o.total}</b> · <span class="pill ok">${esc(o.status)}</span></div>
        </div>
      `).join('')
    : '<p style="color:var(--muted);font-size:13px">No orders placed yet.</p>';
}

async function loadMedicines() {
  allMedicines = await api('/api/admin/medicines');
  renderMedicinesTable();
}

function renderMedicinesTable() {
  const q = ($('med-search')?.value || '').toLowerCase().trim();
  const cat = $('med-cat-filter')?.value || 'All';
  const filtered = allMedicines.filter(m =>
    (cat === 'All' || m.category === cat) &&
    (!q || m.name.toLowerCase().includes(q) || (m.brand || '').toLowerCase().includes(q))
  );

  $('meds-tbody').innerHTML = filtered.map(m => `
    <tr>
      <td>#${m.id}</td>
      <td>
        <strong>${esc(m.name)}</strong><br>
        <small style="color:var(--muted)">${esc(m.brand)} · ${esc(m.pack_size)}</small>
      </td>
      <td>${esc(m.category)}</td>
      <td><input class="inline-num" id="p-${m.id}" type="number" step="0.01" min="0" value="${m.price}"></td>
      <td><input class="inline-num" id="m-${m.id}" type="number" step="0.01" min="0" value="${m.mrp}"></td>
      <td><input class="inline-num" id="s-${m.id}" type="number" min="0" value="${m.stock}"></td>
      <td>${m.rx_required ? '<span class="pill out">Rx</span>' : '<span class="pill ok">OTC</span>'}</td>
      <td>
        <label style="display:flex;align-items:center;gap:5px;font-size:12px">
          <input type="checkbox" id="a-${m.id}" ${m.active ? 'checked' : ''} onchange="quickSave(${m.id})">
          ${m.active ? 'Active' : 'Hidden'}
        </label>
      </td>
      <td>
        <div class="row-actions">
          <button class="btn-sm save" onclick="quickSave(${m.id})">Save</button>
          <button class="btn-sm" onclick="openMedModal(${m.id})">Edit</button>
          <button class="btn-sm del" onclick="deleteMedicine(${m.id}, '${esc(m.name)}')">Delete</button>
        </div>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:20px">No medicines found.</td></tr>';
}

async function quickSave(id) {
  try {
    await api(`/api/admin/medicines/${id}/quick`, {
      price: Number($(`p-${id}`).value),
      mrp: Number($(`m-${id}`).value),
      stock: Number($(`s-${id}`).value),
      active: $(`a-${id}`).checked ? 1 : 0
    }, 'PATCH');
    showToast('Price & stock updated', 'success');
    loadMedicines();
    loadOverview();
  } catch (err) {
    showToast(err.message, 'warning');
  }
}

function openMedModal(id) {
  const form = $('med-form');
  form.reset();
  if (id) {
    const m = allMedicines.find(x => x.id === id);
    if (!m) return;
    $('med-dlg-title').textContent = `Edit ${m.name}`;
    form.id.value = m.id;
    form.name.value = m.name;
    form.category.value = m.category;
    form.brand.value = m.brand || '';
    form.pack_size.value = m.pack_size || '';
    form.price.value = m.price;
    form.mrp.value = m.mrp;
    form.stock.value = m.stock;
    form.kind.value = m.kind || 'strip';
    form.description.value = m.description || '';
    form.uses.value = m.uses || '';
    form.precautions.value = m.precautions || '';
    form.rx_required.checked = Boolean(m.rx_required);
    form.active.checked = Boolean(m.active);
  } else {
    $('med-dlg-title').textContent = 'Add New Medicine';
    form.id.value = '';
    form.active.checked = true;
  }
  $('med-dialog').showModal();
}

async function saveMedicine(e) {
  e.preventDefault();
  const f = e.target;
  const payload = {
    name: f.name.value,
    category: f.category.value,
    brand: f.brand.value,
    pack_size: f.pack_size.value,
    price: Number(f.price.value),
    mrp: Number(f.mrp.value || f.price.value),
    stock: Number(f.stock.value),
    kind: f.kind.value,
    description: f.description.value,
    uses: f.uses.value,
    precautions: f.precautions.value,
    rx_required: f.rx_required.checked,
    active: f.active.checked
  };
  try {
    if (f.id.value) {
      await api(`/api/admin/medicines/${f.id.value}`, payload, 'PUT');
      showToast('Medicine updated', 'success');
    } else {
      await api('/api/admin/medicines', payload, 'POST');
      showToast('Medicine added to store', 'success');
    }
    $('med-dialog').close();
    loadMedicines();
    loadOverview();
  } catch (err) {
    showToast(err.message, 'warning');
  }
}

async function deleteMedicine(id, name) {
  if (!confirm(`Delete "${name}" from the store?`)) return;
  try {
    await api(`/api/admin/medicines/${id}`, {}, 'DELETE');
    showToast('Medicine deleted', 'default');
    loadMedicines();
    loadOverview();
  } catch (err) {
    showToast(err.message, 'warning');
  }
}

async function loadOrders() {
  allOrders = await api('/api/admin/orders');
  renderOrdersTable();
}

function renderOrdersTable() {
  const st = $('order-status-filter')?.value || 'All';
  const list = allOrders.filter(o => st === 'All' || o.status === st);
  const statuses = ['Placed', 'Confirmed', 'Packed', 'Out for delivery', 'Delivered', 'Cancelled'];

  $('orders-tbody').innerHTML = list.map(o => `
    <tr>
      <td><strong>#${esc(o.order_code)}</strong></td>
      <td>
        <b>${esc(o.customer_name)}</b><br>
        <small>${esc(o.phone)} · ${esc(o.address)}</small>
      </td>
      <td style="max-width:240px">${esc(o.items_summary)}</td>
      <td><strong>₹${o.total}</strong></td>
      <td>
        <b>${esc(o.payment_method)}</b><br>
        <small>${esc(o.payment_status)}</small>
        ${o.payment_ref ? `<br><small style="color:var(--muted)">${esc(o.payment_ref)}</small>` : ''}
      </td>
      <td>
        <select class="btn-sm" onchange="updateOrderStatus(${o.id}, this.value)">
          ${statuses.map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </td>
      <td>${o.rx ? `<a href="${esc(o.rx)}" target="_blank">View Rx</a>` : '—'}</td>
    </tr>
  `).join('') || '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">No orders yet.</td></tr>';
}

async function updateOrderStatus(id, status) {
  try {
    await api(`/api/admin/orders/${id}`, { status }, 'PATCH');
    showToast(`Order status updated to ${status}`, 'success');
    loadOrders();
    loadOverview();
  } catch (err) {
    showToast(err.message, 'warning');
  }
}

async function loadSettings() {
  const s = await api('/api/admin/settings');
  const f = $('settings-form');
  f.store_name.value = s.store_name || '';
  f.delivery_fee.value = s.delivery_fee || '29';
  f.free_delivery_above.value = s.free_delivery_above || '299';
  f.cashfree_mode.value = s.cashfree_mode || 'demo';
}

async function saveSettings(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  try {
    await api('/api/admin/settings', d);
    showToast('Settings saved', 'success');
  } catch (err) {
    showToast(err.message, 'warning');
  }
}

checkAdmin();
