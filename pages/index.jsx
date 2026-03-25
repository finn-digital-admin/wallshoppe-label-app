import { useState, useEffect, useCallback, useRef } from "react";
import { isFabric, isWallpaper, extractColor, getWallpaperType } from "../lib/metafieldParser";
import { generateLabelPDF } from "../lib/labelGenerator";

// ── Constants ─────────────────────────────────────────────────────────────────

const PRODUCT_TYPES = [
  { key: "all",        label: "All Types" },
  { key: "fabric",     label: "Fabric" },
  { key: "wallpaper",  label: "Wallpaper" },
  { key: "grasscloth", label: "Grasscloth" },
  { key: "burlap",     label: "Burlap" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function typeLabel(productType) {
  const pt = productType?.toLowerCase().trim();
  if (pt === "fabric")     return { label: "Fabric",     color: "bg-amber-100 text-amber-800" };
  if (pt === "wallpaper")  return { label: "Wallpaper",  color: "bg-green-100 text-green-800" };
  if (pt === "grasscloth") return { label: "Grasscloth", color: "bg-lime-100 text-lime-800" };
  if (pt === "burlap")     return { label: "Burlap",     color: "bg-stone-200 text-stone-700" };
  return { label: productType, color: "bg-gray-100 text-gray-600" };
}

// ── Components ────────────────────────────────────────────────────────────────

function TypeBadge({ productType }) {
  const { label, color } = typeLabel(productType);
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${color}`}>
      {label}
    </span>
  );
}

function VariantRow({ product, variant, isSelected, onToggle }) {
  const pt = product.productType?.toLowerCase().trim();
  const sublabel = isWallpaper(pt)
    ? getWallpaperType(product.productType, variant.title)
    : variant.title !== "Default Title" ? variant.title : "";

  return (
    <label className="flex items-center gap-3 py-2 px-3 rounded hover:bg-brand-warm cursor-pointer group">
      <input
        type="checkbox"
        checked={isSelected}
        onChange={() => onToggle(product.id, variant.id)}
        className="w-4 h-4 accent-brand-green rounded"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium text-gray-900 truncate">{product.title}</span>
          {sublabel && (
            <span className="text-xs text-gray-500">— {sublabel}</span>
          )}
        </div>
        <div className="flex gap-3 text-xs text-gray-400 mt-0.5">
          {variant.sku && <span>SKU: {variant.sku}</span>}
          {variant.barcode && <span>Barcode: {variant.barcode}</span>}
          {!variant.barcode && <span className="text-amber-500">⚠ no barcode</span>}
        </div>
      </div>
      <TypeBadge productType={product.productType} />
    </label>
  );
}

function ProductCard({ product, selectedVariantIds, onToggle, onSelectAll }) {
  const variants = product.variants || [];
  const allSelected = variants.every((v) => selectedVariantIds.has(`${product.id}::${v.id}`));
  const someSelected = variants.some((v) => selectedVariantIds.has(`${product.id}::${v.id}`));
  const color = extractColor(product.title);

  return (
    <div className="bg-white rounded-xl border border-stone-200 shadow-sm overflow-hidden">
      {/* Card header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100 bg-stone-50">
        <div className="flex items-center gap-2 min-w-0">
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
            onChange={() => onSelectAll(product, !allSelected)}
            className="w-4 h-4 accent-brand-green"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate leading-tight">
              {product.title}
            </p>
            {color && (
              <p className="text-xs text-gray-400">{color}</p>
            )}
          </div>
        </div>
        <TypeBadge productType={product.productType} />
      </div>

      {/* Variant rows */}
      <div className="divide-y divide-stone-50">
        {variants.map((v) => (
          <VariantRow
            key={v.id}
            product={product}
            variant={v}
            isSelected={selectedVariantIds.has(`${product.id}::${v.id}`)}
            onToggle={onToggle}
          />
        ))}
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Home() {
  const [products, setProducts]           = useState([]);
  const [loading, setLoading]             = useState(false);
  const [loadingMore, setLoadingMore]     = useState(false);
  const [error, setError]                 = useState(null);
  const [search, setSearch]               = useState("");
  const [activeType, setActiveType]       = useState("all");
  const [selectedIds, setSelectedIds]     = useState(new Set());
  const [generating, setGenerating]       = useState(false);
  const [cursor, setCursor]               = useState(null);
  const [hasMore, setHasMore]             = useState(false);
  const searchTimer                        = useRef(null);

  // ── Fetch products ───────────────────────────────────────────────────────

  const fetchProducts = useCallback(async ({ type, searchQuery, cursorArg, append } = {}) => {
    append ? setLoadingMore(true) : setLoading(true);
    setError(null);

    const params = new URLSearchParams({ action: "products" });
    if (type && type !== "all") params.set("types", type);
    if (searchQuery)            params.set("search", searchQuery);
    if (cursorArg)              params.set("cursor", cursorArg);

    try {
      const res = await fetch(`/api/shopify?${params}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "API error");

      setProducts((prev) => append ? [...prev, ...json.products] : json.products);
      setHasMore(json.hasNextPage);
      setCursor(json.endCursor);
    } catch (e) {
      setError(e.message);
    } finally {
      append ? setLoadingMore(false) : setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchProducts({ type: activeType });
  }, []);

  // Type filter change
  function handleTypeChange(key) {
    setActiveType(key);
    setSelectedIds(new Set());
    setSearch("");
    fetchProducts({ type: key, searchQuery: "" });
  }

  // Search with debounce
  function handleSearchChange(e) {
    const val = e.target.value;
    setSearch(val);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      fetchProducts({ type: activeType, searchQuery: val });
    }, 400);
  }

  function handleLoadMore() {
    fetchProducts({ type: activeType, searchQuery: search, cursorArg: cursor, append: true });
  }

  // ── Selection ────────────────────────────────────────────────────────────

  function toggleVariant(productId, variantId) {
    const key = `${productId}::${variantId}`;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  function selectAllVariants(product, select) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const v of product.variants) {
        const key = `${product.id}::${v.id}`;
        select ? next.add(key) : next.delete(key);
      }
      return next;
    });
  }

  function selectAll() {
    const next = new Set();
    for (const p of products) {
      for (const v of p.variants) next.add(`${p.id}::${v.id}`);
    }
    setSelectedIds(next);
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  // ── PDF generation ───────────────────────────────────────────────────────

  async function handleGeneratePDF() {
    if (selectedIds.size === 0) return;
    setGenerating(true);

    // Build selection list in order
    const selections = [];
    for (const key of selectedIds) {
      const [productId, variantId] = key.split("::");
      const product = products.find((p) => p.id === productId);
      if (!product) continue;
      const variant = product.variants.find((v) => v.id === variantId);
      if (variant) selections.push({ product, variant });
    }

    try {
      const doc = await generateLabelPDF(selections);
      const date = new Date().toISOString().slice(0, 10);
      doc.save(`wallshoppe-labels-${date}.pdf`);
    } catch (e) {
      alert(`PDF generation failed: ${e.message}`);
    } finally {
      setGenerating(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────

  const selectedCount = selectedIds.size;

  return (
    <div className="min-h-screen bg-[#f7f4ef]">
      {/* Top bar */}
      <header className="bg-[#2d4a2d] text-white px-6 py-4 shadow-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-wide">WALLSHOPPE</h1>
            <p className="text-green-200 text-xs mt-0.5">Label Generator</p>
          </div>

          <div className="flex items-center gap-3">
            {selectedCount > 0 && (
              <button
                onClick={clearSelection}
                className="text-sm text-green-200 hover:text-white underline"
              >
                Clear ({selectedCount})
              </button>
            )}
            <button
              onClick={handleGeneratePDF}
              disabled={selectedCount === 0 || generating}
              className={`
                px-5 py-2 rounded-lg font-semibold text-sm transition-all
                ${selectedCount > 0 && !generating
                  ? "bg-white text-[#2d4a2d] hover:bg-green-50 shadow"
                  : "bg-green-800 text-green-500 cursor-not-allowed"}
              `}
            >
              {generating
                ? "Generating…"
                : selectedCount > 0
                  ? `Download ${selectedCount} Label${selectedCount !== 1 ? "s" : ""}`
                  : "Select labels to print"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          {/* Type tabs */}
          <div className="flex gap-1 bg-white rounded-lg border border-stone-200 p-1 shadow-sm">
            {PRODUCT_TYPES.map((t) => (
              <button
                key={t.key}
                onClick={() => handleTypeChange(t.key)}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeType === t.key
                    ? "bg-[#2d4a2d] text-white"
                    : "text-gray-600 hover:bg-stone-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="flex-1">
            <input
              type="text"
              placeholder="Search products…"
              value={search}
              onChange={handleSearchChange}
              className="w-full px-4 py-2 rounded-lg border border-stone-200 bg-white text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-[#2d4a2d]/30"
            />
          </div>
        </div>

        {/* Select all bar */}
        {products.length > 0 && !loading && (
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-sm text-gray-500">
              {products.length} product{products.length !== 1 ? "s" : ""}
              {hasMore ? "+" : ""} loaded
              {selectedCount > 0 && ` · ${selectedCount} variant${selectedCount !== 1 ? "s" : ""} selected`}
            </span>
            <button
              onClick={selectAll}
              className="text-sm text-[#2d4a2d] hover:underline font-medium"
            >
              Select all
            </button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-white rounded-xl border border-stone-200 h-24 animate-pulse" />
            ))}
          </div>
        )}

        {/* Product list */}
        {!loading && products.length === 0 && !error && (
          <div className="text-center py-16 text-gray-400">
            <p className="text-lg">No products found</p>
            <p className="text-sm mt-1">Try adjusting the filter or search query</p>
          </div>
        )}

        {!loading && (
          <div className="space-y-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                selectedVariantIds={selectedIds}
                onToggle={toggleVariant}
                onSelectAll={selectAllVariants}
              />
            ))}
          </div>
        )}

        {/* Load more */}
        {hasMore && !loading && (
          <div className="text-center mt-6">
            <button
              onClick={handleLoadMore}
              disabled={loadingMore}
              className="px-6 py-2 bg-white border border-stone-300 rounded-lg text-sm font-medium text-gray-600 hover:bg-stone-50 shadow-sm disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more products"}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
