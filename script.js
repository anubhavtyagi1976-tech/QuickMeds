let medicines = [];
let storeConfig = { store_name: "QuickMeds Central Pharmacy", delivery_fee: 29, free_delivery_above: 299, cashfree_mode: "demo" };
let activeCategory = "All";

const categoryStyle = {
  "Fever": { color: "var(--cat-fever)", tint: "#ffe7df" },
  "Cold": { color: "var(--cat-cold)", tint: "#e1f0fd" },
  "Pain": { color: "var(--cat-pain)", tint: "#ede6fe" },
  "Diabetes": { color: "var(--cat-diabetes)", tint: "#ffe4e9" },
  "Vitamin": { color: "var(--cat-vitamin)", tint: "#fef3d9" },
  "First Aid": { color: "var(--cat-firstaid)", tint: "#dff5f1" }
};

function styleFor(cat) {
  return categoryStyle[cat] || categoryStyle["First Aid"];
}

let cart = JSON.parse(localStorage.getItem("quickmeds-cart")) || [];
const grid = document.getElementById("product-grid");

function showToast(message, type = "default") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("leaving");
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

const ART = {
  strip: '<rect x="8" y="14" width="48" height="36" rx="6"/>' + [20, 32, 44].map(x => `<circle cx="${x}" cy="25" r="4" fill="#fff"/><circle cx="${x}" cy="39" r="4" fill="#fff"/>`).join(''),
  bottle: '<rect x="24" y="6" width="16" height="10"/><rect x="17" y="17" width="30" height="42" rx="8"/><path d="M32 29v16M24 37h16" stroke="#fff" stroke-width="4"/>',
  tube: '<path d="M22 8h20l-4 44H26z"/><rect x="25" y="52" width="14" height="8"/>',
  box: '<rect x="9" y="17" width="46" height="34" rx="4"/><path d="M32 25v18M23 34h18" stroke="#fff" stroke-width="5"/>'
};

function medArtwork(m) {
  if (m.image) {
    return `<img src="${m.image}" alt="${m.name}">`;
  }
  return `<svg viewBox="0 0 64 64" fill="currentColor" role="img" aria-label="${m.name}">${ART[m.kind || "strip"] || ART.strip}</svg>`;
}

function renderProducts(list) {
  if (!grid) return;
  const countEl = document.getElementById("catalog-count");
  if (countEl) countEl.textContent = `(${list.length})`;

  grid.innerHTML = "";
  if (list.length === 0) {
    grid.innerHTML = `<div class="no-results">😕 No medicines match your search</div>`;
    return;
  }

  list.forEach((m, i) => {
    const s = styleFor(m.category);
    const inCart = cart.find(c => c.id === m.id);
    const outOfStock = m.stock <= 0;
    const lowStock = m.stock > 0 && m.stock <= 15;
    const discountPct = m.mrp > m.price ? Math.round(((m.mrp - m.price) / m.mrp) * 100) : 0;

    const card = document.createElement("div");
    card.className = `card${outOfStock ? " out-of-stock" : ""}`;
    card.style.setProperty("--cat-color", s.color);
    card.style.setProperty("--cat-tint", s.tint);
    card.style.animationDelay = `${Math.min(i, 10) * 0.03}s`;

    const stockBadge = outOfStock
      ? `<span class="stock-badge out">Out of stock</span>`
      : lowStock
      ? `<span class="stock-badge low">Only ${m.stock} left</span>`
      : `<span class="stock-badge in">In stock (${m.stock})</span>`;

    const actionHtml = outOfStock
      ? `<button disabled>Out of Stock</button>`
      : inCart
      ? `<div class="card-qty">
           <button onclick="changeQuantity(${m.id}, -1)" aria-label="Decrease quantity">−</button>
           <span>${inCart.quantity} in cart</span>
           <button onclick="changeQuantity(${m.id}, 1)" aria-label="Increase quantity">+</button>
         </div>`
      : `<button onclick="addToCart(${m.id})">Add to Cart</button>`;

    card.innerHTML = `
      <div class="card-badges">
        ${m.rx_required ? '<span class="rx-badge">Rx Required</span>' : '<span></span>'}
        ${discountPct > 0 ? `<span class="off-badge">${discountPct}% OFF</span>` : ''}
      </div>

      <div class="medicine-icon" onclick="info(${m.id})" style="cursor:pointer">
        ${medArtwork(m)}
      </div>

      <p class="med-meta">${m.brand || "QuickMeds"} · ${m.pack_size || "1 Pack"}</p>
      <h4 onclick="info(${m.id})" style="cursor:pointer">${m.name}</h4>

      <div class="card-tags">
        <span class="category">${m.category}</span>
        ${stockBadge}
      </div>

      <div class="price-row">
        <b class="price">₹${m.price}</b>
        ${m.mrp > m.price ? `<span class="mrp">₹${m.mrp}</span>` : ''}
      </div>

      ${actionHtml}
      <a href="#" class="uses" onclick="info(${m.id});return false">Uses &amp; safety</a>
    `;

    grid.appendChild(card);
  });
}

function addToCart(id) {
  const medicine = medicines.find(m => m.id === id);
  if (!medicine || medicine.stock <= 0) return showToast("Item is out of stock", "warning");

  const existing = cart.find(item => item.id === id);
  if (existing) {
    if (existing.quantity >= medicine.stock) {
      return showToast(`Only ${medicine.stock} units available in stock`, "warning");
    }
    existing.quantity++;
  } else {
    cart.push({
      id: medicine.id,
      name: medicine.name,
      price: medicine.price,
      mrp: medicine.mrp,
      pack_size: medicine.pack_size,
      rx_required: medicine.rx_required,
      stock: medicine.stock,
      quantity: 1
    });
  }

  saveCart();
  updateCart();
  applyFilters();
  showToast(`${medicine.name} added to cart`, "success");
  document.getElementById("cart-sidebar").classList.add("open");
  document.getElementById("cart-overlay").classList.add("open");
  if (typeof fetchAISuggestions === "function") {
    fetchAISuggestions(medicine.id);
  }
}

function saveCart() {
  localStorage.setItem("quickmeds-cart", JSON.stringify(cart));
}

function updateCart() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const countEl = document.getElementById("cart-count");
  if (countEl) countEl.innerText = count;

  const cartItems = document.getElementById("cart-items");
  if (!cartItems) return;

  if (cart.length === 0) {
    cartItems.innerHTML = `
      <div class="empty-cart">
        🛒
        <p>Your cart is empty</p>
        <small>Add medicines to continue</small>
      </div>
    `;
  } else {
    cartItems.innerHTML = cart.map(item => `
      <div class="cart-item">
        <div>
          <b>${item.name} ${item.rx_required ? '<span class="rx-mini">Rx</span>' : ''}</b>
          <small>${item.pack_size || ''} · ₹${item.price} each</small>
        </div>
        <div class="quantity">
          <button onclick="changeQuantity(${item.id}, -1)">−</button>
          <span>${item.quantity}</span>
          <button onclick="changeQuantity(${item.id}, 1)">+</button>
        </div>
        <strong>₹${(item.price * item.quantity).toFixed(0)}</strong>
      </div>
    `).join("");
  }

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const freeAbove = Number(storeConfig.free_delivery_above || 299);
  const baseFee = Number(storeConfig.delivery_fee || 29);
  const deliveryFee = subtotal === 0 ? 0 : (freeAbove > 0 && subtotal >= freeAbove ? 0 : baseFee);
  const total = subtotal + deliveryFee;

  const banner = document.getElementById("free-delivery-banner");
  if (banner) {
    if (subtotal === 0) {
      banner.innerHTML = `Free delivery on orders above ₹${freeAbove}`;
    } else if (deliveryFee === 0) {
      banner.innerHTML = `🎉 You unlocked <b>FREE delivery!</b>`;
      banner.classList.add("unlocked");
    } else {
      banner.innerHTML = `Add <b>₹${Math.ceil(freeAbove - subtotal)}</b> more for FREE delivery`;
      banner.classList.remove("unlocked");
    }
  }

  document.getElementById("subtotal").innerText = subtotal.toFixed(0);
  document.getElementById("delivery-charge").innerText = deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`;
  document.getElementById("total").innerText = total.toFixed(0);
}

function changeQuantity(id, change) {
  const item = cart.find(item => item.id === id);
  if (!item) return;
  const med = medicines.find(m => m.id === id);
  const maxStock = med ? med.stock : item.stock || 20;

  if (change > 0 && item.quantity >= maxStock) {
    return showToast(`Max available stock (${maxStock}) reached`, "warning");
  }
  item.quantity += change;
  if (item.quantity <= 0) {
    cart = cart.filter(i => i.id !== id);
  }
  saveCart();
  updateCart();
  applyFilters();
}

function toggleCart() {
  document.getElementById("cart-sidebar").classList.toggle("open");
  document.getElementById("cart-overlay").classList.toggle("open");
}

function filterCategory(category, el) {
  activeCategory = category;
  document.querySelectorAll(".cat").forEach(c => c.classList.remove("active"));
  if (el) el.classList.add("active");
  applyFilters();
}

function applyFilters() {
  const query = (document.getElementById("searchInput")?.value || "").toLowerCase().trim();
  const sort = document.getElementById("sortSelect")?.value || "default";
  const inStockOnly = document.getElementById("inStockOnly")?.checked || false;

  let list = medicines.filter(m => {
    const matchCat = activeCategory === "All" || m.category === activeCategory;
    const matchQuery = !query ||
      m.name.toLowerCase().includes(query) ||
      (m.brand || "").toLowerCase().includes(query) ||
      (m.category || "").toLowerCase().includes(query) ||
      (m.uses || "").toLowerCase().includes(query);
    const matchStock = !inStockOnly || m.stock > 0;
    return matchCat && matchQuery && matchStock;
  });

  if (sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
  else if (sort === "discount") {
    list = [...list].sort((a, b) => ((b.mrp - b.price) / (b.mrp || 1)) - ((a.mrp - a.price) / (a.mrp || 1)));
  }

  renderProducts(list);
}

document.getElementById("searchInput")?.addEventListener("input", applyFilters);

function openSOS() {
  document.getElementById("sos-modal").classList.remove("hidden");
}

function closeSOS() {
  document.getElementById("sos-modal").classList.add("hidden");
}

updateCart();
