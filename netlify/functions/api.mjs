import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const SEED_MEDS = [
  { id: 1, name: "Paracetamol 500mg", category: "Fever", brand: "GSK (Calpol)", pack_size: "15 Tablets", price: 24, mrp: 30, stock: 120, rx_required: 0, description: "Effective fever reducer and mild-to-moderate pain reliever.", uses: "Fever, mild pain", side_effects: "Uncommon at label doses; rare rash or allergy.", precautions: "Do not exceed 4g/day. Avoid combining with other paracetamol products.", kind: "strip", image: "", active: 1 },
  { id: 2, name: "Crocin Advance", category: "Fever", brand: "Haleon", pack_size: "15 Tablets", price: 32, mrp: 38, stock: 85, rx_required: 0, description: "Optizorb formulation for fast relief from fever and headache.", uses: "Fever, headache", side_effects: "Mild gastric discomfort in rare cases.", precautions: "Consult a doctor if fever persists beyond 3 days.", kind: "strip", image: "", active: 1 },
  { id: 3, name: "Dolo 650", category: "Fever", brand: "Micro Labs", pack_size: "15 Tablets", price: 30, mrp: 34, stock: 150, rx_required: 0, description: "Trusted 650mg paracetamol tablet for high fever and body ache.", uses: "Fever, body ache", side_effects: "Rare allergic reaction.", precautions: "Overdose may harm the liver. Avoid alcohol.", kind: "strip", image: "", active: 1 },
  { id: 4, name: "Calpol 500mg", category: "Fever", brand: "GSK", pack_size: "15 Tablets", price: 22, mrp: 27, stock: 90, rx_required: 0, description: "Gentle and reliable fever & pain relief tablet.", uses: "Fever, mild pain", side_effects: "Rare skin rash.", precautions: "Read label carefully before use.", kind: "strip", image: "", active: 1 },
  { id: 5, name: "Cetirizine 10mg", category: "Cold", brand: "Cipla", pack_size: "10 Tablets", price: 18, mrp: 22, stock: 110, rx_required: 0, description: "Antihistamine for allergy symptoms, sneezing, and runny nose.", uses: "Allergy, sneezing, runny nose", side_effects: "Mild drowsiness, dry mouth.", precautions: "Take care when driving or operating machinery.", kind: "strip", image: "", active: 1 },
  { id: 6, name: "Azithromycin 500mg", category: "Cold", brand: "Cipla (Azee)", pack_size: "5 Tablets", price: 112, mrp: 132, stock: 42, rx_required: 1, description: "Broad-spectrum macrolide antibiotic for bacterial respiratory infections.", uses: "Bacterial infections (not for common cold)", side_effects: "Nausea, abdominal cramps, diarrhoea.", precautions: "Prescription required. Complete the full prescribed course.", kind: "strip", image: "", active: 1 },
  { id: 7, name: "Levocetirizine 5mg", category: "Cold", brand: "Sun Pharma", pack_size: "10 Tablets", price: 34, mrp: 42, stock: 75, rx_required: 0, description: "Non-drowsy relief from allergic rhinitis and hay fever.", uses: "Allergy, hay fever", side_effects: "Mild fatigue or dry mouth.", precautions: "Consult doctor if you have kidney impairment.", kind: "strip", image: "", active: 1 },
  { id: 8, name: "Benadryl Cough Syrup", category: "Cold", brand: "Johnson & Johnson", pack_size: "150 ml Bottle", price: 118, mrp: 135, stock: 38, rx_required: 0, description: "Soothing formula for wet & dry cough and throat irritation.", uses: "Cough relief; check label for type", side_effects: "Drowsiness, dizziness.", precautions: "Ask a doctor before giving to young children.", kind: "bottle", image: "", active: 1 },
  { id: 9, name: "Brufen 400mg", category: "Pain", brand: "Abbott", pack_size: "15 Tablets", price: 28, mrp: 35, stock: 64, rx_required: 0, description: "Ibuprofen NSAID tablet for muscle pain, dental pain, and swelling.", uses: "Pain, inflammation", side_effects: "Stomach upset, acidity.", precautions: "Take after food. Avoid with stomach ulcers or kidney disease.", kind: "strip", image: "", active: 1 },
  { id: 10, name: "Volini Pain Relief Spray", category: "Pain", brand: "Sun Pharma", pack_size: "60g Spray Can", price: 195, mrp: 225, stock: 30, rx_required: 0, description: "Instant pain relief spray for sprains, backache, and joint pain.", uses: "Sprains, muscle pain (topical)", side_effects: "Mild skin redness or tingling.", precautions: "External use only. Keep away from eyes and open wounds.", kind: "tube", image: "", active: 1 },
  { id: 11, name: "Moov Pain Relief Cream", category: "Pain", brand: "Reckitt", pack_size: "50g Tube", price: 165, mrp: 190, stock: 45, rx_required: 0, description: "Ayurvedic fast-acting formula for back and muscle pain.", uses: "Back and muscle pain (topical)", side_effects: "Temporary warmth or mild irritation.", precautions: "External use only. Do not apply on broken skin.", kind: "tube", image: "", active: 1 },
  { id: 12, name: "Combiflam", category: "Pain", brand: "Sanofi", pack_size: "20 Tablets", price: 44, mrp: 52, stock: 95, rx_required: 0, description: "Dual-action Ibuprofen + Paracetamol for pain with fever.", uses: "Pain with fever", side_effects: "Acidity, nausea.", precautions: "Take with food. Do not combine with other paracetamol medicines.", kind: "strip", image: "", active: 1 },
  { id: 13, name: "Metformin 500mg", category: "Diabetes", brand: "USV (Glycomet)", pack_size: "20 Tablets", price: 42, mrp: 50, stock: 60, rx_required: 1, description: "First-line oral medication for Type 2 diabetes blood sugar control.", uses: "Type 2 diabetes", side_effects: "Nausea, mild stomach upset.", precautions: "Prescription required. Regular kidney monitoring recommended.", kind: "strip", image: "", active: 1 },
  { id: 14, name: "Insulin Pen (Glargine)", category: "Diabetes", brand: "Sanofi (Lantus)", pack_size: "1 Prefilled Pen", price: 620, mrp: 695, stock: 14, rx_required: 1, description: "Long-acting basal insulin pen for 24-hour blood sugar control.", uses: "Diabetes (blood sugar control)", side_effects: "Low blood sugar (hypoglycaemia).", precautions: "Prescription required. Store refrigerated (2–8°C) before opening.", kind: "tube", image: "", active: 1 },
  { id: 15, name: "Accu-Chek Glucometer Strips", category: "Diabetes", brand: "Roche", pack_size: "50 Test Strips", price: 890, mrp: 1049, stock: 22, rx_required: 0, description: "Accurate blood glucose test strips for home diabetes monitoring.", uses: "Testing blood sugar", side_effects: "None.", precautions: "Match strip code to your meter and check expiry date.", kind: "box", image: "", active: 1 },
  { id: 16, name: "Limcee Vitamin C 500mg", category: "Vitamin", brand: "Abbott", pack_size: "15 Chewable Tabs", price: 25, mrp: 28, stock: 140, rx_required: 0, description: "Chewable orange-flavoured Vitamin C for daily immunity support.", uses: "Vitamin C & immunity supplement", side_effects: "Mild stomach upset in high doses.", precautions: "Do not exceed recommended daily intake.", kind: "strip", image: "", active: 1 },
  { id: 17, name: "Uprise-D3 60K", category: "Vitamin", brand: "Alkem", pack_size: "8 Capsules", price: 210, mrp: 256, stock: 40, rx_required: 0, description: "High-strength Cholecalciferol for Vitamin D3 deficiency & bone health.", uses: "Vitamin D deficiency", side_effects: "Rare nausea if over-supplemented.", precautions: "Usually taken once weekly or as directed by physician.", kind: "strip", image: "", active: 1 },
  { id: 18, name: "Supradyn Daily Multivitamin", category: "Vitamin", brand: "Bayer", pack_size: "15 Tablets", price: 58, mrp: 66, stock: 78, rx_required: 0, description: "Essential vitamins, minerals & trace elements for daily energy.", uses: "Nutritional supplement", side_effects: "Mild gastric upset.", precautions: "Take after breakfast for best absorption.", kind: "strip", image: "", active: 1 },
  { id: 19, name: "Shelcal 500 Calcium + D3", category: "Vitamin", brand: "Torrent Pharma", pack_size: "15 Tablets", price: 132, mrp: 152, stock: 55, rx_required: 0, description: "Elemental calcium with Vitamin D3 for strong bones and teeth.", uses: "Calcium & bone health supplement", side_effects: "Mild constipation.", precautions: "Take after a meal.", kind: "strip", image: "", active: 1 },
  { id: 20, name: "Hansaplast Bandage Pack", category: "First Aid", brand: "Beiersdorf", pack_size: "20 Assorted Strips", price: 55, mrp: 65, stock: 90, rx_required: 0, description: "Breathable, water-resistant adhesive bandages for minor cuts.", uses: "Covering minor wounds", side_effects: "Rare adhesive sensitivity.", precautions: "Clean wound before applying. Change daily.", kind: "box", image: "", active: 1 },
  { id: 21, name: "Dettol Antiseptic Liquid", category: "First Aid", brand: "Reckitt", pack_size: "250 ml Bottle", price: 135, mrp: 149, stock: 52, rx_required: 0, description: "Trusted antiseptic liquid for disinfecting cuts, grazes, and surfaces.", uses: "Cleaning minor cuts & wounds", side_effects: "Mild stinging on broken skin.", precautions: "Dilute before applying to skin. External use only.", kind: "bottle", image: "", active: 1 },
  { id: 22, name: "Absorbent Cotton Roll", category: "First Aid", brand: "Ramdev Surgicals", pack_size: "100g Roll", price: 48, mrp: 60, stock: 70, rx_required: 0, description: "100% pure, soft surgical-grade absorbent cotton wool.", uses: "Dressing wounds & cleansing", side_effects: "None.", precautions: "Keep in a clean, dry place.", kind: "box", image: "", active: 1 },
  { id: 23, name: "3M Micropore Medical Tape", category: "First Aid", brand: "3M Healthcare", pack_size: "1 Roll (2.5cm)", price: 68, mrp: 80, stock: 65, rx_required: 0, description: "Gentle, hypoallergenic paper tape for securing wound dressings.", uses: "Holding dressings securely", side_effects: "Rare skin irritation.", precautions: "Apply on clean, dry skin.", kind: "box", image: "", active: 1 },
  { id: 24, name: "Electral ORS Powder", category: "Fever", brand: "FDC", pack_size: "21.8g Sachet", price: 21, mrp: 24, stock: 160, rx_required: 0, description: "WHO-recommended oral rehydration salts for dehydration & weakness.", uses: "Rehydration & electrolyte balance", side_effects: "None at recommended dilution.", precautions: "Dissolve entire sachet in 1 litre of clean drinking water.", kind: "box", image: "", active: 1 },
  { id: 25, name: "Pan-D Capsule", category: "Pain", brand: "Alkem", pack_size: "15 Capsules", price: 185, mrp: 219, stock: 48, rx_required: 0, description: "Pantoprazole + Domperidone for acidity, acid reflux, and heartburn.", uses: "Acidity, GERD, gastritis", side_effects: "Dry mouth, mild headache.", precautions: "Take 30 minutes before breakfast.", kind: "strip", image: "", active: 1 }
];

const hashPw = (pw) => crypto.createHash("sha256").update("qm:" + pw).digest("hex");
const secret = () => Netlify.env.get("SESSION_SECRET") || "quickmeds-netlify-session-key";
const signToken = (payload) => {
  const b = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(b).digest("base64url");
  return `${b}.${sig}`;
};
const verifyToken = (tok) => {
  if (!tok || !tok.includes(".")) return null;
  const [b, sig] = tok.split(".");
  const exp = crypto.createHmac("sha256", secret()).update(b).digest("base64url");
  if (sig !== exp) return null;
  try { return JSON.parse(Buffer.from(b, "base64url").toString()); } catch { return null; }
};

function store() { return getStore("quickmeds-store"); }
async function getData(key, fallback) {
  const val = await store().get(key, { type: "json", consistency: "strong" });
  if (val !== null) return val;
  const seeded = typeof fallback === "function" ? fallback() : fallback;
  await store().setJSON(key, seeded);
  return seeded;
}
async function setData(key, val) { await store().setJSON(key, val); }

const defaultUsers = () => [
  { id: 1, name: "Store Admin", email: "admin@quickmeds.in", pw: hashPw("Admin@1234"), role: "admin", phone: "9876543210", address: "QuickMeds HQ, Sector 18", approved: 1 },
  { id: 2, name: "QuickMeds Central Pharmacy", email: "store@quickmeds.in", pw: hashPw("Store@1234"), role: "store", phone: "9811223344", address: "Shop 12, MedMarket, Sector 18", lat: 28.6139, lng: 77.2090, approved: 1 }
];
const defaultSettings = () => ({
  store_name: "QuickMeds Central Pharmacy",
  delivery_fee: "29",
  free_delivery_above: "299",
  cashfree_mode: Netlify.env.get("CASHFREE_ENV") || (Netlify.env.get("CASHFREE_APP_ID") ? "sandbox" : "demo"),
  cashfree_app_id: "",
  cashfree_secret_key: ""
});

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers });
const err = (message, status = 400) => json({ error: message }, status);
const pubUser = (u) => u ? { id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, address: u.address, approved: u.approved } : null;

async function getSessionUser(context) {
  const tok = context.cookies.get("qm_session");
  const claims = verifyToken(tok);
  if (!claims?.uid) return null;
  const users = await getData("users", defaultUsers);
  return users.find(u => u.id === claims.uid) || null;
}

async function callAI(messages) {
  const gemKey = Netlify.env.get("GEMINI_API_KEY");
  const gemBase = Netlify.env.get("GOOGLE_GEMINI_BASE_URL") || "https://generativelanguage.googleapis.com";
  const oaiKey = Netlify.env.get("OPENAI_API_KEY");
  const oaiBase = Netlify.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1";

  if (gemKey) {
    const r = await fetch(`${gemBase.replace(/\/$/, "")}/v1beta/openai/chat/completions`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${gemKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: Netlify.env.get("GEMINI_MODEL") || "gemini-2.5-flash", messages })
    });
    if (r.ok) {
      const d = await r.json();
      return d.choices?.[0]?.message?.content || "";
    }
  }
  if (oaiKey) {
    const r = await fetch(`${oaiBase.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${oaiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini", messages })
    });
    if (r.ok) {
      const d = await r.json();
      return d.choices?.[0]?.message?.content || "";
    }
  }
  return null;
}

export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  const body = ["POST", "PUT", "PATCH", "DELETE"].includes(method) ? await req.json().catch(() => ({})) : {};

  // AUTH
  if (path === "/api/me" && method === "GET") return json(pubUser(await getSessionUser(context)));
  if (path === "/api/logout" && method === "POST") {
    context.cookies.delete("qm_session");
    return json({ ok: 1 });
  }
  if (path === "/api/login" && method === "POST") {
    const users = await getData("users", defaultUsers);
    const u = users.find(x => x.email === String(body.email || "").trim().toLowerCase() && x.pw === hashPw(body.password || ""));
    if (!u) return err("Wrong email or password.", 401);
    context.cookies.set({ name: "qm_session", value: signToken({ uid: u.id }), httpOnly: true, path: "/", sameSite: "Lax" });
    return json(pubUser(u));
  }
  if (path === "/api/signup" && method === "POST") {
    const role = body.role || "customer";
    if (!["customer", "rider", "store"].includes(role) || String(body.password || "").length < 6 || !body.email || !body.name) {
      return err("Fill all fields; password needs 6+ characters.");
    }
    const users = await getData("users", defaultUsers);
    const email = String(body.email).trim().toLowerCase();
    if (users.some(u => u.email === email)) return err("Email already registered. Log in instead.");
    const nu = {
      id: (users.reduce((m, u) => Math.max(m, u.id), 0) || 0) + 1,
      name: String(body.name).trim(), email, pw: hashPw(body.password), role,
      phone: body.phone || "", address: body.address || "", approved: role === "customer" ? 1 : 0
    };
    users.push(nu);
    await setData("users", users);
    context.cookies.set({ name: "qm_session", value: signToken({ uid: nu.id }), httpOnly: true, path: "/", sameSite: "Lax" });
    return json(pubUser(nu));
  }

  // PUBLIC STOREFRONT
  if (path === "/api/medicines" && method === "GET") {
    const meds = await getData("medicines", SEED_MEDS);
    return json(meds.filter(m => m.active));
  }
  if (path === "/api/store-config" && method === "GET") {
    const s = await getData("settings", defaultSettings);
    const cfId = (Netlify.env.get("CASHFREE_APP_ID") || Netlify.env.get("CASHFREE_API_ID") || "").trim();
    const cfSec = (Netlify.env.get("CASHFREE_SECRET_KEY") || "").trim();
    const hasEnvCf = Boolean(cfId && cfSec);
    return json({
      store_name: s.store_name || "QuickMeds Central Pharmacy",
      delivery_fee: Number(s.delivery_fee || 29),
      free_delivery_above: Number(s.free_delivery_above || 299),
      cashfree_mode: hasEnvCf ? (Netlify.env.get("CASHFREE_ENV") || s.cashfree_mode || "sandbox") : (s.cashfree_mode || "demo"),
      cashfree_configured: hasEnvCf || Boolean(s.cashfree_app_id && s.cashfree_secret_key)
    });
  }
  if (path === "/api/stores" && method === "GET") {
    const users = await getData("users", defaultUsers);
    return json(users.filter(u => u.role === "store" && u.approved).map(u => ({ name: u.name, address: u.address, phone: u.phone, lat: u.lat, lng: u.lng })));
  }

  // ORDERS
  if (path === "/api/orders" && method === "POST") {
    const u = await getSessionUser(context);
    const meds = await getData("medicines", SEED_MEDS);
    const s = await getData("settings", defaultSettings);
    if (!Array.isArray(body.items) || !body.items.length) return err("Your cart is empty.");

    let subtotal = 0, needsRx = false;
    const parsed = [];
    for (const entry of body.items) {
      const mid = Number(entry.id), qty = Number(entry.quantity);
      const m = meds.find(x => x.id === mid && x.active);
      if (!m) return err(`Medicine #${mid} is unavailable.`);
      if (qty < 1 || qty > 20 || m.stock < qty) return err(`Only ${m.stock} unit(s) of ${m.name} in stock.`);
      if (m.rx_required) needsRx = true;
      subtotal += m.price * qty;
      parsed.push({ id: m.id, name: m.name, price: m.price, quantity: qty, pack_size: m.pack_size, line_total: m.price * qty });
    }
    const customer_name = String(body.name || u?.name || "").trim();
    const phone = String(body.phone || u?.phone || "").trim();
    const address = String(body.address || u?.address || "").trim();
    const payment_method = body.payment_method || "COD";
    if (!customer_name || !phone || !address) return err("Please enter name, phone, and delivery address.");
    if (needsRx && !String(body.rx || "").startsWith("data:image/")) return err("Prescription photo required.");

    for (const item of parsed) {
      const m = meds.find(x => x.id === item.id);
      m.stock = Math.max(0, m.stock - item.quantity);
    }
    await setData("medicines", meds);

    const delFee = Number(s.delivery_fee || 29);
    const freeAbove = Number(s.free_delivery_above || 299);
    const delivery_fee = (freeAbove > 0 && subtotal >= freeAbove) ? 0 : delFee;
    const total = Math.round(subtotal + delivery_fee);
    const order_code = `QM${String(Date.now()).slice(-6)}${Math.floor(100 + Math.random() * 900)}`;

    const orders = await getData("orders", []);
    const newOrder = {
      id: (orders.reduce((m, o) => Math.max(m, o.id), 0) || 0) + 1,
      order_code, user_id: u?.id || null, customer_name, email: body.email || u?.email || "",
      phone, address, city: body.city || "", pincode: body.pincode || "",
      items_json: JSON.stringify(parsed),
      items_summary: parsed.map(i => `${i.name} x${i.quantity}`).join(", "),
      subtotal, delivery_fee, total, payment_method,
      payment_status: payment_method === "COD" ? "Pending (COD)" : "Awaiting Payment",
      payment_ref: "", status: payment_method === "COD" ? "Placed" : "Payment Pending",
      rx: body.rx || "", store: s.store_name || "QuickMeds Central Pharmacy",
      created_at: Math.floor(Date.now() / 1000)
    };
    orders.unshift(newOrder);
    await setData("orders", orders);
    return json(newOrder);
  }

  if (path === "/api/orders" && method === "GET") {
    const orders = await getData("orders", []);
    const code = url.searchParams.get("order_code");
    const phone = url.searchParams.get("phone");
    if (code && phone) {
      return json(orders.filter(o => o.order_code === code.trim() && String(o.phone).endsWith(phone.trim().slice(-10))));
    }
    const u = await getSessionUser(context);
    if (!u) return json([]);
    if (u.role === "customer") return json(orders.filter(o => o.user_id === u.id || (u.email && o.email === u.email)));
    return json(orders);
  }

  const cancelMatch = path.match(/^\/api\/cancel\/([^/]+)$/);
  if (cancelMatch && method === "POST") {
    const orders = await getData("orders", []);
    const ref = decodeURIComponent(cancelMatch[1]);
    const o = orders.find(x => String(x.id) === ref || x.order_code === ref || (body.order_code && x.order_code === body.order_code));
    if (!o) return err("Order not found.", 404);
    const u = await getSessionUser(context);
    if (!((u && o.user_id === u.id) || (body.order_code && body.order_code === o.order_code))) {
      return err("Not authorized to cancel this order.", 403);
    }
    if (!["Placed", "Payment Pending", "Confirmed"].includes(o.status)) {
      return err("Only newly placed orders can be cancelled.");
    }
    const meds = await getData("medicines", SEED_MEDS);
    for (const item of JSON.parse(o.items_json || "[]")) {
      const m = meds.find(x => x.id === item.id);
      if (m) m.stock += item.quantity;
    }
    await setData("medicines", meds);
    o.status = "Cancelled";
    await setData("orders", orders);
    return json({ ok: 1 });
  }

  // CASHFREE PAYMENT GATEWAY (USES BACKEND ENV VARS FIRST)
  if (path === "/api/payment/cashfree/create" && method === "POST") {
    const orders = await getData("orders", []);
    const o = orders.find(x => x.order_code === body.order_code);
    if (!o) return err("Order not found.", 404);
    const s = await getData("settings", defaultSettings);
    const appId = (Netlify.env.get("CASHFREE_APP_ID") || Netlify.env.get("CASHFREE_API_ID") || s.cashfree_app_id || "").trim();
    const secretKey = (Netlify.env.get("CASHFREE_SECRET_KEY") || s.cashfree_secret_key || "").trim();
    const mode = Netlify.env.get("CASHFREE_ENV") || (appId && secretKey ? (s.cashfree_mode === "production" ? "production" : "sandbox") : "demo");

    if (["sandbox", "production"].includes(mode) && appId && secretKey) {
      const base = mode === "sandbox" ? "https://sandbox.cashfree.com/pg/orders" : "https://api.cashfree.com/pg/orders";
      const r = await fetch(base, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-version": "2023-08-01",
          "x-client-id": appId,
          "x-client-secret": secretKey
        },
        body: JSON.stringify({
          order_id: o.order_code,
          order_amount: Number(o.total),
          order_currency: "INR",
          customer_details: {
            customer_id: `cust_${o.user_id || o.id}`,
            customer_name: o.customer_name || "Customer",
            customer_email: o.email || "customer@quickmeds.in",
            customer_phone: String(o.phone || "9999999999").slice(-10)
          },
          order_meta: { return_url: `${url.origin.startsWith("https://") ? url.origin : "https://quickmeds-store.netlify.app"}/?cf_order_id=${o.order_code}` }
        })
      });
      const cfData = await r.json();
      if (!r.ok) return err(cfData.message || "Cashfree order creation failed.", 502);
      return json({ mode, order_code: o.order_code, payment_session_id: cfData.payment_session_id, cf_order_id: cfData.cf_order_id, amount: o.total });
    }
    return json({ mode: "demo", order_code: o.order_code, payment_session_id: "session_" + crypto.randomBytes(10).toString("hex"), amount: o.total });
  }

  if (path === "/api/payment/cashfree/verify" && method === "POST") {
    const orders = await getData("orders", []);
    const o = orders.find(x => x.order_code === body.order_code);
    if (!o) return err("Order not found.", 404);
    const s = await getData("settings", defaultSettings);
    const appId = (Netlify.env.get("CASHFREE_APP_ID") || Netlify.env.get("CASHFREE_API_ID") || s.cashfree_app_id || "").trim();
    const secretKey = (Netlify.env.get("CASHFREE_SECRET_KEY") || s.cashfree_secret_key || "").trim();
    const mode = Netlify.env.get("CASHFREE_ENV") || (appId && secretKey ? (s.cashfree_mode === "production" ? "production" : "sandbox") : "demo");

    if (["sandbox", "production"].includes(mode) && appId && secretKey) {
      const base = `https://${mode === "sandbox" ? "sandbox" : "api"}.cashfree.com/pg/orders/${o.order_code}`;
      const r = await fetch(base, {
        headers: { "x-api-version": "2023-08-01", "x-client-id": appId, "x-client-secret": secretKey }
      });
      const cf = await r.json();
      if (cf.order_status === "PAID") {
        o.payment_status = "Paid (Cashfree)";
        o.payment_ref = `CF-${cf.cf_order_id || o.order_code}`;
        o.status = "Placed";
        await setData("orders", orders);
        return json({ paid: true, id: o.id, payment_ref: o.payment_ref, order_code: o.order_code, total: o.total });
      }
      return err(`Payment status: ${cf.order_status || "PENDING"}`, 402);
    }

    if (body.status === "FAILED") {
      const meds = await getData("medicines", SEED_MEDS);
      for (const item of JSON.parse(o.items_json || "[]")) {
        const m = meds.find(x => x.id === item.id);
        if (m) m.stock += item.quantity;
      }
      await setData("medicines", meds);
      o.payment_status = "Failed"; o.status = "Cancelled";
      await setData("orders", orders);
      return err("Cashfree payment was cancelled or failed.", 402);
    }
    const ch = body.channel || "UPI";
    o.payment_status = `Paid (${ch})`;
    o.payment_ref = `CF_${ch.toUpperCase()}_${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    o.status = "Placed";
    await setData("orders", orders);
    return json({ paid: true, id: o.id, payment_ref: o.payment_ref, order_code: o.order_code, total: o.total });
  }

  // AI ENDPOINTS (BACKEND ONLY KEYS / NETLIFY AI GATEWAY)
  if (path === "/api/ai/suggest" && method === "POST") {
    const meds = (await getData("medicines", SEED_MEDS)).filter(m => m.active && m.stock > 0);
    const added = meds.find(m => m.id === Number(body.medicine_id));
    const cartIds = new Set((body.cart_ids || []).map(Number));
    const candidates = meds.filter(m => !cartIds.has(m.id) && (!added || m.id !== added.id));
    if (!added || !candidates.length) return json({ suggestions: [] });

    const aiText = await callAI([{
      role: "user",
      content: `Customer added '${added.name}' (${added.category}, ${added.uses}) to pharmacy cart. Pick up to 3 complementary items from:\n${candidates.slice(0, 20).map(m => `${m.id}: ${m.name} (${m.uses})`).join("\n")}\nReturn ONLY a JSON array: [{"id": 24, "reason": "short reason"}].`
    }]);
    if (aiText) {
      const s = aiText.indexOf("["), e = aiText.lastIndexOf("]") + 1;
      if (s !== -1 && e > s) {
        try {
          const picks = JSON.parse(aiText.slice(s, e));
          const out = picks.slice(0, 3).map(p => {
            const m = candidates.find(x => x.id === Number(p.id));
            return m ? { ...m, reason: String(p.reason || "Recommended pairing") } : null;
          }).filter(Boolean);
          if (out.length) return json({ suggestions: out, source: "ai" });
        } catch {}
      }
    }
    const map = {
      Fever: ["Electral ORS Powder", "Limcee Vitamin C 500mg", "Supradyn Daily Multivitamin"],
      Cold: ["Electral ORS Powder", "Limcee Vitamin C 500mg", "Pan-D Capsule"],
      Pain: ["Pan-D Capsule", "Volini Pain Relief Spray", "Moov Pain Relief Cream"],
      Diabetes: ["Accu-Chek Glucometer Strips", "Supradyn Daily Multivitamin", "Shelcal 500 Calcium + D3"],
      Vitamin: ["Supradyn Daily Multivitamin", "Limcee Vitamin C 500mg", "Uprise-D3 60K"],
      "First Aid": ["Dettol Antiseptic Liquid", "Hansaplast Bandage Pack", "Absorbent Cotton Roll"]
    };
    const out = (map[added.category] || []).map(nm => candidates.find(m => m.name === nm)).filter(Boolean).map(m => ({ ...m, reason: `Paired with ${added.category.toLowerCase()} care` }));
    return json({ suggestions: out.slice(0, 3), source: "smart" });
  }

  if (path === "/api/ai/scan-prescription" && method === "POST") {
    const img = String(body.image || "");
    if (!img.startsWith("data:image/")) return err("Please capture or upload a valid prescription image.");
    const meds = (await getData("medicines", SEED_MEDS)).filter(m => m.active);
    const aiText = await callAI([{
      role: "user",
      content: [
        { type: "text", text: `Read this doctor's prescription image. Identify every medicine written on it. Return ONLY valid JSON: {"medicines": [{"name": "Medicine Name", "dosage": "e.g. 500mg 1-0-1", "use_case": "What it is used for", "notes": "Short safety note"}], "summary": "1-sentence overview"}. If unreadable, return {"medicines": [], "summary": "Could not detect a readable prescription."}.` },
        { type: "image_url", image_url: { url: img } }
      ]
    }]);
    if (!aiText) return err("AI Gateway is initializing or unavailable. Ensure this site has a production deploy on Netlify.", 503);
    const s = aiText.indexOf("{"), e = aiText.lastIndexOf("}") + 1;
    let parsed = { medicines: [], summary: aiText.slice(0, 200) };
    if (s !== -1 && e > s) { try { parsed = JSON.parse(aiText.slice(s, e)); } catch {} }
    const detected = (parsed.medicines || []).map(item => {
      const tokens = String(item.name || "").toLowerCase().split(/\s+/).filter(t => t.length > 3);
      const match = meds.find(m => tokens.some(t => m.name.toLowerCase().includes(t))) || null;
      return { name: item.name || "", dosage: item.dosage || "", use_case: item.use_case || "", notes: item.notes || "", catalog_match: match };
    });
    return json({ summary: parsed.summary || "", medicines: detected });
  }

  if (path === "/api/chat" && method === "POST") {
    const q = String(body.q || "").trim().slice(0, 500);
    if (!q) return err("Ask a question first.");
    const aiText = await callAI([
      { role: "system", content: "Give short general medicine information. Never diagnose or give personal doses. Refer to a doctor or pharmacist; for emergencies say call 112." },
      { role: "user", content: q }
    ]);
    if (aiText) return json({ a: aiText });
    return json({ a: "Check the 'Uses & safety' link on any medicine card or consult a licensed pharmacist/doctor." });
  }

  // ADMIN PORTAL APIs
  if (path === "/api/admin/login" && method === "POST") {
    const users = await getData("users", defaultUsers);
    const u = users.find(x => x.email === String(body.email || "").trim().toLowerCase() && x.role === "admin" && x.pw === hashPw(body.password || ""));
    if (!u) return err("Invalid admin email or password.", 401);
    context.cookies.set({ name: "qm_session", value: signToken({ uid: u.id }), httpOnly: true, path: "/", sameSite: "Lax" });
    return json(pubUser(u));
  }

  const u = await getSessionUser(context);
  const isAdmin = u && u.role === "admin" && u.approved;
  if (path === "/api/admin/me") return isAdmin ? json(pubUser(u)) : err("Admin authentication required.", 401);
  if (path.startsWith("/api/admin") && !isAdmin) return err("Admins only.", 403);

  if (path === "/api/admin/dashboard" && method === "GET") {
    const meds = await getData("medicines", SEED_MEDS);
    const orders = await getData("orders", []);
    const lowStock = meds.filter(m => m.active && m.stock <= 15);
    return json({
      kpis: {
        total_revenue: orders.filter(o => o.status !== "Cancelled").reduce((s, o) => s + Number(o.total || 0), 0),
        paid_revenue: orders.filter(o => String(o.payment_status || "").includes("Paid")).reduce((s, o) => s + Number(o.total || 0), 0),
        total_orders: orders.length,
        pending_orders: orders.filter(o => ["Placed", "Confirmed", "Packed", "Out for delivery"].includes(o.status)).length,
        total_medicines: meds.length,
        active_medicines: meds.filter(m => m.active).length,
        low_stock_count: lowStock.filter(m => m.stock > 0).length,
        out_of_stock_count: lowStock.filter(m => m.stock <= 0).length
      },
      low_stock: lowStock.slice(0, 10),
      recent_orders: orders.slice(0, 8)
    });
  }

  if (path === "/api/admin/medicines" && method === "GET") return json((await getData("medicines", SEED_MEDS)).slice().reverse());
  if (path === "/api/admin/medicines" && method === "POST") {
    const meds = await getData("medicines", SEED_MEDS);
    const nm = {
      id: (meds.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1,
      name: String(body.name || "").trim(), category: body.category || "Fever",
      brand: body.brand || "QuickMeds Pharma", pack_size: body.pack_size || "1 Strip",
      price: Number(body.price || 0), mrp: Number(body.mrp || body.price || 0), stock: Number(body.stock || 0),
      rx_required: body.rx_required ? 1 : 0, description: body.description || "", uses: body.uses || "",
      side_effects: body.side_effects || "", precautions: body.precautions || "Read the label carefully.",
      kind: body.kind || "strip", image: body.image || "", active: body.active === false ? 0 : 1
    };
    meds.push(nm);
    await setData("medicines", meds);
    return json(nm, 201);
  }

  const medQuickMatch = path.match(/^\/api\/admin\/medicines\/(\d+)\/quick$/);
  if (medQuickMatch && method === "PATCH") {
    const meds = await getData("medicines", SEED_MEDS);
    const m = meds.find(x => x.id === Number(medQuickMatch[1]));
    if (!m) return err("Medicine not found.", 404);
    if ("price" in body) m.price = Number(body.price);
    if ("mrp" in body) m.mrp = Number(body.mrp);
    if ("stock" in body) m.stock = Number(body.stock);
    if ("active" in body) m.active = body.active ? 1 : 0;
    await setData("medicines", meds);
    return json(m);
  }

  const medIdMatch = path.match(/^\/api\/admin\/medicines\/(\d+)$/);
  if (medIdMatch && method === "PUT") {
    const meds = await getData("medicines", SEED_MEDS);
    const m = meds.find(x => x.id === Number(medIdMatch[1]));
    if (!m) return err("Medicine not found.", 404);
    Object.assign(m, {
      name: body.name ?? m.name, category: body.category ?? m.category, brand: body.brand ?? m.brand,
      pack_size: body.pack_size ?? m.pack_size, price: Number(body.price ?? m.price),
      mrp: Number(body.mrp ?? m.mrp), stock: Number(body.stock ?? m.stock),
      rx_required: body.rx_required ? 1 : 0, description: body.description ?? m.description,
      uses: body.uses ?? m.uses, precautions: body.precautions ?? m.precautions,
      kind: body.kind ?? m.kind, active: body.active ? 1 : 0
    });
    await setData("medicines", meds);
    return json(m);
  }
  if (medIdMatch && method === "DELETE") {
    const meds = (await getData("medicines", SEED_MEDS)).filter(x => x.id !== Number(medIdMatch[1]));
    await setData("medicines", meds);
    return json({ ok: 1 });
  }

  if (path === "/api/admin/orders" && method === "GET") return json(await getData("orders", []));
  const ordMatch = path.match(/^\/api\/admin\/orders\/(\d+)$/);
  if (ordMatch && method === "PATCH") {
    const orders = await getData("orders", []);
    const o = orders.find(x => x.id === Number(ordMatch[1]));
    if (!o) return err("Order not found.", 404);
    if (body.status) o.status = body.status;
    if (body.payment_status) o.payment_status = body.payment_status;
    await setData("orders", orders);
    return json(o);
  }

  if (path === "/api/admin/settings" && method === "GET") return json(await getData("settings", defaultSettings));
  if (path === "/api/admin/settings" && method === "POST") {
    const s = await getData("settings", defaultSettings);
    for (const k of ["store_name", "delivery_fee", "free_delivery_above", "cashfree_mode", "cashfree_app_id", "cashfree_secret_key"]) {
      if (k in body) s[k] = String(body[k]).trim();
    }
    await setData("settings", s);
    return json(s);
  }

  return err("Not found", 404);
};

export const config = { path: "/api/*" };
