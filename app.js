const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let user = null;
let guestOrders = JSON.parse(localStorage.getItem("quickmeds-guest-orders") || "[]");

async function api(u, body, method) {
  const opts = body ? {
    method: method || 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  } : undefined;
  const r = await fetch(u, opts);
  const d = await r.json();
  if (!r.ok) throw Error(d.error || 'Request failed');
  return d;
}

function show(html) {
  $('qm-body').innerHTML = html;
  $('qm').showModal();
}

function info(id) {
  const m = medicines.find(x => x.id === id);
  if (!m) return;
  const q = encodeURIComponent(m.name);
  const discount = m.mrp > m.price ? Math.round(((m.mrp - m.price) / m.mrp) * 100) : 0;
  show(`
    <div class="med-detail">
      <div class="med-detail-head">
        <span class="category">${esc(m.category)}</span>
        ${m.rx_required ? '<span class="rx-badge">Rx Required</span>' : '<span class="otc-badge">OTC</span>'}
      </div>
      <h3>${esc(m.name)}</h3>
      <p class="med-detail-sub">${esc(m.brand)} · ${esc(m.pack_size)}</p>
      <div class="med-detail-price">
        <b>₹${m.price}</b>
        ${m.mrp > m.price ? `<span class="mrp">₹${m.mrp}</span><span class="off-badge">${discount}% OFF</span>` : ''}
        <span class="stock-pill ${m.stock > 0 ? 'in' : 'out'}">${m.stock > 0 ? `${m.stock} in stock` : 'Out of stock'}</span>
      </div>
      ${m.description ? `<p class="med-desc">${esc(m.description)}</p>` : ''}
      <div class="med-facts">
        ${m.uses ? `<p><b>Used for:</b> ${esc(m.uses)}</p>` : ''}
        ${m.side_effects ? `<p><b>Possible side effects:</b> ${esc(m.side_effects)}</p>` : ''}
        ${m.precautions ? `<p><b>Precautions:</b> ${esc(m.precautions)}</p>` : ''}
        <p><b>Dose &amp; Storage:</b> Follow the pack label or your doctor's advice. Keep away from children.</p>
      </div>
      <div class="med-detail-actions">
        <button ${m.stock <= 0 ? 'disabled' : ''} onclick="addToCart(${m.id});$('qm').close()">${m.stock <= 0 ? 'Out of Stock' : 'Add to Cart — ₹' + m.price}</button>
        <a target="_blank" rel="noopener" href="https://www.1mg.com/search/all?name=${q}">Compare on 1mg ↗</a>
      </div>
    </div>
  `);
}

function authForm(signup) {
  show(`
    <h3>${signup ? 'Create account' : 'Log in to QuickMeds'}</h3>
    <p class="modal-sub">${signup ? 'Save addresses & view all your past orders.' : 'Access your saved address and order history.'}</p>
    <form onsubmit="auth(event,${signup})">
      ${signup ? `
        <input name="name" placeholder="Full Name" required>
        <input name="phone" placeholder="10-digit mobile number" pattern="[0-9]{10}" required>
        <input name="address" placeholder="Default delivery address" required>
        <input type="hidden" name="role" value="customer">
      ` : ''}
      <input name="email" type="email" placeholder="Email address" required>
      <input name="password" type="password" placeholder="Password (6+ characters)" required>
      <button class="primary-btn">${signup ? 'Create Account' : 'Log in'}</button>
    </form>
    <p class="modal-switch">
      <a href="#" onclick="authForm(${!signup});return false">${signup ? 'Already have an account? Log in' : 'New to QuickMeds? Create an account'}</a>
    </p>
  `);
}

async function auth(e, signup) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  try {
    user = await api(signup ? '/api/signup' : '/api/login', d);
    $('qm').close();
    showToast(`Welcome, ${user.name}!`, 'success');
    refresh();
  } catch (x) {
    fail(x);
  }
}

async function account() {
  if (!user) return authForm(false);
  await api('/api/logout', {});
  user = null;
  showToast('Logged out', 'default');
  refresh();
}

const locate = () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => ok([p.coords.latitude, p.coords.longitude]), no, { timeout: 8000 }));

async function nearby() {
  let at;
  try { at = await locate(); } catch { showToast('Allow location to find stores near you', 'warning'); return; }
  $('map').src = `https://maps.google.com/maps?q=${encodeURIComponent('medical store near ' + at.join(','))}&z=14&output=embed`;
  $('map').hidden = false;
  const km = s => Math.hypot(s.lat - at[0], (s.lng - at[1]) * Math.cos(at[0] * Math.PI / 180)) * 111;
  const list = (await api('/api/stores')).filter(s => s.lat).sort((a, b) => km(a) - km(b));
  $('stores').innerHTML = list.map(s => `<p><b>${esc(s.name)}</b>, ${esc(s.address)} (${km(s).toFixed(1)} km) <a href="tel:${esc(s.phone)}">Call</a></p>`).join('') || '<p>QuickMeds Central Pharmacy is ready to deliver to your area.</p>';
}

function renderOrderCard(o) {
  const canCancel = ['Placed', 'Payment Pending', 'Confirmed'].includes(o.status);
  const payBadge = (o.payment_status || '').includes('Paid')
    ? `<span class="pay-badge paid">✓ ${esc(o.payment_status)}</span>`
    : `<span class="pay-badge cod">${esc(o.payment_method)} · ${esc(o.payment_status)}</span>`;

  return `
    <div class="order-card">
      <div class="order-top">
        <div>
          <strong>#${esc(o.order_code || o.id)}</strong>
          <span class="order-status st-${esc((o.status || '').toLowerCase().replace(/\s+/g, '-'))}">${esc(o.status)}</span>
        </div>
        ${payBadge}
      </div>
      <p class="order-items">${esc(o.items_summary || o.items)}</p>
      <div class="order-meta">
        <span>Total: <b>₹${o.total}</b></span>
        <span>Deliver to: ${esc(o.address)} (${esc(o.phone)})</span>
      </div>
      ${o.payment_ref ? `<small class="pay-ref">Ref: ${esc(o.payment_ref)}</small>` : ''}
      ${canCancel ? `<button class="cancel-btn" onclick="cancelOrder(${o.id}, '${esc(o.order_code || '')}')">Cancel Order</button>` : ''}
    </div>
  `;
}

async function refresh() {
  user = await api('/api/me');
  $('who').textContent = user ? `Log out (${user.name.split(' ')[0]})` : 'Log in';
  const list = user ? await api('/api/orders') : [];
  const ordersSec = $('orders');
  if (user && list.length) {
    ordersSec.hidden = false;
    ordersSec.innerHTML = `<h2>My Orders</h2><div class="orders-grid">${list.map(renderOrderCard).join('')}</div>`;
  } else if (guestOrders.length) {
    ordersSec.hidden = false;
    ordersSec.innerHTML = `<h2>Recent Orders</h2><div class="orders-grid">${guestOrders.map(renderOrderCard).join('')}</div>`;
  } else {
    ordersSec.hidden = true;
  }
}

function openTrackLookup() {
  show(`
    <h3>Track Your Order</h3>
    <p class="modal-sub">Enter your Order Code (e.g. QM123456) and phone number.</p>
    <form onsubmit="lookupOrder(event)">
      <input name="order_code" placeholder="Order Code (e.g. QM...)" required>
      <input name="phone" placeholder="Phone number used at checkout" required>
      <button class="primary-btn">Find Order</button>
    </form>
    <div id="track-result"></div>
  `);
}

async function lookupOrder(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  try {
    const res = await api(`/api/orders?order_code=${encodeURIComponent(d.order_code)}&phone=${encodeURIComponent(d.phone)}`);
    $('track-result').innerHTML = res.length
      ? res.map(renderOrderCard).join('')
      : '<p style="color:#c0392b;margin-top:10px">No matching order found. Check the order code and phone number.</p>';
  } catch (x) {
    fail(x);
  }
}

// ---------------------------------------------------------
// CHECKOUT: CASH ON DELIVERY + CASHFREE PAYMENT GATEWAY
// ---------------------------------------------------------

window.openPayment = () => {
  if (!cart.length) return showToast('Your cart is empty', 'warning');
  if ($('cart-sidebar').classList.contains('open')) toggleCart();

  const subtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const freeAbove = Number(storeConfig.free_delivery_above || 299);
  const baseFee = Number(storeConfig.delivery_fee || 29);
  const deliveryFee = (freeAbove > 0 && subtotal >= freeAbove) ? 0 : baseFee;
  const total = subtotal + deliveryFee;
  const needsRx = cart.some(i => i.rx_required);

  show(`
    <h3>Checkout</h3>
    <p class="modal-sub">${cart.reduce((s, i) => s + i.quantity, 0)} item(s) · Total payable: <b>₹${total.toFixed(0)}</b></p>
    <form onsubmit="placeOrder(event)" class="checkout-form">
      <div class="form-row">
        <input name="name" placeholder="Full Name *" value="${esc(user?.name || '')}" required>
        <input name="phone" placeholder="10-digit Mobile *" pattern="[0-9]{10}" value="${esc(user?.phone || '')}" required>
      </div>
      <input name="email" type="email" placeholder="Email (for order receipt)" value="${esc(user?.email || '')}">
      <input name="address" placeholder="House/Flat, Street, Landmark *" value="${esc(user?.address || '')}" required>
      <div class="form-row">
        <input name="city" placeholder="City *" required>
        <input name="pincode" placeholder="Pincode *" pattern="[0-9]{6}" required>
      </div>

      ${needsRx ? `
        <div class="rx-upload-box">
          <label><b>📋 Prescription Photo Required (under 2 MB)</b></label>
          <input type="file" id="rxfile" accept="image/*" required>
        </div>
      ` : ''}

      <div class="pay-methods">
        <p class="pay-label">Select Payment Method</p>
        <label class="pay-option">
          <input type="radio" name="payment_method" value="COD" checked>
          <div>
            <strong>💵 Cash on Delivery (COD)</strong>
            <small>Pay cash or UPI at your doorstep on delivery</small>
          </div>
        </label>
        <label class="pay-option">
          <input type="radio" name="payment_method" value="CASHFREE">
          <div>
            <strong>💳 Cashfree Payment Gateway</strong>
            <small>Pay online via UPI, Credit/Debit Card, Netbanking &amp; Wallets</small>
          </div>
        </label>
      </div>

      <div class="checkout-summary">
        <span>Subtotal: ₹${subtotal.toFixed(0)}</span>
        <span>Delivery: ${deliveryFee === 0 ? 'FREE' : '₹' + deliveryFee}</span>
        <strong>Payable: ₹${total.toFixed(0)}</strong>
      </div>

      <button class="primary-btn" id="place-order-btn">Complete Order — ₹${total.toFixed(0)}</button>
    </form>
  `);
};

const dataUrl = f => new Promise(ok => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.readAsDataURL(f);
});

async function placeOrder(e) {
  e.preventDefault();
  const btn = $('place-order-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Processing...'; }
  try {
    const form = Object.fromEntries(new FormData(e.target));
    const f = $('rxfile')?.files[0];
    if (f && f.size > 2e6) throw Error('Prescription photo must be under 2 MB');

    const payload = {
      ...form,
      rx: f ? await dataUrl(f) : '',
      items: cart.map(i => ({ id: i.id, quantity: i.quantity })),
    };

    const order = await api('/api/orders', payload);

    if (form.payment_method === 'COD') {
      finishOrderSuccess(order);
    } else {
      await startCashfreeFlow(order);
    }
  } catch (x) {
    fail(x);
    if (btn) { btn.disabled = false; btn.textContent = 'Retry Order'; }
  }
}

function ensureCashfreeSDK() {
  if (window.Cashfree) return Promise.resolve(window.Cashfree);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    s.onload = () => window.Cashfree ? resolve(window.Cashfree) : reject(Error('Cashfree SDK failed to initialize'));
    s.onerror = () => reject(Error('Could not load Cashfree payment gateway. Check internet/adblocker.'));
    document.head.appendChild(s);
  });
}

async function startCashfreeFlow(order) {
  const cf = await api('/api/payment/cashfree/create', { order_code: order.order_code });

  if (cf.mode !== 'demo') {
    if (!cf.payment_session_id) throw Error('Cashfree payment session was not returned.');
    const CashfreeSDK = await ensureCashfreeSDK();
    $('qm').close(); // Close <dialog> so it does not sit above Cashfree's payment modal
    const cashfree = CashfreeSDK({ mode: cf.mode });
    const result = await cashfree.checkout({
      paymentSessionId: cf.payment_session_id,
      redirectTarget: "_modal"
    });
    if (result?.error) {
      showToast(result.error.message || 'Cashfree payment was cancelled.', 'warning');
      return;
    }
    const verified = await api('/api/payment/cashfree/verify', { order_code: order.order_code });
    if (!verified.paid) {
      showToast('Payment not completed yet.', 'warning');
      return;
    }
    order.payment_status = 'Paid (Cashfree)';
    order.payment_ref = verified.payment_ref;
    order.status = 'Placed';
    finishOrderSuccess(order);
    return;
  }

  // Interactive Cashfree Payment Gateway Modal (Sandbox / Demo Mode)
  show(`
    <div class="cf-gateway">
      <div class="cf-header">
        <div class="cf-brand">
          <span class="cf-logo">CF</span>
          <div>
            <strong>Cashfree Payments</strong>
            <small>Secure Checkout · Order #${esc(order.order_code)}</small>
          </div>
        </div>
        <div class="cf-amount">₹${order.total}</div>
      </div>

      <div class="cf-tabs">
        <button type="button" class="cf-tab active" onclick="selectCfTab('UPI', this)">UPI / QR</button>
        <button type="button" class="cf-tab" onclick="selectCfTab('Card', this)">Card</button>
        <button type="button" class="cf-tab" onclick="selectCfTab('Netbanking', this)">Netbanking</button>
        <button type="button" class="cf-tab" onclick="selectCfTab('Wallet', this)">Wallets</button>
      </div>

      <div id="cf-panel" class="cf-panel">
        <p>Pay instantly using Google Pay, PhonePe, Paytm or BHIM UPI</p>
        <input id="cf-input" placeholder="Enter UPI ID (e.g. name@okaxis)" value="customer@upi">
      </div>

      <div class="cf-actions">
        <button class="cf-pay-btn" onclick="completeDemoCashfree('${esc(order.order_code)}', 'PAID', ${order.id})">
          Pay ₹${order.total} Securely
        </button>
        <button type="button" class="cf-fail-btn" onclick="completeDemoCashfree('${esc(order.order_code)}', 'FAILED', ${order.id})">
          Cancel / Simulate Failure
        </button>
      </div>
      <p class="cf-secure-note">🔒 256-bit SSL Encrypted · Powered by Cashfree Gateway</p>
    </div>
  `);
}

let selectedCfChannel = 'UPI';
function selectCfTab(channel, el) {
  selectedCfChannel = channel;
  document.querySelectorAll('.cf-tab').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  const panel = $('cf-panel');
  if (channel === 'UPI') {
    panel.innerHTML = `<p>Pay instantly using Google Pay, PhonePe, Paytm or BHIM UPI</p><input id="cf-input" placeholder="Enter UPI ID (e.g. name@okaxis)" value="customer@upi">`;
  } else if (channel === 'Card') {
    panel.innerHTML = `<p>Credit / Debit Card (Visa, Mastercard, RuPay)</p><input id="cf-input" placeholder="Card Number" value="4111 •••• •••• 1111"><div class="form-row"><input placeholder="MM/YY" value="12/28"><input placeholder="CVV" value="123"></div>`;
  } else if (channel === 'Netbanking') {
    panel.innerHTML = `<p>Select your Bank</p><select id="cf-input"><option>HDFC Bank</option><option>ICICI Bank</option><option>State Bank of India</option><option>Axis Bank</option><option>Kotak Mahindra Bank</option></select>`;
  } else {
    panel.innerHTML = `<p>Select Mobile Wallet</p><select id="cf-input"><option>Amazon Pay</option><option>Paytm Wallet</option><option>PhonePe Wallet</option><option>Mobikwik</option></select>`;
  }
}

async function completeDemoCashfree(orderCode, status, orderId) {
  try {
    const res = await api('/api/payment/cashfree/verify', {
      order_code: orderCode,
      status,
      channel: selectedCfChannel
    });
    finishOrderSuccess({
      id: res.id || orderId,
      order_code: orderCode,
      total: res.total,
      payment_method: 'CASHFREE',
      payment_status: `Paid (${selectedCfChannel})`,
      payment_ref: res.payment_ref,
      status: 'Placed'
    });
  } catch (x) {
    showToast(x.message, 'warning');
    $('qm').close();
    loadCatalog();
  }
}

function finishOrderSuccess(order) {
  cart = [];
  saveCart();
  updateCart();
  loadCatalog();

  if (!user) {
    guestOrders.unshift({
      ...order,
      items_summary: 'Recent QuickMeds Order',
      address: 'Saved Delivery Address',
      phone: ''
    });
    guestOrders = guestOrders.slice(0, 5);
    localStorage.setItem("quickmeds-guest-orders", JSON.stringify(guestOrders));
  }

  show(`
    <div class="order-success">
      <div class="success-tick">✓</div>
      <h3>Order Confirmed!</h3>
      <p>Thank you for ordering with QuickMeds.</p>
      <div class="success-box">
        <p><span>Order Code</span><b>#${esc(order.order_code)}</b></p>
        <p><span>Total Amount</span><b>₹${order.total}</b></p>
        <p><span>Payment</span><b>${esc(order.payment_method)} (${esc(order.payment_status)})</b></p>
        ${order.payment_ref ? `<p><span>Payment Ref</span><b>${esc(order.payment_ref)}</b></p>` : ''}
      </div>
      <button class="primary-btn" onclick="$('qm').close();refresh();$('orders').scrollIntoView()">View Order Status</button>
    </div>
  `);
  showToast(`Order #${order.order_code} placed!`, 'success');
}

async function cancelOrder(id, orderCode) {
  try {
    const target = (id && id !== 'undefined') ? id : orderCode;
    await api('/api/cancel/' + encodeURIComponent(target), { order_code: orderCode });
    guestOrders = guestOrders.map(o => (o.id === id || o.order_code === orderCode) ? { ...o, status: 'Cancelled' } : o);
    localStorage.setItem("quickmeds-guest-orders", JSON.stringify(guestOrders));
    showToast('Order cancelled & stock restored', 'default');
    loadCatalog();
    refresh();
  } catch (x) {
    showToast(x.message, 'warning');
  }
}

async function loadCatalog() {
  try {
    const [meds, cfg] = await Promise.all([
      api('/api/medicines'),
      api('/api/store-config')
    ]);
    medicines = meds;
    storeConfig = cfg;
    const freeLbl = $('free-above-lbl');
    if (freeLbl) freeLbl.textContent = cfg.free_delivery_above;

    // Sync cart prices and stock with live server data
    const byId = Object.fromEntries(meds.map(m => [m.id, m]));
    cart = cart.filter(i => byId[i.id] && byId[i.id].stock > 0).map(i => ({
      ...i,
      price: byId[i.id].price,
      mrp: byId[i.id].mrp,
      stock: byId[i.id].stock,
      quantity: Math.min(i.quantity, byId[i.id].stock)
    }));
    saveCart();
    updateCart();
    applyFilters();
  } catch (e) {
    console.error(e);
  }
}

async function ask(e) {
  e.preventDefault();
  $('answer').textContent = 'Thinking…';
  try {
    $('answer').textContent = (await api('/api/chat', { q: $('q').value })).a;
  } catch (x) {
    $('answer').textContent = x.message;
  }
}

function fail(x) {
  let p = $('qm-err');
  if (!p) {
    $('qm-body').insertAdjacentHTML('beforeend', '<p id="qm-err" role="alert" style="color:#c0392b;margin-top:8px;font-weight:600"></p>');
    p = $('qm-err');
  }
  p.textContent = x.message;
}

// Check if returning from Cashfree redirect
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('cf_order_id')) {
  const code = urlParams.get('cf_order_id');
  api('/api/payment/cashfree/verify', { order_code: code })
    .then(r => finishOrderSuccess({ order_code: code, total: r.total || '', payment_method: 'CASHFREE', payment_status: 'Paid', payment_ref: r.payment_ref, status: 'Placed' }))
    .catch(err => showToast(err.message, 'warning'));
  window.history.replaceState({}, document.title, '/');
}

// ---------------------------------------------------------
// AI MEDICINE SUGGESTIONS ON ADD TO CART
// ---------------------------------------------------------

async function fetchAISuggestions(medicineId) {
  const box = $('ai-cart-suggestions');
  if (!box) return;
  try {
    const res = await api('/api/ai/suggest', {
      medicine_id: medicineId,
      cart_ids: cart.map(i => i.id)
    });
    const list = res.suggestions || [];
    if (!list.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.innerHTML = `
      <div class="ai-sug-head">✨ AI Suggested Add-ons</div>
      ${list.map(m => `
        <div class="ai-sug-row">
          <div>
            <strong>${esc(m.name)}</strong> <small>₹${m.price}</small>
            <p>${esc(m.reason)}</p>
          </div>
          <button onclick="addToCart(${m.id})">+ Add</button>
        </div>
      `).join('')}
    `;
  } catch {
    box.hidden = true;
  }
}

// ---------------------------------------------------------
// AI CAMERA PRESCRIPTION SCANNER (BACKEND API KEY ONLY)
// ---------------------------------------------------------

let rxStream = null;
function stopRxCamera() {
  if (rxStream) {
    rxStream.getTracks().forEach(t => t.stop());
    rxStream = null;
  }
}

$('qm')?.addEventListener('close', stopRxCamera);

async function openRxScanner() {
  show(`
    <div class="rx-scanner">
      <h3>📷 AI Prescription Scanner</h3>
      <p class="modal-sub">Point your camera at a doctor's prescription or upload a photo. AI will read the medicines &amp; their use cases.</p>
      <div class="rx-cam-box">
        <video id="rx-video" autoplay playsinline muted></video>
        <canvas id="rx-canvas" hidden></canvas>
      </div>
      <div class="rx-cam-actions">
        <button type="button" class="primary-btn" onclick="captureAndScanRx()">📸 Capture &amp; Scan</button>
        <label class="rx-upload-lbl">
          📁 Upload Photo
          <input type="file" accept="image/*" hidden onchange="uploadAndScanRx(this)">
        </label>
      </div>
      <div id="rx-scan-result"></div>
    </div>
  `);

  try {
    rxStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = $('rx-video');
    if (v) v.srcObject = rxStream;
  } catch {
    const camBox = document.querySelector('.rx-cam-box');
    if (camBox) camBox.innerHTML = `<p style="padding:20px;text-align:center;color:var(--muted);font-size:13px">Camera permission unavailable. Use <b>Upload Photo</b> below to scan a prescription.</p>`;
  }
}

async function captureAndScanRx() {
  const v = $('rx-video');
  const c = $('rx-canvas');
  if (!v || !c || !v.videoWidth) return showToast('Camera not ready. Try uploading a photo.', 'warning');
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext('2d').drawImage(v, 0, 0);
  const dataUri = c.toDataURL('image/jpeg', 0.85);
  await runRxScan(dataUri);
}

async function uploadAndScanRx(input) {
  const f = input.files?.[0];
  if (!f) return;
  if (f.size > 4e6) return showToast('Image must be under 4 MB', 'warning');
  const dataUri = await dataUrl(f);
  await runRxScan(dataUri);
}

async function runRxScan(image) {
  const out = $('rx-scan-result');
  out.innerHTML = `<p class="rx-loading">🔍 Reading prescription with AI...</p>`;
  try {
    const res = await api('/api/ai/scan-prescription', { image });
    const meds = res.medicines || [];
    if (!meds.length) {
      out.innerHTML = `<p class="rx-empty">${esc(res.summary || 'No medicines detected. Please try a clearer photo.')}</p>`;
      return;
    }
    const matchedIds = meds.filter(m => m.catalog_match && m.catalog_match.stock > 0).map(m => m.catalog_match.id);
    out.innerHTML = `
      <div class="rx-results">
        ${res.summary ? `<p class="rx-summary">${esc(res.summary)}</p>` : ''}
        ${meds.map(m => `
          <div class="rx-item">
            <div>
              <strong>${esc(m.name)}</strong> ${m.dosage ? `<span class="rx-dose">${esc(m.dosage)}</span>` : ''}
              <p><b>Use case:</b> ${esc(m.use_case || 'Consult pharmacist')}</p>
              ${m.notes ? `<small>${esc(m.notes)}</small>` : ''}
            </div>
            ${m.catalog_match
              ? `<button class="rx-add-btn" ${m.catalog_match.stock <= 0 ? 'disabled' : ''} onclick="addToCart(${m.catalog_match.id})">${m.catalog_match.stock <= 0 ? 'Out of stock' : `+ Add (₹${m.catalog_match.price})`}</button>`
              : `<span class="rx-nomatch">Not in store</span>`}
          </div>
        `).join('')}
        ${matchedIds.length > 1 ? `<button class="primary-btn" onclick="[${matchedIds.join(',')}].forEach(id=>addToCart(id));$('qm').close()">Add All ${matchedIds.length} Matched to Cart</button>` : ''}
      </div>
    `;
  } catch (err) {
    out.innerHTML = `<p style="color:#c0392b;margin-top:10px;font-weight:600">${esc(err.message)}</p>`;
  }
}

loadCatalog();
refresh();
setInterval(() => { loadCatalog(); if (user) refresh(); }, 10000);
