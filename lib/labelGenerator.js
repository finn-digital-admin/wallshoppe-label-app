/**
 * Client-side label PDF generator.
 * Uses jsPDF (browser) + JsBarcode (SVG → embedded in PDF).
 *
 * Label size: 4" × 6"  =  288pt × 432pt  (jsPDF uses mm by default, we'll use pt)
 */

import {
  parseMaterialDetails,
  getMF,
  extractColor,
  stripColor,
  getWallpaperType,
  isFabric,
  isWallpaper,
} from "./metafieldParser";

// Label dimensions in mm (jsPDF default unit)
const LW_MM = 101.6; // 4 inches
const LH_MM = 152.4; // 6 inches
const MARGIN = 7;    // mm

// Metafield key candidates
const MF_FABRIC = {
  materialDetails: ["material_details"],
  repeatType:      ["repeat_type"],
  repeatSize:      ["repeat_size"],
  material:        ["material"],
};

const MF_WALLPAPER = {
  width:      ["width", "usable_width", "roll_width"],
  repeatType: ["repeat_type"],
  repeatSize: ["repeat_size"],
};

// ── Barcode helper ────────────────────────────────────────────────────────────

/**
 * Generate a barcode SVG string using JsBarcode, then convert to a data URL
 * we can embed in jsPDF via addImage.
 *
 * Returns a Promise that resolves to a PNG data URL, or null if barcode fails.
 */
async function barcodeDataURL(value) {
  if (!value) return null;
  try {
    const JsBarcode = (await import("jsbarcode")).default;
    const canvas = document.createElement("canvas");

    // Pick format
    let format = "CODE128";
    const v = value.trim();
    if (/^\d{11,12}$/.test(v)) format = "UPC";
    else if (/^\d{13}$/.test(v))  format = "EAN13";

    JsBarcode(canvas, v, {
      format,
      width: 2,
      height: 60,
      displayValue: true,
      fontSize: 12,
      margin: 4,
      background: "#ffffff",
    });
    return canvas.toDataURL("image/png");
  } catch (e) {
    console.warn("Barcode generation failed for", value, e);
    return null;
  }
}

// ── Drawing helpers ───────────────────────────────────────────────────────────

function drawHeader(doc) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text("WALLSHOPPE", LW_MM / 2, MARGIN + 5, { align: "center" });

  // Thin rule
  doc.setDrawColor(180, 180, 180);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, MARGIN + 8, LW_MM - MARGIN, MARGIN + 8);
}

function drawRow(doc, label, value, y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text(`${label}:`, MARGIN, y);

  doc.setFont("helvetica", "normal");
  doc.text(value, MARGIN + 32, y);
}

async function drawBarcode(doc, barcodeValue, sku) {
  const barcodeY = LH_MM - MARGIN - 22;

  if (sku) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.text(`SKU: ${sku}`, MARGIN, barcodeY - 2);
  }

  if (!barcodeValue) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text("[no barcode assigned]", LW_MM / 2, barcodeY + 8, { align: "center" });
    return;
  }

  const dataUrl = await barcodeDataURL(barcodeValue);
  if (dataUrl) {
    const barcodeW = LW_MM - MARGIN * 2;
    const barcodeH = 22;
    doc.addImage(dataUrl, "PNG", MARGIN, barcodeY, barcodeW, barcodeH);
  }
}

// ── Label renderers ───────────────────────────────────────────────────────────

async function drawFabricLabel(doc, product, variant) {
  const mf = product.metafields || {};

  const { composition, usableWidth } = parseMaterialDetails(
    getMF(mf, MF_FABRIC.materialDetails)
  );
  const finalComposition = composition || (() => {
    const mat = getMF(mf, MF_FABRIC.material);
    return mat ? `100% ${mat.charAt(0).toUpperCase() + mat.slice(1)}` : "";
  })();

  const repeatType = getMF(mf, MF_FABRIC.repeatType);
  const repeatSize = getMF(mf, MF_FABRIC.repeatSize);

  drawHeader(doc);

  // Product name
  let y = MARGIN + 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  const titleLines = doc.splitTextToSize(product.title, LW_MM - MARGIN * 2);
  doc.text(titleLines, LW_MM / 2, y, { align: "center" });
  y += titleLines.length * 6 + 4;

  // Divider
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, y, LW_MM - MARGIN, y);
  y += 7;

  // Detail rows
  const rows = [];
  if (finalComposition) rows.push(["Composition", finalComposition]);
  if (usableWidth)       rows.push(["Usable Width", usableWidth]);
  if (repeatType)        rows.push(["Repeat Type",  repeatType]);
  if (repeatSize)        rows.push(["Repeat Size",  repeatSize]);

  for (const [label, value] of rows) {
    drawRow(doc, label, value, y);
    y += 8;
  }

  await drawBarcode(doc, variant.barcode, variant.sku);
}

async function drawWallpaperLabel(doc, product, variant) {
  const mf = product.metafields || {};

  const productName = stripColor(product.title);
  const color       = extractColor(product.title);
  const wpType      = getWallpaperType(product.productType, variant.title);
  const width       = getMF(mf, MF_WALLPAPER.width);
  const repeatType  = getMF(mf, MF_WALLPAPER.repeatType);
  const repeatSize  = getMF(mf, MF_WALLPAPER.repeatSize);

  drawHeader(doc);

  // Type badge
  let y = MARGIN + 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(80, 80, 80);
  doc.text(wpType.toUpperCase(), LW_MM / 2, y, { align: "center" });
  y += 7;

  // Product name
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  const nameLines = doc.splitTextToSize(productName, LW_MM - MARGIN * 2);
  doc.text(nameLines, LW_MM / 2, y, { align: "center" });
  y += nameLines.length * 6 + 2;

  // Color
  if (color) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(50, 50, 50);
    doc.text(color, LW_MM / 2, y, { align: "center" });
    y += 7;
  }

  // Divider
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, y, LW_MM - MARGIN, y);
  y += 7;

  // Detail rows
  const rows = [];
  if (width)      rows.push(["Width",       width]);
  if (repeatType) rows.push(["Repeat Type", repeatType]);
  if (repeatSize) rows.push(["Repeat Size", repeatSize]);

  for (const [label, value] of rows) {
    drawRow(doc, label, value, y);
    y += 8;
  }

  await drawBarcode(doc, variant.barcode, variant.sku);
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Generate a PDF containing one 4"×6" label per selected product-variant pair.
 *
 * @param {Array<{ product: object, variant: object }>} selections
 * @returns {Promise<jsPDF>}  - Call .save("filename.pdf") or .output("datauristring") on result
 */
export async function generateLabelPDF(selections) {
  const { jsPDF } = await import("jspdf");

  // One page per label, each 4"×6"
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [LW_MM, LH_MM],
  });

  for (let i = 0; i < selections.length; i++) {
    const { product, variant } = selections[i];
    if (i > 0) doc.addPage();

    const pt = product.productType?.toLowerCase().trim();

    if (pt === "fabric") {
      await drawFabricLabel(doc, product, variant);
    } else if (["wallpaper", "grasscloth", "burlap"].includes(pt)) {
      await drawWallpaperLabel(doc, product, variant);
    } else {
      // Unknown type — draw minimal label
      drawHeader(doc);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(product.title, LW_MM / 2, LH_MM / 2, { align: "center" });
      await drawBarcode(doc, variant.barcode, variant.sku);
    }
  }

  return doc;
}
