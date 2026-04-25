# Krishna Footwear Pro

Full-stack e-commerce app with:
- Storefront frontend
- Backend REST API
- Admin dashboard
- MongoDB database
- JWT user authentication (signup/login)
- Demo payment success flow

## Features

- User signup/login with JWT (`/api/auth/signup`, `/api/auth/login`, `/api/auth/me`)
- Auth-protected checkout and user order history
- Admin-only dashboard/product/order management (role-based JWT)
- MongoDB persistence for users, products, and orders
- Demo payment endpoint that marks order as paid and redirects to success page

## Tech Stack

- Node.js + Express
- MongoDB + Mongoose
- JWT (`jsonwebtoken`) + password hashing (`bcryptjs`)
- Vanilla HTML/CSS/JS frontend

## Local Run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment:
   - Copy `backend/.env.example` to `backend/.env`
   - Set `MONGO_URI`, `JWT_SECRET`, and admin credentials
3. Start server:
   ```bash
   npm start
   ```
4. Open:
   - Store: `http://localhost:5000`
   - Admin: `http://localhost:5000/admin.html`

## Default Admin (seeded automatically)

- Email: `admin@krishnafootwear.com`
- Password: from `ADMIN_PASSWORD` in `.env`

## Deployment (Render + Vercel + MongoDB Atlas)

### 1) MongoDB Atlas

1. Create Atlas cluster.
2. Create database user.
3. Allow network access (`0.0.0.0/0` for quick start, then restrict later).
4. Get connection string and use it as `MONGO_URI`.

### 2) Deploy Backend on Render

1. Push this project to GitHub.
2. In Render, create new **Web Service** from the repo.
3. Render can auto-read `render.yaml` in project root.
4. Set env vars in Render:
   - `MONGO_URI`
   - `JWT_SECRET`
   - `ADMIN_PASSWORD`
   - `CLIENT_URLS` (your Vercel frontend URL)
5. Deploy and copy backend URL (example: `https://krishna-footwear-api.onrender.com`).

### 3) Deploy Frontend on Vercel

1. Import same repo into Vercel.
2. Set **Root Directory** to `frontend`.
3. In `frontend/vercel.json`, replace:
   - `https://YOUR_RENDER_BACKEND_URL.onrender.com`
   with your real Render backend URL.
4. Deploy.

### 4) Final CORS Check

- Make sure backend `CLIENT_URLS` contains your Vercel domain.
- Example:
  ```text
  https://your-store.vercel.app,http://localhost:5000
  ```

## Deploy Frontend On InfinityFree

InfinityFree supports PHP/MySQL hosting, but this project's backend is Node.js + MongoDB. That means:

- The `frontend` can be uploaded to InfinityFree.
- The `backend` cannot run on InfinityFree as-is.
- You must host the backend somewhere else, such as Render, Railway, or a VPS.

Steps:

1. Deploy the Node backend separately and copy its public URL.
2. Open [frontend/assets/config.js](/C:/Users/hp/Downloads/krishna-footwear-pro/frontend/assets/config.js) and set:
   ```js
   window.KRISHNA_CONFIG = {
     apiBaseUrl: "https://your-backend.example.com"
   };
   ```
3. Add your InfinityFree site URL to `CLIENT_URLS` in `backend/.env`.
4. Upload the contents of the `frontend` folder to your InfinityFree `htdocs` directory.
5. Open your InfinityFree domain and test store, admin, signup/login, and checkout flows.

If you want the entire app hosted only on InfinityFree, the backend would need to be rewritten from Node/MongoDB to PHP/MySQL.

## Important Files

- Backend API: `backend/server.js`
- Models: `backend/models/User.js`, `backend/models/Product.js`, `backend/models/Order.js`
- Seed products: `backend/seeds/products.js`
- Storefront: `frontend/index.html`, `frontend/assets/app.js`
- Admin: `frontend/admin.html`, `frontend/assets/admin.js`
- Success page: `frontend/success.html`, `frontend/assets/success.js`
- Render config: `render.yaml`
- Vercel config: `frontend/vercel.json`

## Notes

- Existing checkout now requires user login/signup.
- Payment flow is demo-mode but fully functional end-to-end.
- For real payments, plug Razorpay/Stripe into `/api/payments/*`.
