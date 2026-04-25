const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, trim: true, default: "Krishna" },
    audience: { type: String, trim: true, default: "Unisex" },
    category: { type: String, trim: true, default: "General" },
    description: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 1 },
    sizes: [{ type: Number }],
    tags: [{ type: String, trim: true }],
    stock: { type: Number, required: true, min: 0, default: 0 },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true, id: false }
);

module.exports = mongoose.model("Product", productSchema);
