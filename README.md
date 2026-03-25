# Wallshoppe Label Generator

A Next.js web app that generates print-ready 4"×6" barcode labels for Wallshoppe's Fabric, Wallpaper, Grasscloth, and Burlap products — pulling live data from Shopify.

---

## What it does

- Connects to your Shopify store via the Admin API
- Lets you browse and search products by type
- Select individual variants (or all variants of a product) with checkboxes
- Downloads a single print-ready PDF — one 4"×6" label per selected variant
- Automatically parses metafields (material_details JSON, usable width, repeat info)
- Handles wallpaper type logic (Removable / Traditional Pasted / Grasscloth / Burlap)

---

## One-time setup (takes ~10 minutes)

### 1. Create a Shopify Custom App

1. In your Shopify admin, go to **Settings → Apps and sales channels → Develop apps**
2. Click **Create an app**, name it "Label Generator"
3. Under **Configuration**, click **Admin API integration** and enable these scopes:
   - `read_products`
4. Click **Save**, then **Install app**
5. Copy the **Admin API access token** — you'll need it in step 3

### 2. Deploy to Vercel (free)

1. Create a free account at [vercel.com](https://vercel.com)
2. Push this folder to a GitHub repo (or ask your developer to do this once)
3. In Vercel, click **Add New Project** and import the GitHub repo
4. Click **Deploy** — Vercel handles everything

### 3. Add your Shopify credentials

In your Vercel project dashboard:
1. Go to **Settings → Environment Variables**
2. Add these two variables:

| Name | Value |
|------|-------|
| `SHOPIFY_STORE` | `wallshoppe.myshopify.com` |
| `SHOPIFY_ACCESS_TOKEN` | *(the token from step 1)* |

3. Go to **Deployments** and click **Redeploy** to apply the new variables

Your app is now live at the URL Vercel gives you (e.g. `wallshoppe-labels.vercel.app`).

### 4. Add to Shopify admin sidebar (optional but nice)

1. In Shopify admin, go to **Settings → Apps and sales channels**
2. Click the Label Generator app
3. Under **App URL**, paste your Vercel URL
4. The app will appear in your admin navigation

---

## Running locally (for development)

```bash
# Install dependencies
npm install

# Copy env file and fill in your credentials
cp .env.example .env.local

# Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Updating the app

Any code change pushed to GitHub will automatically redeploy on Vercel — no manual steps needed.

---

## Label fields reference

### Fabric labels
| Field | Source |
|-------|--------|
| Product Name | `product.title` |
| Composition | Parsed from `material_details` metafield JSON |
| Usable Width | Parsed from `material_details` metafield JSON |
| Repeat Type | `repeat_type` metafield |
| Repeat Size | `repeat_size` metafield |
| Barcode | `variant.barcode` (UPC/EAN) |

### Wallpaper / Grasscloth / Burlap labels
| Field | Source |
|-------|--------|
| Product Name | `product.title` (before " - ") |
| Color | `product.title` (after " - ") |
| Type | Product type field + variant title |
| Width | `width` metafield |
| Repeat Type | `repeat_type` metafield |
| Repeat Size | `repeat_size` metafield |
| Barcode | `variant.barcode` (UPC/EAN) |
