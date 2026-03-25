/**
 * Shopify Admin API proxy — keeps credentials server-side (never exposed to browser).
 *
 * Endpoints:
 *   GET /api/shopify?action=products&types=fabric,wallpaper,grasscloth,burlap&cursor=...
 *   GET /api/shopify?action=product&id=gid://shopify/Product/123
 */

const STORE   = process.env.SHOPIFY_STORE;
const TOKEN   = process.env.SHOPIFY_ACCESS_TOKEN;
const API_VER = "2024-01";

async function gql(query, variables = {}) {
  const res = await fetch(
    `https://${STORE}/admin/api/${API_VER}/graphql.json`,
    {
      method: "POST",
      headers: {
        "X-Shopify-Access-Token": TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
    }
  );
  if (!res.ok) throw new Error(`Shopify API error: ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors.map((e) => e.message).join("; "));
  return json.data;
}

// ── GraphQL queries ──────────────────────────────────────────────────────────

const PRODUCTS_QUERY = `
  query($query: String!, $cursor: String) {
    products(first: 50, query: $query, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      edges {
        node {
          id
          title
          productType
          status
          variants(first: 20) {
            edges {
              node {
                id
                title
                sku
                barcode
              }
            }
          }
          metafields(first: 30) {
            edges {
              node {
                namespace
                key
                value
                type
              }
            }
          }
        }
      }
    }
  }
`;

// ── Helpers ──────────────────────────────────────────────────────────────────

function normalizeProduct(node) {
  const metafields = {};
  for (const edge of node.metafields?.edges ?? []) {
    const m = edge.node;
    metafields[m.key] = m.value;
    metafields[`${m.namespace}.${m.key}`] = m.value;
  }

  const variants = (node.variants?.edges ?? []).map((e) => ({
    id: e.node.id,
    title: e.node.title,
    sku: e.node.sku,
    barcode: e.node.barcode,
  }));

  return {
    id: node.id,
    title: node.title,
    productType: node.productType,
    status: node.status,
    variants,
    metafields,
  };
}

// ── Handler ──────────────────────────────────────────────────────────────────

export default async function handler(req, res) {
  if (!STORE || !TOKEN) {
    return res.status(500).json({ error: "SHOPIFY_STORE and SHOPIFY_ACCESS_TOKEN env vars are required." });
  }

  const { action, types, cursor, search } = req.query;

  try {
    if (action === "products") {
      const typeList = (types || "fabric,wallpaper,grasscloth,burlap")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      let queryStr = typeList.map((t) => `product_type:${t}`).join(" OR ");
      if (search) queryStr = `(${queryStr}) AND title:*${search}*`;

      const data = await gql(PRODUCTS_QUERY, { query: queryStr, cursor: cursor || null });
      const products = data.products;

      return res.status(200).json({
        products: products.edges.map((e) => normalizeProduct(e.node)),
        hasNextPage: products.pageInfo.hasNextPage,
        endCursor:   products.pageInfo.endCursor,
      });
    }

    return res.status(400).json({ error: `Unknown action: ${action}` });

  } catch (err) {
    console.error("[shopify proxy error]", err);
    return res.status(500).json({ error: err.message });
  }
}
