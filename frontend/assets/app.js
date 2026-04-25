const productsGrid = document.getElementById("productsGrid");
const template = document.getElementById("productCardTemplate");
const cartItemsEl = document.getElementById("cartItems");
const subtotalEl = document.getElementById("subtotalAmount");
const shippingEl = document.getElementById("shippingAmount");
const totalEl = document.getElementById("totalAmount");
const checkoutForm = document.getElementById("checkoutForm");
const checkoutMessage = document.getElementById("checkoutMessage");
const ordersPanel = document.getElementById("ordersPanel");
const myOrdersEl = document.getElementById("myOrders");
const productSearchInput = document.getElementById("productSearch");
const categoryFiltersEl = document.getElementById("categoryFilters");
const catalogSummaryEl = document.getElementById("catalogSummary");
const paymentMethodSelect = document.getElementById("paymentMethod");
const paymentMethodHint = document.getElementById("paymentMethodHint");
const checkoutSubmitBtn = document.getElementById("checkoutSubmitBtn");
const API_BASE_URL = String(window.KRISHNA_CONFIG?.apiBaseUrl || "").replace(/\/+$/, "");

const authGuest = document.getElementById("authGuest");
const authUser = document.getElementById("authUser");
const authMessage = document.getElementById("authMessage");
const showLoginBtn = document.getElementById("showLogin");
const showSignupBtn = document.getElementById("showSignup");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");
const logoutBtn = document.getElementById("logoutBtn");
const accountName = document.getElementById("accountName");
const accountEmail = document.getElementById("accountEmail");
const userWelcome = document.getElementById("userWelcome");

const TOKEN_KEY = "krishna_user_token";
let token = localStorage.getItem(TOKEN_KEY) || "";
let currentUser = null;
let products = [];
let activeCategory = "All";
let searchTerm = "";
const cart = [];

function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

function currency(amount) {
  return `INR ${Number(amount || 0).toLocaleString("en-IN")}`;
}

function showMessage(el, text, isError = false) {
  el.textContent = text;
  el.style.color = isError ? "var(--danger)" : "var(--success)";
}

function headers(withAuth = false) {
  const common = { "Content-Type": "application/json" };
  if (withAuth && token) {
    common.Authorization = `Bearer ${token}`;
  }

  return common;
}

function getShipping(subtotal) {
  return subtotal >= 2000 ? 0 : 99;
}

function getSubtotal() {
  return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function updateTotals() {
  const subtotal = getSubtotal();
  const shipping = getShipping(subtotal);
  subtotalEl.textContent = currency(subtotal);
  shippingEl.textContent = currency(shipping);
  totalEl.textContent = currency(subtotal + shipping);
}

function renderCart() {
  if (!cart.length) {
    cartItemsEl.innerHTML = "<p class='hint'>Cart is empty.</p>";
    updateTotals();
    return;
  }

  cartItemsEl.innerHTML = cart
    .map(
      (item, index) => `
      <article class="cart-item">
        <strong>${item.name}</strong>
        <p>Size ${item.size || "-"} | Qty ${item.quantity}</p>
        <p>${currency(item.price * item.quantity)}</p>
        <button class="btn" onclick="removeFromCart(${index})">Remove</button>
      </article>
    `
    )
    .join("");

  updateTotals();
}

window.removeFromCart = function removeFromCart(index) {
  cart.splice(index, 1);
  renderCart();
};

function addToCart(product, size) {
  const existing = cart.find((item) => item.productId === product.id && item.size === size);

  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
      size
    });
  }

  renderCart();
  showMessage(checkoutMessage, `${product.name} added to cart.`);
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function getCategories() {
  return [...new Set(products.map((product) => product.category).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
}

function getFilteredProducts() {
  const normalizedSearch = normalizeText(searchTerm);

  return products.filter((product) => {
    const matchesCategory = activeCategory === "All" || product.category === activeCategory;
    const tags = Array.isArray(product.tags) ? product.tags.join(" ") : "";
    const haystack = normalizeText(
      `${product.name} ${product.brand} ${product.audience} ${product.category} ${tags} ${product.description}`
    );
    const matchesSearch = !normalizedSearch || haystack.includes(normalizedSearch);

    return matchesCategory && matchesSearch;
  });
}

function updateCatalogSummary(filteredCount) {
  const totalCount = products.length;

  if (!totalCount) {
    catalogSummaryEl.textContent = "Browse the full Krishna collection.";
    return;
  }

  const categoryText = activeCategory === "All" ? "all categories" : activeCategory;
  const searchText = searchTerm ? ` for "${searchTerm}"` : "";
  catalogSummaryEl.textContent = `Showing ${filteredCount} of ${totalCount} styles in ${categoryText}${searchText}.`;
}

function renderCategoryFilters() {
  categoryFiltersEl.innerHTML = "";

  const categoryCounts = products.reduce((counts, product) => {
    const key = product.category || "General";
    counts.set(key, (counts.get(key) || 0) + 1);
    return counts;
  }, new Map());

  const categories = ["All", ...getCategories()];

  for (const category of categories) {
    const button = document.createElement("button");
    const count = category === "All" ? products.length : categoryCounts.get(category) || 0;

    button.type = "button";
    button.className = `chip ${category === activeCategory ? "chip--active" : ""}`;
    button.textContent = `${category} (${count})`;
    button.addEventListener("click", () => {
      activeCategory = category;
      renderCategoryFilters();
      renderProducts();
    });

    categoryFiltersEl.appendChild(button);
  }
}

function renderProducts() {
  const filteredProducts = getFilteredProducts();
  productsGrid.innerHTML = "";
  updateCatalogSummary(filteredProducts.length);

  if (!filteredProducts.length) {
    productsGrid.innerHTML = `
      <article class="empty-state">
        <h3>No matching footwear found</h3>
        <p>Try a different category or search term to discover more styles.</p>
      </article>
    `;
    return;
  }

  for (const product of filteredProducts) {
    const node = template.content.cloneNode(true);
    const metaLabel = [
      product.audience,
      product.category,
      product.brand,
      product.featured ? "Featured" : ""
    ]
      .filter(Boolean)
      .join(" | ");

    node.querySelector(".card__image").src = product.image;
    node.querySelector(".card__image").alt = product.name;
    node.querySelector(".card__meta").textContent = metaLabel;
    node.querySelector(".card__title").textContent = product.name;
    node.querySelector(".card__desc").textContent = product.description;
    node.querySelector(".card__price").textContent = currency(product.price);
    node.querySelector(".card__stock").textContent = `${product.stock} left`;

    const sizeSelect = node.querySelector(".size-select");
    const sizes = Array.isArray(product.sizes) && product.sizes.length ? product.sizes : ["Free"];
    for (const size of sizes) {
      const opt = document.createElement("option");
      opt.value = size;
      opt.textContent = `Size ${size}`;
      sizeSelect.appendChild(opt);
    }

    node.querySelector(".add-btn").addEventListener("click", () => {
      addToCart(product, sizeSelect.value);
    });

    productsGrid.appendChild(node);
  }
}

async function fetchProducts() {
  showMessage(checkoutMessage, "Loading products...");

  try {
    const response = await fetch(apiUrl("/api/products"));
    if (!response.ok) {
      throw new Error("Unable to fetch products.");
    }

    const data = await response.json();
    products = data.products || [];

    if (activeCategory !== "All" && !products.some((product) => product.category === activeCategory)) {
      activeCategory = "All";
    }

    renderCategoryFilters();
    renderProducts();
    showMessage(checkoutMessage, "Products loaded.");
  } catch (error) {
    showMessage(checkoutMessage, error.message, true);
  }
}

function syncPaymentMethodUI() {
  const paymentMethod = paymentMethodSelect?.value || "PayPal";

  if (paymentMethodHint) {
    paymentMethodHint.textContent =
      paymentMethod === "PayPal"
        ? "PayPal runs in a virtual demo mode for safe testing."
        : "Demo Card uses an instant virtual payment confirmation flow.";
  }

  if (checkoutSubmitBtn) {
    checkoutSubmitBtn.textContent =
      paymentMethod === "PayPal" ? "Pay with PayPal" : "Pay with Demo Card";
  }
}

function setAuthView(isLoggedIn) {
  authGuest.classList.toggle("hidden", isLoggedIn);
  authUser.classList.toggle("hidden", !isLoggedIn);
  ordersPanel.classList.toggle("hidden", !isLoggedIn);

  if (isLoggedIn && currentUser) {
    accountName.textContent = currentUser.name;
    accountEmail.textContent = currentUser.email;
    userWelcome.textContent = currentUser.name;

    checkoutForm.elements.name.value = currentUser.name || "";
    checkoutForm.elements.email.value = currentUser.email || "";
    checkoutForm.elements.phone.value = currentUser.phone || "";
    checkoutForm.elements.address.value = currentUser.address || "";
  } else {
    accountName.textContent = "-";
    accountEmail.textContent = "-";
    userWelcome.textContent = "Guest";
    checkoutForm.reset();
    checkoutForm.elements.paymentMethod.value = "PayPal";
    myOrdersEl.innerHTML = "";
  }

  syncPaymentMethodUI();
}

function showLogin() {
  loginForm.classList.remove("hidden");
  signupForm.classList.add("hidden");
}

function showSignup() {
  signupForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
}

async function fetchMe() {
  if (!token) {
    currentUser = null;
    setAuthView(false);
    return;
  }

  try {
    const response = await fetch(apiUrl("/api/auth/me"), { headers: headers(true) });
    if (!response.ok) {
      throw new Error("Session expired");
    }

    const data = await response.json();
    currentUser = data.user;
    setAuthView(true);
    await fetchMyOrders();
  } catch (_error) {
    localStorage.removeItem(TOKEN_KEY);
    token = "";
    currentUser = null;
    setAuthView(false);
  }
}

async function fetchMyOrders() {
  if (!token) {
    return;
  }

  try {
    const response = await fetch(apiUrl("/api/my/orders"), { headers: headers(true) });
    if (!response.ok) {
      throw new Error("Unable to fetch orders.");
    }

    const data = await response.json();
    const orders = data.orders || [];

    if (!orders.length) {
      myOrdersEl.innerHTML = "<p class='hint'>No orders yet.</p>";
      return;
    }

    myOrdersEl.innerHTML = orders
      .map(
        (order) => `
        <article class="cart-item">
          <strong>${order.id}</strong>
          <p>${new Date(order.createdAt).toLocaleString("en-IN")}</p>
          <p>${currency(order.totalAmount)} | ${order.paymentMethod || "PayPal"} | ${order.paymentStatus} | ${order.orderStatus}</p>
        </article>
      `
      )
      .join("");
  } catch (error) {
    myOrdersEl.innerHTML = `<p class='hint'>${error.message}</p>`;
  }
}

async function handleLogin(event) {
  event.preventDefault();
  const formData = new FormData(loginForm);

  try {
    const response = await fetch(apiUrl("/api/auth/login"), {
      method: "POST",
      headers: headers(false),
      body: JSON.stringify({
        email: String(formData.get("email") || "").trim(),
        password: String(formData.get("password") || "")
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Login failed.");
    }

    token = data.token;
    currentUser = data.user;
    localStorage.setItem(TOKEN_KEY, token);
    loginForm.reset();
    showMessage(authMessage, "Login successful.");
    setAuthView(true);
    await fetchMyOrders();
  } catch (error) {
    showMessage(authMessage, error.message, true);
  }
}

async function handleSignup(event) {
  event.preventDefault();
  const formData = new FormData(signupForm);

  try {
    const response = await fetch(apiUrl("/api/auth/signup"), {
      method: "POST",
      headers: headers(false),
      body: JSON.stringify({
        name: String(formData.get("name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        password: String(formData.get("password") || ""),
        phone: String(formData.get("phone") || "").trim(),
        address: String(formData.get("address") || "").trim()
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Signup failed.");
    }

    token = data.token;
    currentUser = data.user;
    localStorage.setItem(TOKEN_KEY, token);
    signupForm.reset();
    showMessage(authMessage, "Account created and logged in.");
    setAuthView(true);
    await fetchMyOrders();
  } catch (error) {
    showMessage(authMessage, error.message, true);
  }
}

function handleLogout() {
  localStorage.removeItem(TOKEN_KEY);
  token = "";
  currentUser = null;
  cart.length = 0;
  renderCart();
  setAuthView(false);
  showMessage(authMessage, "Logged out.");
}

async function handleCheckout(event) {
  event.preventDefault();

  if (!token || !currentUser) {
    showMessage(checkoutMessage, "Login or signup is required before checkout.", true);
    return;
  }

  if (!cart.length) {
    showMessage(checkoutMessage, "Add items to cart first.", true);
    return;
  }

  const formData = new FormData(checkoutForm);
  const paymentMethod = String(formData.get("paymentMethod") || "PayPal").trim();
  const customer = {
    name: String(formData.get("name") || "").trim(),
    email: String(formData.get("email") || "").trim(),
    phone: String(formData.get("phone") || "").trim(),
    address: String(formData.get("address") || "").trim()
  };

  if (!customer.name || !customer.email || !customer.phone || !customer.address) {
    showMessage(checkoutMessage, "All checkout fields are required.", true);
    return;
  }

  showMessage(
    checkoutMessage,
    paymentMethod === "PayPal" ? "Opening virtual PayPal checkout..." : "Processing demo card payment..."
  );

  try {
    const orderResponse = await fetch(apiUrl("/api/orders"), {
      method: "POST",
      headers: headers(true),
      body: JSON.stringify({
        customer,
        items: cart,
        paymentMethod
      })
    });

    const orderData = await orderResponse.json();
    if (!orderResponse.ok) {
      throw new Error(orderData.message || "Failed to create order.");
    }

    const paymentResponse = await fetch(apiUrl("/api/payments/mock/complete"), {
      method: "POST",
      headers: headers(true),
      body: JSON.stringify({
        orderId: orderData.order.id,
        paymentMethod
      })
    });

    const paymentData = await paymentResponse.json();

    if (!paymentResponse.ok || !paymentData.success) {
      throw new Error(paymentData.message || "Payment failed.");
    }

    cart.length = 0;
    renderCart();
    showMessage(checkoutMessage, `${paymentMethod} payment successful! Redirecting...`);
    await fetchMyOrders();

    window.location.href = paymentData.redirectUrl;
  } catch (error) {
    showMessage(checkoutMessage, error.message, true);
  }
}

showLoginBtn.addEventListener("click", showLogin);
showSignupBtn.addEventListener("click", showSignup);
loginForm.addEventListener("submit", handleLogin);
signupForm.addEventListener("submit", handleSignup);
logoutBtn.addEventListener("click", handleLogout);
checkoutForm.addEventListener("submit", handleCheckout);
paymentMethodSelect.addEventListener("change", syncPaymentMethodUI);
const syncSearchTerm = (event) => {
  searchTerm = String(event.target.value || "").trim();
  renderProducts();
};

productSearchInput.addEventListener("input", syncSearchTerm);
productSearchInput.addEventListener("search", syncSearchTerm);

fetchProducts();
renderCart();
showLogin();
syncPaymentMethodUI();
fetchMe();
