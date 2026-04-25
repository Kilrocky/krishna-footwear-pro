const orderIdText = document.getElementById("orderIdText");
const paymentIdText = document.getElementById("paymentIdText");
const paymentMethodText = document.getElementById("paymentMethodText");
const statusText = document.getElementById("statusText");
const amountText = document.getElementById("amountText");
const paymentMethodNote = document.getElementById("paymentMethodNote");

const USER_TOKEN_KEY = "krishna_user_token";
const ADMIN_TOKEN_KEY = "krishna_admin_token";
const API_BASE_URL = String(window.KRISHNA_CONFIG?.apiBaseUrl || "").replace(/\/+$/, "");

function apiUrl(path) {
  return `${API_BASE_URL}${path}`;
}

function currency(amount) {
  return `INR ${Number(amount || 0).toLocaleString("en-IN")}`;
}

function authHeaders() {
  const userToken = localStorage.getItem(USER_TOKEN_KEY) || "";
  const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY) || "";
  const token = userToken || adminToken;

  if (!token) {
    return {};
  }

  return { Authorization: `Bearer ${token}` };
}

async function loadOrder(orderId) {
  const response = await fetch(apiUrl(`/api/orders/${orderId}`), {
    headers: authHeaders()
  });

  if (!response.ok) {
    throw new Error("Unable to fetch order details.");
  }

  return response.json();
}

(async function init() {
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get("orderId") || "-";
  const paymentId = params.get("paymentId") || "-";
  const paymentMethod = params.get("method") || "-";

  orderIdText.textContent = orderId;
  paymentIdText.textContent = paymentId;
  paymentMethodText.textContent = paymentMethod;

  if (orderId === "-") {
    statusText.textContent = "Unknown";
    amountText.textContent = "INR 0";
    return;
  }

  try {
    const order = await loadOrder(orderId);
    const resolvedPaymentMethod = order.paymentMethod || paymentMethod || "-";

    paymentMethodText.textContent = resolvedPaymentMethod;
    statusText.textContent = `${order.orderStatus} (${order.paymentStatus})`;
    amountText.textContent = currency(order.totalAmount);
    paymentMethodNote.textContent =
      resolvedPaymentMethod === "PayPal"
        ? "PayPal was processed through the virtual demo gateway."
        : "Demo Card was processed through the instant mock gateway.";
  } catch (_error) {
    statusText.textContent = "Unavailable";
    amountText.textContent = "-";
  }
})();
