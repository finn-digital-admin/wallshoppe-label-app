/**
 * Metafield parsing helpers — mirrors the Python label generator logic.
 * All functions are pure (no side effects) for easy testing.
 */

// ── Fabric ────────────────────────────────────────────────────────────────────

/**
 * Parse the material_details JSON blob.
 * Expected shape: { "linen": { "usable": "58\" wide" }, "flax linen": { "usable": "56\" wide" } }
 *
 * @param {string} raw  - Raw string value from Shopify metafield
 * @returns {{ composition: string, usableWidth: string }}
 */
export function parseMaterialDetails(raw) {
  if (!raw) return { composition: "", usableWidth: "" };
  try {
    const data = JSON.parse(raw);
    if (typeof data !== "object" || Array.isArray(data)) return { composition: "", usableWidth: "" };

    const materials = Object.keys(data);
    let usableWidth = "";

    for (const [, details] of Object.entries(data)) {
      if (details && typeof details === "object" && details.usable) {
        usableWidth = details.usable;
        break;
      }
    }

    const composition = materials.length
      ? `100% ${materials[0].replace(/\b\w/g, (c) => c.toUpperCase())}`
      : "";

    return { composition, usableWidth };
  } catch {
    return { composition: "", usableWidth: "" };
  }
}

/**
 * Get a metafield value from a flat dict, trying multiple candidate keys.
 * @param {Record<string, string>} mf
 * @param {string[]} candidates
 * @returns {string}
 */
export function getMF(mf, candidates) {
  for (const key of candidates) {
    if (mf[key]) return mf[key];
  }
  return "";
}

// ── Wallpaper ─────────────────────────────────────────────────────────────────

/**
 * Extract color from product title — everything after " - " or " – ".
 * e.g. "Nathan Turner Castillo Stripe - Blue Brown" → "Blue Brown"
 */
export function extractColor(title) {
  const match = title.match(/\s+[-–]\s+(.+)$/);
  return match ? match[1].trim() : "";
}

/**
 * Strip color suffix from product title — everything before " - ".
 * e.g. "Nathan Turner Castillo Stripe - Blue Brown" → "Nathan Turner Castillo Stripe"
 */
export function stripColor(title) {
  return title.split(/\s+[-–]\s+/)[0].trim();
}

/**
 * Determine the display wallpaper type from product type + variant title.
 * @param {string} productType  - Shopify product type field
 * @param {string} variantTitle - e.g. "Removable Wallpaper" | "Traditional Pasted"
 * @returns {string}
 */
export function getWallpaperType(productType, variantTitle) {
  const pt = productType.toLowerCase().trim();
  if (pt === "grasscloth") return "Grasscloth";
  if (pt === "burlap")     return "Burlap";
  if (pt === "wallpaper") {
    const vt = variantTitle.toLowerCase();
    return vt.includes("removable") ? "Removable" : "Traditional Pasted";
  }
  return productType;
}

// ── Shared ────────────────────────────────────────────────────────────────────

/**
 * Return true if this product type is fabric.
 */
export function isFabric(productType) {
  return productType.toLowerCase().trim() === "fabric";
}

/**
 * Return true if this product type is a wallpaper variant.
 */
export function isWallpaper(productType) {
  return ["wallpaper", "grasscloth", "burlap"].includes(productType.toLowerCase().trim());
}
