from flask import request, jsonify, session
from server import app, db, db_insert, me, err, get_settings, public
from werkzeug.security import check_password_hash as C
import click, time

db("CREATE TABLE IF NOT EXISTS photos(med INTEGER,store INTEGER,img,PRIMARY KEY(med,store))")
db("CREATE TABLE IF NOT EXISTS gps(rider INTEGER PRIMARY KEY,lat,lng,at)")

def role(r):
    u = me()
    return u if u and u["role"] == r and u["approved"] else None

@app.get("/api/photos")
def photos():
    rows = db("SELECT id, image FROM medicines WHERE image != ''")
    out = {r["id"]: r["image"] for r in rows}
    for r in db("SELECT med, img FROM photos JOIN users ON users.id=store WHERE approved=1"):
        out.setdefault(r["med"], r["img"])
    return jsonify(out)

@app.post("/api/photos")
def add_photo():
    u, d = role("store"), request.get_json() or {}
    img = str(d.get("img", ""))
    if not u or not img.startswith("data:image/") or len(img) > 700000:
        return err("Approved stores only; image under 500 KB.")
    db("INSERT OR REPLACE INTO photos VALUES(?,?,?)", (int(d["med"]), u["id"], img))
    return jsonify(ok=1)

@app.post("/api/gps")
def gps():
    u, d = role("rider"), request.get_json() or {}
    if not u:
        return err("Riders only.", 403)
    db("INSERT OR REPLACE INTO gps VALUES(?,?,?,?)", (u["id"], float(d["lat"]), float(d["lng"]), time.time()))
    return jsonify(ok=1)

@app.get("/api/track/<int:i>")
def track(i):
    u = me()
    r = u and db("SELECT lat,lng FROM orders o JOIN gps g ON g.rider=o.rider WHERE o.id=? AND o.user_id=? AND status='Out for delivery' AND at>?", (i, u["id"], time.time() - 120))
    return jsonify(r[0]) if r else err("Rider location is not available yet.", 404)

# ---------------------------------------------------------
# ADMIN PORTAL APIs (/admin)
# ---------------------------------------------------------

@app.post("/api/admin/login")
def admin_login():
    d = request.get_json() or {}
    r = db("SELECT * FROM users WHERE email=? AND role='admin'", (d.get("email", "").strip().lower(),))
    if not r or not C(r[0]["pw"], d.get("password", "")):
        return err("Invalid admin email or password.", 401)
    session["uid"] = r[0]["id"]
    return jsonify(public(r[0]))

@app.get("/api/admin/me")
def admin_me():
    u = role("admin")
    if not u:
        return err("Admin authentication required.", 401)
    return jsonify(public(u))

@app.get("/api/admin/dashboard")
def admin_dashboard():
    if not role("admin"):
        return err("Admins only.", 403)
    meds = db("SELECT * FROM medicines")
    orders = db("SELECT * FROM orders ORDER BY id DESC")
    total_revenue = sum(float(o["total"] or 0) for o in orders if o["status"] != "Cancelled")
    paid_revenue = sum(float(o["total"] or 0) for o in orders if "Paid" in (o["payment_status"] or ""))
    low_stock = [m for m in meds if m["active"] and 0 < m["stock"] <= 15]
    out_of_stock = [m for m in meds if m["active"] and m["stock"] <= 0]
    by_status = {}
    for o in orders:
        st = o["status"] or "Placed"
        by_status[st] = by_status.get(st, 0) + 1
    return jsonify({
        "kpis": {
            "total_revenue": round(total_revenue, 2),
            "paid_revenue": round(paid_revenue, 2),
            "total_orders": len(orders),
            "pending_orders": sum(1 for o in orders if o["status"] in ("Placed", "Confirmed", "Packed", "Out for delivery")),
            "total_medicines": len(meds),
            "active_medicines": sum(1 for m in meds if m["active"]),
            "low_stock_count": len(low_stock),
            "out_of_stock_count": len(out_of_stock),
        },
        "by_status": by_status,
        "low_stock": low_stock[:10],
        "recent_orders": orders[:8],
    })

@app.get("/api/admin/medicines")
def admin_medicines_list():
    if not role("admin"):
        return err("Admins only.", 403)
    return jsonify(db("SELECT * FROM medicines ORDER BY id DESC"))

@app.post("/api/admin/medicines")
def admin_medicine_create():
    if not role("admin"):
        return err("Admins only.", 403)
    d = request.get_json() or {}
    name = (d.get("name") or "").strip()
    category = (d.get("category") or "Fever").strip()
    if not name:
        return err("Medicine name is required.")
    try:
        price = float(d.get("price", 0))
        mrp = float(d.get("mrp") or price)
        stock = int(d.get("stock", 0))
    except (ValueError, TypeError):
        return err("Price, MRP, and stock must be valid numbers.")
    if price < 0 or mrp < 0 or stock < 0:
        return err("Price, MRP, and stock cannot be negative.")
    mid = db_insert("""INSERT INTO medicines(
        name, category, brand, pack_size, price, mrp, stock, rx_required,
        description, uses, side_effects, precautions, kind, image, active
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", (
        name, category, (d.get("brand") or "QuickMeds Pharma").strip(),
        (d.get("pack_size") or "1 Strip (10 Tabs)").strip(),
        price, mrp, stock, int(bool(d.get("rx_required"))),
        (d.get("description") or "").strip(),
        (d.get("uses") or "").strip(),
        (d.get("side_effects") or "").strip(),
        (d.get("precautions") or "Read the label and consult a doctor/pharmacist.").strip(),
        (d.get("kind") or "strip").strip(),
        (d.get("image") or "").strip(),
        int(d.get("active", 1))
    ))
    return jsonify(db("SELECT * FROM medicines WHERE id=?", (mid,))[0]), 201

@app.put("/api/admin/medicines/<int:mid>")
def admin_medicine_update(mid):
    if not role("admin"):
        return err("Admins only.", 403)
    if not db("SELECT id FROM medicines WHERE id=?", (mid,)):
        return err("Medicine not found.", 404)
    d = request.get_json() or {}
    try:
        price = float(d.get("price", 0))
        mrp = float(d.get("mrp") or price)
        stock = int(d.get("stock", 0))
    except (ValueError, TypeError):
        return err("Price, MRP, and stock must be valid numbers.")
    if price < 0 or mrp < 0 or stock < 0:
        return err("Values cannot be negative.")
    db("""UPDATE medicines SET
        name=?, category=?, brand=?, pack_size=?, price=?, mrp=?, stock=?, rx_required=?,
        description=?, uses=?, side_effects=?, precautions=?, kind=?, image=?, active=?
        WHERE id=?""", (
        (d.get("name") or "").strip(), (d.get("category") or "Fever").strip(),
        (d.get("brand") or "").strip(), (d.get("pack_size") or "").strip(),
        price, mrp, stock, int(bool(d.get("rx_required"))),
        (d.get("description") or "").strip(), (d.get("uses") or "").strip(),
        (d.get("side_effects") or "").strip(), (d.get("precautions") or "").strip(),
        (d.get("kind") or "strip").strip(), (d.get("image") or "").strip(),
        int(bool(d.get("active", True))), mid
    ))
    return jsonify(db("SELECT * FROM medicines WHERE id=?", (mid,))[0])

@app.patch("/api/admin/medicines/<int:mid>/quick")
def admin_medicine_quick(mid):
    if not role("admin"):
        return err("Admins only.", 403)
    rows = db("SELECT * FROM medicines WHERE id=?", (mid,))
    if not rows:
        return err("Medicine not found.", 404)
    d = request.get_json() or {}
    m = rows[0]
    try:
        price = float(d["price"]) if "price" in d else float(m["price"])
        mrp = float(d["mrp"]) if "mrp" in d else float(m["mrp"])
        stock = int(d["stock"]) if "stock" in d else int(m["stock"])
        active = int(bool(d["active"])) if "active" in d else int(m["active"])
    except (ValueError, TypeError):
        return err("Invalid numeric value.")
    if price < 0 or mrp < 0 or stock < 0:
        return err("Price and stock cannot be negative.")
    db("UPDATE medicines SET price=?, mrp=?, stock=?, active=? WHERE id=?", (price, mrp, stock, active, mid))
    return jsonify(db("SELECT * FROM medicines WHERE id=?", (mid,))[0])

@app.delete("/api/admin/medicines/<int:mid>")
def admin_medicine_delete(mid):
    if not role("admin"):
        return err("Admins only.", 403)
    db("DELETE FROM medicines WHERE id=?", (mid,))
    return jsonify(ok=1)

@app.get("/api/admin/orders")
def admin_orders_list():
    if not role("admin"):
        return err("Admins only.", 403)
    return jsonify(db("SELECT * FROM orders ORDER BY id DESC"))

@app.patch("/api/admin/orders/<int:oid>")
def admin_order_update(oid):
    if not role("admin"):
        return err("Admins only.", 403)
    d = request.get_json() or {}
    rows = db("SELECT * FROM orders WHERE id=?", (oid,))
    if not rows:
        return err("Order not found.", 404)
    o = rows[0]
    new_status = d.get("status", o["status"])
    new_pay_status = d.get("payment_status", o["payment_status"])
    if new_status not in ("Payment Pending", "Placed", "Confirmed", "Packed", "Out for delivery", "Delivered", "Cancelled"):
        return err("Invalid order status.")
    db("UPDATE orders SET status=?, payment_status=? WHERE id=?", (new_status, new_pay_status, oid))
    return jsonify(db("SELECT * FROM orders WHERE id=?", (oid,))[0])

@app.get("/api/admin/settings")
def admin_settings_get():
    if not role("admin"):
        return err("Admins only.", 403)
    return jsonify(get_settings())

@app.post("/api/admin/settings")
def admin_settings_save():
    if not role("admin"):
        return err("Admins only.", 403)
    d = request.get_json() or {}
    allowed = ("store_name", "delivery_fee", "free_delivery_above", "cashfree_mode", "cashfree_app_id", "cashfree_secret_key")
    for k in allowed:
        if k in d:
            db("INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)", (k, str(d[k]).strip()))
    return jsonify(get_settings())

@app.get("/api/admin")
def admin():
    if not role("admin"):
        return err("Admins only.", 403)
    return jsonify(
        partners=db("SELECT id,name,email,role,phone,address,approved FROM users WHERE role IN ('store','rider')"),
        stats=db("SELECT status,COUNT(*) n,SUM(total) total FROM orders GROUP BY status")
    )

@app.post("/api/admin/<int:i>")
def decide(i):
    if not role("admin"):
        return err("Admins only.", 403)
    db("UPDATE users SET approved=? WHERE id=? AND role IN ('store','rider')", (int(bool(request.get_json().get("ok"))), i))
    return jsonify(ok=1)

@app.cli.command("admin")
@click.argument("email")
def make_admin(email):
    db("UPDATE users SET role='admin',approved=1 WHERE email=?", (email.lower(),))
    print("Admin:", email)
