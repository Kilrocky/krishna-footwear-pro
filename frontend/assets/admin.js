const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const productForm = document.getElementById("productForm");
const clearProductFormBtn = document.getElementById("clearProductForm");
const productMessage = document.getElementById("productMessage");
const orderMessage = document.getElementById("orderMessage");
const productsTable = document.getElementById("productsTable");
const ordersTable = document.getElementById("ordersTable");
const statsPanel = document.getElementById("statsPanel");
const refreshOrdersBtn = document.getElementById("refreshOrdersBtn");
const logoutBtn = document.getElementById("logoutBtn");
const API_BASE_URL = String(window.KRISHNA_CONFIG?.apiBaseUrl || "").replace(/\/+$/, "");

const TOKEN_KEY = "krishna_admin_token";
let adminToken = localStorage.getItem(TOKEN_KEY) || "";
let productCache = [];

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

function setAuthState(isLoggedIn) {
  loginPanel.classList.toggle("hidden", isLoggedIn);
  dashboard.classList.toggle("hidden", !isLoggedIn);
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${adminToken}`
  };
}

function clearProductForm() {
  productForm.reset();
  productForm.elements.id.value = "";
}

function productRow(product) {
  return `
    <tr>
      <td>${product.name}</td>
      <td>${product.category}</td>
      <td>${currency(product.price)}</td>
      <td>${product.stock}</td>
      <td>${(product.sizes || []).join(", ")}</td>
      <td>
        <div class="row-actions">
          <button class="btn" onclick="editProduct('${product.id}')">Edit</button>
          <button class="btn" onclick="deleteProduct('${product.id}')">Delete</button>
        </div>
      </td>
    </tr>
  `;
}

function orderRow(order) {
  return `
    <tr>
      <td>${order.id}</td>
      <td>${order.customer?.name || "-"}</td>
      <td>${order.customer?.phone || "-"}</td>
      <td>${currency(order.totalAmount)}</td>
      <td>${order.paymentStatus}</td>
      <td>
        <select onchange="updateOrderStatus('${order.id}', this.value)">
          ${["awaiting_payment", "processing", "shipped", "delivered", "cancelled"]
            .map(
              (status) =>
                `<option value="${status}" ${status === order.orderStatus ? "selected" : ""}>${status}</option>`
            )
            .join("")}
        </select>
      </td>
    </tr>
  `;
}

async function ensureAdminSession() {
  if (!adminToken) {
    setAuthState(false);
    return false;
  }

  try {
    const response = await fetch(apiUrl("/api/auth/me"), { headers: authHeaders() });
    if (!response.ok) {
      throw new Error("Session expired.");
    }

    const data = await response.json();
    if (!data.user?.isAdmin) {
      throw new Error("This account does not have admin access.");
    }

    return true;
  } catch (_error) {
    localStorage.removeItem(TOKEN_KEY);
    adminToken = "";
    setAuthState(false);
    return false;
  }
}

async function loadDashboardStats() {
  const response = await fetch(apiUrl("/api/admin/dashboard"), {
    headers: authHeaders()
  });

  if (!response.ok) {
    throw new Error("Failed to load dashboard stats.");
  }

  const data = await response.json();
  const metrics = data.metrics || {};

  statsPanel.innerHTML = `
    <h2>Overview</h2>
    <div class="stats-grid">
      <article class="stat-box"><p>Products</p><strong>${metrics.products || 0}</strong></article>
      <article class="stat-box"><p>Orders</p><strong>${metrics.orders || 0}</strong></article>
      <article class="stat-box"><p>Paid Orders</p><strong>${metrics.paidOrders || 0}</strong></article>
      <article class="stat-box"><p>Total Sales</p><strong>${currency(metrics.totalSales || 0)}</strong></article>
    </div>
  `;
}

async function loadProducts() {
  const response = await fetch(apiUrl("/api/admin/products"), {
    headers: authHeaders()
  });

  if (!response.ok) {
    throw new Error("Failed to load products.");
  }

  const data = await response.json();
  productCache = data.products || [];

  productsTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Category</th>
          <th>Price</th>
          <th>Stock</th>
          <th>Sizes</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        ${productCache.map(productRow).join("")}
      </tbody>
    </table>
  `;
}

async function loadOrders() {
  const response = await fetch(apiUrl("/api/admin/orders"), {
    headers: authHeaders()
  });

  if (!response.ok) {
    throw new Error("Failed to load orders.");
  }

  const data = await response.json();
  const orders = data.orders || [];

  ordersTable.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Order ID</th>
          <th>Customer</th>
          <th>Phone</th>
          <th>Total</th>
          <th>Payment</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${orders.map(orderRow).join("")}
      </tbody>
    </table>
  `;
}

window.editProduct = function editProduct(id) {
  const product = productCache.find((item) => item.id === id);
  if (!product) return;

  productForm.elements.id.value = product.id;
  productForm.elements.name.value = product.name;
  productForm.elements.category.value = product.category;
  productForm.elements.price.value = product.price;
  productForm.elements.stock.value = product.stock;
  productForm.elements.sizes.value = (product.sizes || []).join(",");
  productForm.elements.image.value = product.image;
  productForm.elements.description.value = product.description;
  productForm.elements.featured.checked = Boolean(product.featured);

  showMessage(productMessage, `Editing ${product.name}`);
};

window.deleteProduct = async function deleteProduct(id) {
  if (!confirm("Delete this product?")) {
    return;
  }

  try {
    const response = await fetch(apiUrl(`/api/admin/products/${id}`), {
      method: "DELETE",
      headers: authHeaders()
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Delete failed.");
    }

    showMessage(productMessage, data.message || "Product deleted.");
    await refreshAll();
  } catch (error) {
    showMessage(productMessage, error.message, true);
  }
};

window.updateOrderStatus = async function updateOrderStatus(id, status) {
  try {
    const response = await fetch(apiUrl(`/api/admin/orders/${id}/status`), {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ orderStatus: status })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Failed to update order status.");
    }

    showMessage(orderMessage, `Order ${id} updated to ${status}.`);
    await loadDashboardStats();
  } catch (error) {
    showMessage(orderMessage, error.message, true);
  }
};

async function refreshAll() {
  await Promise.all([loadDashboardStats(), loadProducts(), loadOrders()]);
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(loginForm);
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "").trim();

  try {
    const response = await fetch(apiUrl("/api/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Login failed.");
    }

    if (!data.user?.isAdmin) {
      throw new Error("This account is not an admin account.");
    }

    adminToken = data.token;
    localStorage.setItem(TOKEN_KEY, adminToken);
    showMessage(loginMessage, "Login successful.");
    setAuthState(true);
    await refreshAll();
  } catch (error) {
    showMessage(loginMessage, error.message, true);
  }
});

productForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(productForm);
  const id = String(formData.get("id") || "").trim();

  const payload = {
    name: String(formData.get("name") || "").trim(),
    category: String(formData.get("category") || "").trim(),
    price: Number(formData.get("price") || 0),
    stock: Number(formData.get("stock") || 0),
    sizes: String(formData.get("sizes") || "")
      .split(",")
      .map((size) => Number(size.trim()))
      .filter((size) => Number.isFinite(size) && size > 0),
    image: String(formData.get("image") || "").trim(),
    description: String(formData.get("description") || "").trim(),
    featured: Boolean(formData.get("featured"))
  };

  try {
    const url = id ? apiUrl(`/api/admin/products/${id}`) : apiUrl("/api/admin/products");
    const method = id ? "PUT" : "POST";

    const response = await fetch(url, {
      method,
      headers: authHeaders(),
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "Failed to save product.");
    }

    showMessage(productMessage, data.message || "Product saved.");
    clearProductForm();
    await refreshAll();
  } catch (error) {
    showMessage(productMessage, error.message, true);
  }
});

clearProductFormBtn.addEventListener("click", clearProductForm);
refreshOrdersBtn.addEventListener("click", async () => {
  try {
    await loadOrders();
    showMessage(orderMessage, "Orders refreshed.");
  } catch (error) {
    showMessage(orderMessage, error.message, true);
  }
});

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  adminToken = "";
  setAuthState(false);
  clearProductForm();
  showMessage(loginMessage, "Logged out.");
});

(async function init() {
  const ok = await ensureAdminSession();
  if (!ok) {
    return;
  }

  setAuthState(true);

  try {
    await refreshAll();
  } catch (error) {
    showMessage(loginMessage, error.message, true);
    localStorage.removeItem(TOKEN_KEY);
    adminToken = "";
    setAuthState(false);
  }
})();
