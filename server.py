import os, json, sqlite3, secrets, urllib.request, urllib.error, time, click
from flask import Flask, request, session, jsonify, send_from_directory
from werkzeug.security import generate_password_hash, check_password_hash as C
H = lambda pw: generate_password_hash(pw, method="pbkdf2:sha256")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "app.db")
ENV_PATH = os.path.join(BASE_DIR, ".env")
if os.path.exists(ENV_PATH):
    with open(ENV_PATH) as _ef:
        for _line in _ef:
            _line = _line.strip()
            if _line and not _line.startswith("#") and "=" in _line:
                _k, _v = _line.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip())

app = Flask(__name__, static_folder=None)
app.secret_key = os.getenv("SECRET_KEY") or "quickmeds-dev-secret-key-change-in-prod"
app.config.update(SESSION_COOKIE_SAMESITE="Lax")
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024

def db(q, a=()):
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    with con:
        cur = con.execute(q, a)
        rows = [dict(r) for r in cur.fetchall()]
    con.close()
    return rows

def db_insert(q, a=()):
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    with con:
        cur = con.execute(q, a)
        last_id = cur.lastrowid
    con.close()
    return last_id

def init_db():
    db("""CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT, email TEXT UNIQUE, pw TEXT, role TEXT,
        phone TEXT, address TEXT, lat REAL, lng REAL, approved INTEGER DEFAULT 1
    )""")
    db("""CREATE TABLE IF NOT EXISTS medicines(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        brand TEXT DEFAULT 'QuickMeds Pharma',
        pack_size TEXT DEFAULT '1 Strip (10 Tabs)',
        price REAL NOT NULL DEFAULT 0,
        mrp REAL NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 50,
        rx_required INTEGER NOT NULL DEFAULT 0,
        description TEXT DEFAULT '',
        uses TEXT DEFAULT '',
        side_effects TEXT DEFAULT '',
        precautions TEXT DEFAULT '',
        kind TEXT DEFAULT 'strip',
        image TEXT DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1
    )""")
    db("""CREATE TABLE IF NOT EXISTS orders(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_code TEXT UNIQUE,
        user_id INTEGER,
        customer_name TEXT,
        email TEXT,
        phone TEXT,
        address TEXT,
        city TEXT DEFAULT '',
        pincode TEXT DEFAULT '',
        items_json TEXT,
        items_summary TEXT,
        subtotal REAL,
        delivery_fee REAL DEFAULT 0,
        discount REAL DEFAULT 0,
        total REAL,
        payment_method TEXT DEFAULT 'COD',
        payment_status TEXT DEFAULT 'Pending',
        payment_ref TEXT DEFAULT '',
        status TEXT DEFAULT 'Placed',
        rx TEXT DEFAULT '',
        store TEXT DEFAULT 'QuickMeds Central Pharmacy',
        rider INTEGER,
        created_at INTEGER
    )""")
    db("""CREATE TABLE IF NOT EXISTS settings(
        key TEXT PRIMARY KEY,
        value TEXT
    )""")
    db("CREATE TABLE IF NOT EXISTS stock(med INTEGER,store INTEGER,price INTEGER,PRIMARY KEY(med,store))")

    # Seed default settings
    defaults = {
        "store_name": "QuickMeds Central Pharmacy",
        "delivery_fee": "29",
        "free_delivery_above": "299",
        "cashfree_mode": "demo",  # demo | sandbox | production
        "cashfree_app_id": os.getenv("CASHFREE_APP_ID", ""),
        "cashfree_secret_key": os.getenv("CASHFREE_SECRET_KEY", ""),
    }
    for k, v in defaults.items():
        db("INSERT OR IGNORE INTO settings(key, value) VALUES(?, ?)", (k, v))

    # Seed default admin if none exists
    if not db("SELECT id FROM users WHERE role='admin'"):
        db("INSERT INTO users(name,email,pw,role,phone,address,approved) VALUES(?,?,?,?,?,?,1)",
           ("Store Admin", "admin@quickmeds.in", H("Admin@1234"), "admin", "9876543210", "QuickMeds HQ, Sector 18", ))

    # Seed default store partner if none exists
    if not db("SELECT id FROM users WHERE role='store'"):
        db("INSERT INTO users(name,email,pw,role,phone,address,lat,lng,approved) VALUES(?,?,?,?,?,?,?,?,1)",
           ("QuickMeds Central Pharmacy", "store@quickmeds.in", H("Store@1234"), "store", "9811223344",
            "Shop 12, MedMarket, Sector 18", 28.6139, 77.2090))

    # Seed medicines catalog if empty
    if not db("SELECT id FROM medicines"):
        seed_meds = [
            ("Paracetamol 500mg", "Fever", "GSK (Calpol)", "15 Tablets", 24, 30, 120, 0, "Effective fever reducer and mild-to-moderate pain reliever.", "Fever, mild pain", "Uncommon at label doses; rare rash or allergy.", "Do not exceed 4g/day. Avoid combining with other paracetamol products.", "strip"),
            ("Crocin Advance", "Fever", "Haleon", "15 Tablets", 32, 38, 85, 0, "Optizorb formulation for fast relief from fever and headache.", "Fever, headache", "Mild gastric discomfort in rare cases.", "Consult a doctor if fever persists beyond 3 days.", "strip"),
            ("Dolo 650", "Fever", "Micro Labs", "15 Tablets", 30, 34, 150, 0, "Trusted 650mg paracetamol tablet for high fever and body ache.", "Fever, body ache", "Rare allergic reaction.", "Overdose may harm the liver. Avoid alcohol.", "strip"),
            ("Calpol 500mg", "Fever", "GSK", "15 Tablets", 22, 27, 90, 0, "Gentle and reliable fever & pain relief tablet.", "Fever, mild pain", "Rare skin rash.", "Read label carefully before use.", "strip"),
            ("Cetirizine 10mg", "Cold", "Cipla", "10 Tablets", 18, 22, 110, 0, "Antihistamine for allergy symptoms, sneezing, and runny nose.", "Allergy, sneezing, runny nose", "Mild drowsiness, dry mouth.", "Take care when driving or operating machinery.", "strip"),
            ("Azithromycin 500mg", "Cold", "Cipla (Azee)", "5 Tablets", 112, 132, 42, 1, "Broad-spectrum macrolide antibiotic for bacterial respiratory infections.", "Bacterial infections (not for common cold)", "Nausea, abdominal cramps, diarrhoea.", "Prescription required. Complete the full prescribed course.", "strip"),
            ("Levocetirizine 5mg", "Cold", "Sun Pharma", "10 Tablets", 34, 42, 75, 0, "Non-drowsy relief from allergic rhinitis and hay fever.", "Allergy, hay fever", "Mild fatigue or dry mouth.", "Consult doctor if you have kidney impairment.", "strip"),
            ("Benadryl Cough Syrup", "Cold", "Johnson & Johnson", "150 ml Bottle", 118, 135, 38, 0, "Soothing formula for wet & dry cough and throat irritation.", "Cough relief; check label for type", "Drowsiness, dizziness.", "Ask a doctor before giving to young children.", "bottle"),
            ("Brufen 400mg", "Pain", "Abbott", "15 Tablets", 28, 35, 64, 0, "Ibuprofen NSAID tablet for muscle pain, dental pain, and swelling.", "Pain, inflammation", "Stomach upset, acidity.", "Take after food. Avoid with stomach ulcers or kidney disease.", "strip"),
            ("Volini Pain Relief Spray", "Pain", "Sun Pharma", "60g Spray Can", 195, 225, 30, 0, "Instant pain relief spray for sprains, backache, and joint pain.", "Sprains, muscle pain (topical)", "Mild skin redness or tingling.", "External use only. Keep away from eyes and open wounds.", "tube"),
            ("Moov Pain Relief Cream", "Pain", "Reckitt", "50g Tube", 165, 190, 45, 0, "Ayurvedic fast-acting formula for back and muscle pain.", "Back and muscle pain (topical)", "Temporary warmth or mild irritation.", "External use only. Do not apply on broken skin.", "tube"),
            ("Combiflam", "Pain", "Sanofi", "20 Tablets", 44, 52, 95, 0, "Dual-action Ibuprofen + Paracetamol for pain with fever.", "Pain with fever", "Acidity, nausea.", "Take with food. Do not combine with other paracetamol medicines.", "strip"),
            ("Metformin 500mg", "Diabetes", "USV (Glycomet)", "20 Tablets", 42, 50, 60, 1, "First-line oral medication for Type 2 diabetes blood sugar control.", "Type 2 diabetes", "Nausea, mild stomach upset.", "Prescription required. Regular kidney monitoring recommended.", "strip"),
            ("Insulin Pen (Glargine)", "Diabetes", "Sanofi (Lantus)", "1 Prefilled Pen", 620, 695, 14, 1, "Long-acting basal insulin pen for 24-hour blood sugar control.", "Diabetes (blood sugar control)", "Low blood sugar (hypoglycaemia).", "Prescription required. Store refrigerated (2–8°C) before opening.", "tube"),
            ("Accu-Chek Glucometer Strips", "Diabetes", "Roche", "50 Test Strips", 890, 1049, 22, 0, "Accurate blood glucose test strips for home diabetes monitoring.", "Testing blood sugar", "None.", "Match strip code to your meter and check expiry date.", "box"),
            ("Limcee Vitamin C 500mg", "Vitamin", "Abbott", "15 Chewable Tabs", 25, 28, 140, 0, "Chewable orange-flavoured Vitamin C for daily immunity support.", "Vitamin C & immunity supplement", "Mild stomach upset in high doses.", "Do not exceed recommended daily intake.", "strip"),
            ("Uprise-D3 60K", "Vitamin", "Alkem", "8 Capsules", 210, 256, 40, 0, "High-strength Cholecalciferol for Vitamin D3 deficiency & bone health.", "Vitamin D deficiency", "Rare nausea if over-supplemented.", "Usually taken once weekly or as directed by physician.", "strip"),
            ("Supradyn Daily Multivitamin", "Vitamin", "Bayer", "15 Tablets", 58, 66, 78, 0, "Essential vitamins, minerals & trace elements for daily energy.", "Nutritional supplement", "Mild gastric upset.", "Take after breakfast for best absorption.", "strip"),
            ("Shelcal 500 Calcium + D3", "Vitamin", "Torrent Pharma", "15 Tablets", 132, 152, 55, 0, "Elemental calcium with Vitamin D3 for strong bones and teeth.", "Calcium & bone health supplement", "Mild constipation.", "Take after a meal.", "strip"),
            ("Hansaplast Bandage Pack", "First Aid", "Beiersdorf", "20 Assorted Strips", 55, 65, 90, 0, "Breathable, water-resistant adhesive bandages for minor cuts.", "Covering minor wounds", "Rare adhesive sensitivity.", "Clean wound before applying. Change daily.", "box"),
            ("Dettol Antiseptic Liquid", "First Aid", "Reckitt", "250 ml Bottle", 135, 149, 52, 0, "Trusted antiseptic liquid for disinfecting cuts, grazes, and surfaces.", "Cleaning minor cuts & wounds", "Mild stinging on broken skin.", "Dilute before applying to skin. External use only.", "bottle"),
            ("Absorbent Cotton Roll", "First Aid", "Ramdev Surgicals", "100g Roll", 48, 60, 70, 0, "100% pure, soft surgical-grade absorbent cotton wool.", "Dressing wounds & cleansing", "None.", "Keep in a clean, dry place.", "box"),
            ("3M Micropore Medical Tape", "First Aid", "3M Healthcare", "1 Roll (2.5cm)", 68, 80, 65, 0, "Gentle, hypoallergenic paper tape for securing wound dressings.", "Holding dressings securely", "Rare skin irritation.", "Apply on clean, dry skin.", "box"),
            ("Electral ORS Powder", "Fever", "FDC", "21.8g Sachet", 21, 24, 160, 0, "WHO-recommended oral rehydration salts for dehydration & weakness.", "Rehydration & electrolyte balance", "None at recommended dilution.", "Dissolve entire sachet in 1 litre of clean drinking water.", "box"),
            ("Pan-D Capsule", "Pain", "Alkem", "15 Capsules", 185, 219, 48, 0, "Pantoprazole + Domperidone for acidity, acid reflux, and heartburn.", "Acidity, GERD, gastritis", "Dry mouth, mild headache.", "Take 30 minutes before breakfast.", "strip"),
        ]
        for m in seed_meds:
            db("""INSERT INTO medicines(name,category,brand,pack_size,price,mrp,stock,rx_required,description,uses,side_effects,precautions,kind,active)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1)""", m)

init_db()

def me():
    uid = session.get("uid")
    if not uid:
        return None
    r = db("SELECT * FROM users WHERE id=?", (uid,))
    return r[0] if r else None

def public(u):
    return {k: u[k] for k in ("id", "name", "email", "role", "phone", "address", "approved")} if u else None

def err(m, c=400):
    return jsonify(error=m), c

def get_settings():
    return {r["key"]: r["value"] for r in db("SELECT key, value FROM settings")}

# ---------------------------------------------------------
# PAGES & STATIC ASSETS
# ---------------------------------------------------------

@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")

@app.get("/admin")
@app.get("/admin/")
def admin_page():
    return send_from_directory(BASE_DIR, "admin.html")

@app.get("/<any('style.css','script.js','app.js','app.css','premium.js','premium.css','admin.css','admin.js'):f>")
def files(f):
    return send_from_directory(BASE_DIR, f)

# ---------------------------------------------------------
# AUTH
# ---------------------------------------------------------

@app.post("/api/signup")
def signup():
    d = request.get_json() or {}
    role = d.get("role", "customer")
    if role not in ("customer", "rider", "store") or len(d.get("password", "")) < 6 or not d.get("email") or not d.get("name"):
        return err("Fill all fields; password needs 6+ characters.")
    try:
        db("INSERT INTO users(name,email,pw,role,phone,address,lat,lng,approved) VALUES(?,?,?,?,?,?,?,?,?)",
           (d["name"].strip(), d["email"].strip().lower(), H(d["password"]), role,
            d.get("phone", ""), d.get("address", ""), d.get("lat"), d.get("lng"), int(role == "customer")))
    except sqlite3.IntegrityError:
        return err("Email already registered. Log in instead.")
    return login()

@app.post("/api/login")
def login():
    d = request.get_json() or {}
    r = db("SELECT * FROM users WHERE email=?", (d.get("email", "").strip().lower(),))
    if not r or not C(r[0]["pw"], d.get("password", "")):
        return err("Wrong email or password.", 401)
    session["uid"] = r[0]["id"]
    return jsonify(public(r[0]))

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=1)

@app.get("/api/me")
def whoami():
    return jsonify(public(me()))

# ---------------------------------------------------------
# STOREFRONT CATALOG & CONFIG
# ---------------------------------------------------------

@app.get("/api/medicines")
def list_medicines():
    rows = db("SELECT * FROM medicines WHERE active=1 ORDER BY id ASC")
    return jsonify(rows)

@app.get("/api/store-config")
def store_config():
    s = get_settings()
    has_env = bool((os.getenv("CASHFREE_APP_ID") or os.getenv("CASHFREE_API_ID")) and os.getenv("CASHFREE_SECRET_KEY"))
    return jsonify({
        "store_name": s.get("store_name", "QuickMeds Central Pharmacy"),
        "delivery_fee": float(s.get("delivery_fee", 29) or 0),
        "free_delivery_above": float(s.get("free_delivery_above", 299) or 0),
        "cashfree_mode": os.getenv("CASHFREE_ENV") or (s.get("cashfree_mode", "demo") if not has_env else "sandbox"),
        "cashfree_configured": has_env or bool(s.get("cashfree_app_id") and s.get("cashfree_secret_key")),
    })

@app.get("/api/stores")
def stores():
    return jsonify(db("SELECT name,address,phone,lat,lng FROM users WHERE role='store' AND approved=1"))

@app.get("/api/prices")
def prices():
    rows = db("SELECT id, price, mrp, stock FROM medicines WHERE active=1")
    return jsonify({r["id"]: {"price": r["price"], "mrp": r["mrp"], "stock": r["stock"], "store": "QuickMeds Central Pharmacy"} for r in rows})

# ---------------------------------------------------------
# ORDERS & PAYMENTS (COD + CASHFREE)
# ---------------------------------------------------------

def build_order_items(raw_items):
    if not isinstance(raw_items, list) or not raw_items:
        return None, "Your cart is empty."
    meds_by_id = {m["id"]: m for m in db("SELECT * FROM medicines WHERE active=1")}
    parsed = []
    subtotal = 0.0
    needs_rx = False
    for entry in raw_items:
        try:
            mid = int(entry["id"])
            qty = int(entry["quantity"])
        except (KeyError, ValueError, TypeError):
            return None, "Invalid cart item."
        if qty < 1 or qty > 20:
            return None, "Quantity must be between 1 and 20."
        m = meds_by_id.get(mid)
        if not m:
            return None, f"Medicine #{mid} is no longer available."
        if m["stock"] < qty:
            return None, f"Only {m['stock']} unit(s) of {m['name']} left in stock."
        if m["rx_required"]:
            needs_rx = True
        line_total = round(float(m["price"]) * qty, 2)
        subtotal += line_total
        parsed.append({
            "id": m["id"],
            "name": m["name"],
            "price": float(m["price"]),
            "quantity": qty,
            "pack_size": m["pack_size"],
            "line_total": line_total,
        })
    return {"items": parsed, "subtotal": round(subtotal, 2), "needs_rx": needs_rx}, None

@app.post("/api/orders")
def create_order():
    d = request.get_json() or {}
    u = me()
    parsed, error_msg = build_order_items(d.get("items"))
    if error_msg:
        return err(error_msg)

    customer_name = (d.get("name") or (u["name"] if u else "") or "").strip()
    phone = (d.get("phone") or (u["phone"] if u else "") or "").strip()
    address = (d.get("address") or (u["address"] if u else "") or "").strip()
    city = (d.get("city") or "").strip()
    pincode = (d.get("pincode") or "").strip()
    email = (d.get("email") or (u["email"] if u else "") or "").strip()
    payment_method = d.get("payment_method", "COD")
    if payment_method not in ("COD", "CASHFREE"):
        return err("Select Cash on Delivery or Cashfree.")

    if not customer_name or not phone or not address:
        return err("Please enter your name, phone number, and delivery address.")

    rx = d.get("rx") or ""
    if parsed["needs_rx"] and not rx.startswith("data:image/"):
        return err("One or more items require a prescription photo.")

    s = get_settings()
    del_fee = float(s.get("delivery_fee", 29) or 0)
    free_above = float(s.get("free_delivery_above", 299) or 0)
    subtotal = parsed["subtotal"]
    delivery_fee = 0.0 if (free_above > 0 and subtotal >= free_above) else del_fee
    total = round(subtotal + delivery_fee, 2)

    order_code = f"QM{int(time.time()) % 1000000}{secrets.randbelow(900) + 100}"
    summary = ", ".join(f"{i['name']} x{i['quantity']}" for i in parsed["items"])

    payment_status = "Pending (COD)" if payment_method == "COD" else "Awaiting Payment"
    order_status = "Placed" if payment_method == "COD" else "Payment Pending"

    # Deduct stock if COD (for Cashfree, deduct upon verification or reserve immediately; deducting immediately & restoring on cancel/fail keeps stock safe)
    for item in parsed["items"]:
        db("UPDATE medicines SET stock = MAX(0, stock - ?) WHERE id=?", (item["quantity"], item["id"]))

    oid = db_insert("""INSERT INTO orders(
        order_code, user_id, customer_name, email, phone, address, city, pincode,
        items_json, items_summary, subtotal, delivery_fee, discount, total,
        payment_method, payment_status, payment_ref, status, rx, store, created_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?)""", (
        order_code, u["id"] if u else None, customer_name, email, phone, address, city, pincode,
        json.dumps(parsed["items"]), summary[:500], subtotal, delivery_fee, total,
        payment_method, payment_status, "", order_status, rx,
        s.get("store_name", "QuickMeds Central Pharmacy"), int(time.time())
    ))

    return jsonify({
        "id": oid,
        "order_code": order_code,
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "total": total,
        "payment_method": payment_method,
        "payment_status": payment_status,
        "status": order_status,
        "store": s.get("store_name", "QuickMeds Central Pharmacy")
    })

@app.post("/api/payment/cashfree/create")
def cashfree_create():
    d = request.get_json() or {}
    order_code = d.get("order_code")
    rows = db("SELECT * FROM orders WHERE order_code=?", (order_code,))
    if not rows:
        return err("Order not found.", 404)
    o = rows[0]
    s = get_settings()
    app_id = (os.getenv("CASHFREE_APP_ID") or os.getenv("CASHFREE_API_ID") or s.get("cashfree_app_id", "")).strip()
    secret_key = (os.getenv("CASHFREE_SECRET_KEY") or s.get("cashfree_secret_key", "")).strip()
    mode = os.getenv("CASHFREE_ENV") or (s.get("cashfree_mode", "demo") if not (app_id and secret_key) else ("production" if s.get("cashfree_mode") == "production" else "sandbox"))

    # If real Cashfree credentials are configured and mode is sandbox/production, call Cashfree PG API
    if mode in ("sandbox", "production") and app_id and secret_key:
        base_url = "https://sandbox.cashfree.com/pg/orders" if mode == "sandbox" else "https://api.cashfree.com/pg/orders"
        payload = {
            "order_id": o["order_code"],
            "order_amount": float(o["total"]),
            "order_currency": "INR",
            "customer_details": {
                "customer_id": f"cust_{o['user_id'] or o['id']}",
                "customer_name": o["customer_name"] or "Customer",
                "customer_email": o["email"] or "customer@quickmeds.in",
                "customer_phone": (o["phone"] or "9999999999")[-10:],
            },
            "order_meta": {
                "return_url": (request.host_url.rstrip("/") if request.host_url.startswith("https://") else "https://quickmeds-store.netlify.app") + f"/?cf_order_id={o['order_code']}"
            }
        }
        req = urllib.request.Request(
            base_url,
            data=json.dumps(payload).encode(),
            headers={
                "Content-Type": "application/json",
                "x-api-version": "2023-08-01",
                "x-client-id": app_id,
                "x-client-secret": secret_key,
            },
            method="POST"
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                cf_data = json.load(resp)
                return jsonify({
                    "mode": mode,
                    "order_code": o["order_code"],
                    "payment_session_id": cf_data.get("payment_session_id"),
                    "cf_order_id": cf_data.get("cf_order_id"),
                    "amount": o["total"]
                })
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="ignore")
            return err(f"Cashfree API error: {body[:200]}", 502)
        except Exception as e:
            return err(f"Cashfree connection failed: {str(e)}", 502)

    # Built-in Cashfree Sandbox Simulator (works out of the box with zero external keys)
    session_id = "session_" + secrets.token_hex(12)
    return jsonify({
        "mode": "demo",
        "order_code": o["order_code"],
        "payment_session_id": session_id,
        "amount": o["total"],
        "customer_name": o["customer_name"],
        "customer_phone": o["phone"]
    })

@app.post("/api/payment/cashfree/verify")
def cashfree_verify():
    d = request.get_json() or {}
    order_code = d.get("order_code")
    rows = db("SELECT * FROM orders WHERE order_code=?", (order_code,))
    if not rows:
        return err("Order not found.", 404)
    o = rows[0]
    s = get_settings()
    app_id = (os.getenv("CASHFREE_APP_ID") or os.getenv("CASHFREE_API_ID") or s.get("cashfree_app_id", "")).strip()
    secret_key = (os.getenv("CASHFREE_SECRET_KEY") or s.get("cashfree_secret_key", "")).strip()
    mode = os.getenv("CASHFREE_ENV") or (s.get("cashfree_mode", "demo") if not (app_id and secret_key) else ("production" if s.get("cashfree_mode") == "production" else "sandbox"))

    if mode in ("sandbox", "production") and app_id and secret_key and not d.get("demo_override"):
        base_url = f"https://{'sandbox' if mode == 'sandbox' else 'api'}.cashfree.com/pg/orders/{order_code}"
        req = urllib.request.Request(
            base_url,
            headers={
                "x-api-version": "2023-08-01",
                "x-client-id": app_id,
                "x-client-secret": secret_key,
            }
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                cf = json.load(resp)
                if cf.get("order_status") == "PAID":
                    ref = f"CF-{cf.get('cf_order_id', order_code)}"
                    db("UPDATE orders SET payment_status='Paid', payment_ref=?, status='Placed' WHERE order_code=?", (ref, order_code))
                    return jsonify(paid=True, payment_ref=ref, order_code=order_code)
                return err(f"Payment status: {cf.get('order_status', 'PENDING')}", 402)
        except Exception as e:
            return err(f"Verification failed: {str(e)}", 502)

    # Demo verification
    if d.get("status") == "FAILED":
        # Restore stock
        for item in json.loads(o["items_json"] or "[]"):
            db("UPDATE medicines SET stock = stock + ? WHERE id=?", (item["quantity"], item["id"]))
        db("UPDATE orders SET payment_status='Failed', status='Cancelled' WHERE order_code=?", (order_code,))
        return err("Cashfree payment was cancelled or failed.", 402)

    method_detail = d.get("channel", "UPI")
    ref = f"CF_{method_detail.upper()}_{secrets.token_hex(4).upper()}"
    db("UPDATE orders SET payment_status=?, payment_ref=?, status='Placed' WHERE order_code=?",
       (f"Paid ({method_detail})", ref, order_code))
    return jsonify(paid=True, payment_ref=ref, order_code=order_code, total=o["total"])

@app.get("/api/orders")
def orders():
    u = me()
    order_code = request.args.get("order_code")
    phone = request.args.get("phone")
    if order_code and phone:
        return jsonify(db("SELECT * FROM orders WHERE order_code=? AND phone LIKE ?", (order_code.strip(), f"%{phone.strip()[-10:]}")))
    if not u:
        return jsonify([])
    if u["role"] == "customer":
        return jsonify(db("SELECT * FROM orders WHERE user_id=? OR (email!='' AND email=?) ORDER BY id DESC", (u["id"], u["email"])))
    if u["role"] == "admin":
        return jsonify(db("SELECT * FROM orders ORDER BY id DESC"))
    if u["role"] == "store":
        return jsonify(db("SELECT * FROM orders ORDER BY id DESC"))
    return jsonify(db("SELECT * FROM orders WHERE status='Packed' OR (rider=? AND status!='Delivered') ORDER BY id DESC", (u["id"],)))

@app.post("/api/orders/<int:i>")
def advance(i):
    u = me()
    if not u or not u["approved"]:
        return err("Not allowed.", 403)
    if u["role"] == "store":
        db("UPDATE orders SET status='Packed' WHERE id=? AND status='Placed'", (i,))
    elif u["role"] == "rider":
        db("UPDATE orders SET status='Delivered' WHERE id=? AND rider=? AND status='Out for delivery'", (i, u["id"]))
        db("UPDATE orders SET status='Out for delivery',rider=? WHERE id=? AND status='Packed'", (u["id"], i))
    else:
        return err("Not allowed.", 403)
    return jsonify(ok=1)

@app.post("/api/cancel/<ref>")
def cancel(ref):
    u = me()
    d = request.get_json() or {}
    rows = db("SELECT * FROM orders WHERE id=? OR order_code=?", (ref if ref.isdigit() else -1, d.get("order_code") or ref))
    if not rows:
        return err("Order not found.", 404)
    o = rows[0]
    if not ((u and o["user_id"] == u["id"]) or (d.get("order_code") == o["order_code"])):
        return err("Not authorized to cancel this order.", 403)
    if o["status"] not in ("Placed", "Payment Pending", "Confirmed"):
        return err("Only newly placed orders can be cancelled.")
    for item in json.loads(o["items_json"] or "[]"):
        db("UPDATE medicines SET stock = stock + ? WHERE id=?", (item["quantity"], item["id"]))
    db("UPDATE orders SET status='Cancelled' WHERE id=?", (o["id"],))
    return jsonify(ok=1)

@app.post("/api/chat")
def chat():
    key, model = os.getenv("GEMINI_API_KEY"), os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
    q = (request.get_json() or {}).get("q", "").strip()[:500]
    if not q:
        return err("Ask a question first.")
    if not key:
        # Helpful local fallback when GEMINI_API_KEY isn't configured
        ql = q.lower()
        meds = db("SELECT name, uses, precautions, side_effects FROM medicines WHERE active=1")
        matches = [m for m in meds if any(w in m["name"].lower() or w in m["uses"].lower() for w in ql.split() if len(w) > 3)]
        if matches:
            m = matches[0]
            return jsonify(a=f"{m['name']}: Used for {m['uses']}. Precautions: {m['precautions']} Always consult a doctor or pharmacist for personal dosing.")
        return jsonify(a="For general medicine guidance, check the 'Uses & Safety' link on any product card, or consult a licensed pharmacist/doctor. In a medical emergency, call 112.")
    body = {"model": model, "messages": [
        {"role": "system", "content": "Give short general medicine information. Never diagnose or give personal doses. Refer to a doctor or pharmacist; for emergencies say call 112."},
        {"role": "user", "content": q}
    ]}
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        json.dumps(body).encode(),
        {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return jsonify(a=json.load(r)["choices"][0]["message"]["content"])
    except Exception:
        return err("Assistant is unavailable. Try again.", 502)

@app.post("/api/ai/suggest")
def ai_suggest():
    d = request.get_json() or {}
    added_id = d.get("medicine_id")
    cart_ids = set(int(x) for x in (d.get("cart_ids") or []) if str(x).isdigit())
    meds = db("SELECT id, name, category, price, mrp, stock, pack_size, uses, rx_required FROM medicines WHERE active=1 AND stock>0")
    by_id = {m["id"]: m for m in meds}
    added = by_id.get(int(added_id)) if added_id and str(added_id).isdigit() else None
    candidates = [m for m in meds if m["id"] not in cart_ids and (not added or m["id"] != added["id"])]
    if not added or not candidates:
        return jsonify(suggestions=[])

    key = os.getenv("GEMINI_API_KEY")
    if key:
        catalog_txt = "\n".join(f"{m['id']}: {m['name']} ({m['category']}, {m['uses']})" for m in candidates[:25])
        prompt = (
            f"Customer just added '{added['name']}' (category: {added['category']}, uses: {added['uses']}) to their pharmacy cart.\n"
            f"Pick up to 3 complementary OTC/supportive items from this catalog that commonly pair safely with it:\n{catalog_txt}\n"
            f"Return ONLY a JSON array of objects like [{{\"id\": 24, \"reason\": \"Helps prevent dehydration during fever\"}}]."
        )
        body = {"model": os.getenv("GEMINI_MODEL", "gemini-2.0-flash"), "messages": [{"role": "user", "content": prompt}]}
        req = urllib.request.Request(
            "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
            json.dumps(body).encode(),
            {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                txt = json.load(r)["choices"][0]["message"]["content"]
                start, end = txt.find("["), txt.rfind("]") + 1
                if start != -1 and end > start:
                    picks = json.loads(txt[start:end])
                    out = []
                    for p in picks[:3]:
                        m = by_id.get(int(p.get("id", 0)))
                        if m:
                            out.append({**m, "reason": str(p.get("reason", "Recommended pairing"))})
                    if out:
                        return jsonify(suggestions=out, source="ai")
        except Exception:
            pass

    # Smart clinical pairing fallback
    cat = added["category"]
    pairing_map = {
        "Fever": ["Electral ORS Powder", "Limcee Vitamin C 500mg", "Supradyn Daily Multivitamin"],
        "Cold": ["Electral ORS Powder", "Limcee Vitamin C 500mg", "Pan-D Capsule"],
        "Pain": ["Pan-D Capsule", "Volini Pain Relief Spray", "Moov Pain Relief Cream"],
        "Diabetes": ["Accu-Chek Glucometer Strips", "Supradyn Daily Multivitamin", "Shelcal 500 Calcium + D3"],
        "Vitamin": ["Supradyn Daily Multivitamin", "Limcee Vitamin C 500mg", "Uprise-D3 60K"],
        "First Aid": ["Dettol Antiseptic Liquid", "Hansaplast Bandage Pack", "Absorbent Cotton Roll", "3M Micropore Medical Tape"],
    }
    preferred = pairing_map.get(cat, [])
    out = []
    for name in preferred:
        match = next((m for m in candidates if m["name"] == name), None)
        if match:
            out.append({**match, "reason": f"Commonly paired with {added['category'].lower()} care"})
    if len(out) < 2:
        for m in candidates:
            if m not in out and not m["rx_required"]:
                out.append({**m, "reason": "Popular wellness essential"})
            if len(out) >= 3:
                break
    return jsonify(suggestions=out[:3], source="smart")

@app.post("/api/ai/scan-prescription")
def ai_scan_prescription():
    d = request.get_json() or {}
    img = str(d.get("image") or "")
    if not img.startswith("data:image/"):
        return err("Please capture or upload a valid prescription image.")
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return err("Backend AI key (GEMINI_API_KEY) is not configured yet on the server.", 503)

    meds = db("SELECT id, name, category, price, mrp, stock, pack_size, uses, rx_required FROM medicines WHERE active=1")
    body = {
        "model": os.getenv("GEMINI_MODEL", "gemini-2.0-flash"),
        "messages": [{
            "role": "user",
            "content": [
                {"type": "text", "text": (
                    "Read this doctor's prescription image carefully. Identify every medicine written on it. "
                    "Return ONLY valid JSON in this exact format: "
                    "{\"medicines\": [{\"name\": \"Medicine Name\", \"dosage\": \"e.g. 500mg 1-0-1\", \"use_case\": \"What this medicine is used for\", \"notes\": \"Short safety note\"}], \"summary\": \"1-sentence overview\"}. "
                    "If the image is not a prescription or unreadable, return {\"medicines\": [], \"summary\": \"Could not detect a readable prescription.\"}."
                )},
                {"type": "image_url", "image_url": {"url": img}}
            ]
        }]
    }
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        json.dumps(body).encode(),
        {"Authorization": f"Bearer {key}", "Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = json.load(r)["choices"][0]["message"]["content"]
            start, end = txt.find("{"), txt.rfind("}") + 1
            parsed = json.loads(txt[start:end]) if start != -1 and end > start else {"medicines": [], "summary": txt[:200]}
            detected = []
            for item in parsed.get("medicines", []):
                nm = str(item.get("name", "")).lower()
                match = next((m for m in meds if any(tok in m["name"].lower() for tok in nm.split() if len(tok) > 3)), None)
                detected.append({
                    "name": item.get("name", ""),
                    "dosage": item.get("dosage", ""),
                    "use_case": item.get("use_case", ""),
                    "notes": item.get("notes", ""),
                    "catalog_match": match
                })
            return jsonify(summary=parsed.get("summary", ""), medicines=detected)
    except Exception as e:
        return err(f"Prescription AI scan failed: {str(e)}", 502)

@app.cli.command("approve")
@click.argument("email")
def approve(email):
    db("UPDATE users SET approved=1 WHERE email=?", (email.lower(),))
    print("Approved", email)

if __name__ == "__main__":
    import sys
    sys.modules["server"] = sys.modules[__name__]
    import ext
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", 5050)), debug=True)
else:
    import ext
