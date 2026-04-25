const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const User = require("./models/User");
const Product = require("./models/Product");
const Order = require("./models/Order");
const seedProducts = require("./seeds/products");

const app = express();
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");
const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/krishna-footwear";
const JWT_SECRET = process.env.JWT_SECRET || "change_this_jwt_secret";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

const ADMIN_NAME = process.env.ADMIN_NAME || "Krishna Admin";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@krishnafootwear.com").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

const ALLOWED_ORDER_STATUSES = [
  "awaiting_payment",
  "processing",
  "shipped",
  "delivered",
  "cancelled"
];
const ALLOWED_PAYMENT_METHODS = ["PayPal", "Demo Card"];

const CLIENT_URLS = (process.env.CLIENT_URLS || "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

function makeId(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString("hex")}`;
}

function toCurrency(value) {
  return Math.round(Number(value) || 0);
}

function sanitizeProduct(input, existingId) {
  const sizes = Array.isArray(input.sizes)
    ? input.sizes
        .map((size) => Number(size))
        .filter((size) => Number.isFinite(size) && size > 0)
    : [];
  const tags = Array.isArray(input.tags)
    ? [...new Set(input.tags.map((tag) => String(tag || "").trim()).filter(Boolean))]
    : [];

  return {
    id: existingId || String(input.id || "").trim() || makeId("prd"),
    name: String(input.name || "").trim(),
    brand: String(input.brand || "Krishna").trim(),
    audience: String(input.audience || "Unisex").trim(),
    category: String(input.category || "General").trim(),
    description: String(input.description || "").trim(),
    image: String(input.image || "").trim(),
    price: toCurrency(input.price),
    sizes,
    tags,
    stock: Math.max(0, Math.floor(Number(input.stock) || 0)),
    featured: Boolean(input.featured)
  };
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      isAdmin: user.isAdmin
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function extractToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

async function authRequired(req, res, next) {
  const token = extractToken(req);

  if (!token) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub);

    if (!user) {
      return res.status(401).json({ message: "Invalid token." });
    }

    req.user = user;
    req.tokenPayload = payload;
    return next();
  } catch (_error) {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
}

function adminRequired(req, res, next) {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: "Admin access required." });
  }

  return next();
}

function corsOptions() {
  if (!CLIENT_URLS.length) {
    return { origin: true, credentials: true };
  }

  return {
    origin(origin, callback) {
      if (!origin || CLIENT_URLS.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true
  };
}

async function ensureSeedData() {
  if (seedProducts.length) {
    const result = await Product.bulkWrite(
      seedProducts.map((product) => ({
        updateOne: {
          filter: { id: product.id },
          update: { $set: sanitizeProduct(product, product.id) },
          upsert: true
        }
      }))
    );

    const syncedCount = (result.upsertedCount || 0) + (result.modifiedCount || 0);
    if (syncedCount) {
      console.log(
        `Seed catalog synced. Added ${result.upsertedCount || 0}, updated ${result.modifiedCount || 0}.`
      );
    }
  }

  const existingAdmin = await User.findOne({ email: ADMIN_EMAIL });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
    await User.create({
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      passwordHash,
      isAdmin: true
    });
    console.log(`Admin user seeded: ${ADMIN_EMAIL}`);
  }
}

app.use(cors(corsOptions()));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(FRONTEND_DIR));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", app: "Krishna Footwear Pro API", timestamp: new Date().toISOString() });
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const phone = String(req.body?.phone || "").trim();
    const address = String(req.body?.address || "").trim();

    if (!name || !email || !password) {
      return res.status(400).json({ message: "name, email, and password are required." });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters." });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ message: "Email already registered." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash, phone, address, isAdmin: false });

    const token = signToken(user);

    return res.status(201).json({
      message: "Signup successful.",
      token,
      user: user.toSafeObject()
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to signup.", error: error.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({ message: "email and password are required." });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ message: "Invalid credentials." });
    }

    const token = signToken(user);

    return res.json({
      message: "Login successful.",
      token,
      user: user.toSafeObject()
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to login.", error: error.message });
  }
});

app.get("/api/auth/me", authRequired, (req, res) => {
  res.json({ user: req.user.toSafeObject() });
});

app.patch("/api/auth/me", authRequired, async (req, res) => {
  try {
    const updates = {
      name: String(req.body?.name ?? req.user.name).trim(),
      phone: String(req.body?.phone ?? req.user.phone).trim(),
      address: String(req.body?.address ?? req.user.address).trim()
    };

    req.user.name = updates.name || req.user.name;
    req.user.phone = updates.phone;
    req.user.address = updates.address;
    await req.user.save();

    res.json({ message: "Profile updated.", user: req.user.toSafeObject() });
  } catch (error) {
    res.status(500).json({ message: "Failed to update profile.", error: error.message });
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const query = req.query.featured === "true" ? { featured: true } : {};
    const products = await Product.find(query).sort({ createdAt: -1 });
    res.json({ count: products.length, products });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch products.", error: error.message });
  }
});

app.get("/api/products/:id", async (req, res) => {
  try {
    const product = await Product.findOne({ id: req.params.id });
    if (!product) {
      return res.status(404).json({ message: "Product not found." });
    }

    return res.json(product);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch product.", error: error.message });
  }
});

app.post("/api/orders", authRequired, async (req, res) => {
  try {
    const { customer, items, paymentMethod } = req.body || {};
    const normalizedPaymentMethod = ALLOWED_PAYMENT_METHODS.includes(String(paymentMethod || "").trim())
      ? String(paymentMethod).trim()
      : "PayPal";

    if (!customer || !customer.name || !customer.phone || !customer.address) {
      return res.status(400).json({ message: "Customer name, phone, and address are required." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "At least one item is required." });
    }

    const orderItems = [];
    let subtotal = 0;

    for (const item of items) {
      const product = await Product.findOne({ id: item.productId });

      if (!product) {
        return res.status(400).json({ message: `Product '${item.productId}' not found.` });
      }

      const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
      if (product.stock < quantity) {
        return res.status(400).json({ message: `Only ${product.stock} stock available for ${product.name}.` });
      }

      product.stock -= quantity;
      await product.save();

      const lineTotal = product.price * quantity;
      subtotal += lineTotal;

      orderItems.push({
        productId: product.id,
        name: product.name,
        price: product.price,
        quantity,
        size: item.size || null,
        lineTotal
      });
    }

    const shipping = subtotal >= 2000 ? 0 : 99;

    const order = await Order.create({
      id: makeId("ord"),
      userId: req.user._id,
      customer: {
        name: String(customer.name).trim(),
        email: String(customer.email || req.user.email || "").trim(),
        phone: String(customer.phone).trim(),
        address: String(customer.address).trim()
      },
      items: orderItems,
      subtotal,
      shipping,
      totalAmount: subtotal + shipping,
      paymentMethod: normalizedPaymentMethod,
      paymentStatus: "pending",
      paymentId: null,
      orderStatus: "awaiting_payment",
      paidAt: null
    });

    return res.status(201).json({ message: "Order created", order });
  } catch (error) {
    return res.status(500).json({ message: "Failed to create order.", error: error.message });
  }
});

app.get("/api/orders/:id", authRequired, async (req, res) => {
  try {
    const order = await Order.findOne({ id: req.params.id });

    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    const owner = order.userId?.toString() === req.user._id.toString();
    if (!owner && !req.user.isAdmin) {
      return res.status(403).json({ message: "Access denied for this order." });
    }

    return res.json(order);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch order.", error: error.message });
  }
});

app.get("/api/my/orders", authRequired, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user._id }).sort({ createdAt: -1 });
    return res.json({ orders });
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch orders.", error: error.message });
  }
});

app.post("/api/payments/mock/complete", authRequired, async (req, res) => {
  try {
    const orderId = String(req.body?.orderId || "");
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required." });
    }

    const order = await Order.findOne({ id: orderId });
    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    const owner = order.userId?.toString() === req.user._id.toString();
    if (!owner && !req.user.isAdmin) {
      return res.status(403).json({ message: "Access denied for this order." });
    }

    const requestedPaymentMethod = ALLOWED_PAYMENT_METHODS.includes(String(req.body?.paymentMethod || "").trim())
      ? String(req.body.paymentMethod).trim()
      : order.paymentMethod || "PayPal";

    if (order.paymentStatus !== "paid") {
      order.paymentMethod = requestedPaymentMethod;
      order.paymentStatus = "paid";
      order.paymentId = makeId(requestedPaymentMethod === "PayPal" ? "paypal" : "card");
      order.orderStatus = "processing";
      order.paidAt = new Date();
      await order.save();
    }

    return res.json({
      message: "Payment successful.",
      success: true,
      paymentId: order.paymentId,
      redirectUrl: `/success.html?orderId=${order.id}&paymentId=${order.paymentId}&method=${encodeURIComponent(order.paymentMethod)}`
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to process payment.", error: error.message });
  }
});

app.get("/api/admin/dashboard", authRequired, adminRequired, async (_req, res) => {
  try {
    const [products, orders, paidOrders, paidStats] = await Promise.all([
      Product.countDocuments(),
      Order.countDocuments(),
      Order.countDocuments({ paymentStatus: "paid" }),
      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, totalSales: { $sum: "$totalAmount" } } }
      ])
    ]);

    res.json({
      metrics: {
        products,
        orders,
        paidOrders,
        totalSales: paidStats[0]?.totalSales || 0
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load dashboard.", error: error.message });
  }
});

app.get("/api/admin/products", authRequired, adminRequired, async (_req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json({ products });
  } catch (error) {
    res.status(500).json({ message: "Failed to load products.", error: error.message });
  }
});

app.post("/api/admin/products", authRequired, adminRequired, async (req, res) => {
  try {
    const payload = sanitizeProduct(req.body || {});

    if (!payload.name || !payload.description || !payload.image || payload.price <= 0) {
      return res.status(400).json({
        message: "name, description, image, and valid price are required."
      });
    }

    const exists = await Product.findOne({ id: payload.id });
    if (exists) {
      payload.id = makeId("prd");
    }

    const product = await Product.create(payload);
    return res.status(201).json({ message: "Product created.", product });
  } catch (error) {
    return res.status(500).json({ message: "Failed to create product.", error: error.message });
  }
});

app.put("/api/admin/products/:id", authRequired, adminRequired, async (req, res) => {
  try {
    const existing = await Product.findOne({ id: req.params.id });
    if (!existing) {
      return res.status(404).json({ message: "Product not found." });
    }

    const payload = sanitizeProduct(req.body || {}, existing.id);
    Object.assign(existing, payload);
    await existing.save();

    return res.json({ message: "Product updated.", product: existing });
  } catch (error) {
    return res.status(500).json({ message: "Failed to update product.", error: error.message });
  }
});

app.delete("/api/admin/products/:id", authRequired, adminRequired, async (req, res) => {
  try {
    const deleted = await Product.findOneAndDelete({ id: req.params.id });
    if (!deleted) {
      return res.status(404).json({ message: "Product not found." });
    }

    return res.json({ message: "Product deleted." });
  } catch (error) {
    return res.status(500).json({ message: "Failed to delete product.", error: error.message });
  }
});

app.get("/api/admin/orders", authRequired, adminRequired, async (_req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    return res.json({ orders });
  } catch (error) {
    return res.status(500).json({ message: "Failed to load orders.", error: error.message });
  }
});

app.patch("/api/admin/orders/:id/status", authRequired, adminRequired, async (req, res) => {
  try {
    const orderStatus = String(req.body?.orderStatus || "");

    if (!ALLOWED_ORDER_STATUSES.includes(orderStatus)) {
      return res.status(400).json({ message: "Invalid orderStatus." });
    }

    const order = await Order.findOne({ id: req.params.id });
    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }

    order.orderStatus = orderStatus;
    await order.save();

    return res.json({ message: "Order status updated.", order });
  } catch (error) {
    return res.status(500).json({ message: "Failed to update order status.", error: error.message });
  }
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "admin.html"));
});

app.get("/success", (_req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "success.html"));
});

app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  return res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Unexpected server error." });
});

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("MongoDB connected.");
    await ensureSeedData();

    app.listen(PORT, () => {
      console.log(`Krishna Footwear Pro API running on http://localhost:${PORT}`);
      console.log(`Admin login email: ${ADMIN_EMAIL}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
