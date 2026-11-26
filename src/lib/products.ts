import { shopify, shopifyConfigured } from "./shopify";
import { products as fallbackProducts } from "./fallbackProducts";
import { getDemoProducts } from "./demoProducts";

// Where the catalogue comes from: "demo" (the Figma products in
// demoProducts.ts) or "shopify" (the live store). Set PRODUCT_SOURCE in .env.
export const productSource: "demo" | "shopify" =
    import.meta.env.PRODUCT_SOURCE === "shopify" ? "shopify" : "demo";

export interface ProductImage {
    url: string; // ~1000px WebP — grid tiles, cart thumbs
    full: string; // ~2000px WebP — product gallery
    alt: string;
    // Blend onto the grey tile (mix-blend-multiply) — for shots on white
    // that should pick up the tile colour instead of showing a white box.
    multiply?: boolean;
}

export interface OptionValue {
    name: string;
    swatch: string | null; // hex from Shopify's option swatch, if set
}

export interface ProductOption {
    name: string; // "Size", "Colour"
    values: OptionValue[];
}

export interface Variant {
    id: string; // full GID — what the Cart API wants
    available: boolean;
    price: string; // "390 CAD"
    compareAtPrice?: string | null; // crossed-out price, when on sale
    options: Record<string, string>; // { Size: "M", Colour: "Olive" }
}

export interface Product {
    slug: string;
    name: string;
    price: string;
    compareAtPrice?: string | null; // crossed-out price, when on sale
    colour?: string | null; // single variant's colour, for static option rows
    available: boolean;
    detailTitle: string;
    description: string; // HTML
    images: ProductImage[];
    tags: string[]; // drive shop filters; Shopify custom.category_label wins
    // Only real choices — Shopify's placeholder "Title / Default Title"
    // option is dropped, so single-variant products render no pickers.
    options: ProductOption[];
    variants: Variant[];
    // Dotted rating rows (0–RATING_MAX), in display order. Unset → not shown.
    ratings: { label: string; value: number }[];
    specs: Record<string, string[]>; // legacy metafields, used by explorations
}

export const RATING_MAX = 10;

// Rating rows on the item page, in display order. Each reads an integer
// metafield `custom.<key>` (0–10). `fallback` fills the same slot when the
// primary key is unset — waterproof stands in for quick dry.
interface RatingKey {
    key: string;
    label: string;
    fallback?: { key: string; label: string };
}
export const RATING_KEYS: RatingKey[] = [
    { key: "rating_weight", label: "Weight" },
    { key: "rating_performance", label: "Performance" },
    { key: "rating_durability", label: "Durability" },
    {
        key: "rating_quick_dry",
        label: "Quick dry",
        fallback: { key: "rating_waterproof", label: "Waterproof" },
    },
];

const SPEC_KEYS = [
    "volume",
    "tuned_for",
    "production",
    "weight",
    "materials",
    "sizing",
    "technical_features",
] as const;
const DETAIL_TITLE_KEY = "detail_title";
const CATEGORY_LABEL_KEY = "category_label";
// Fallback swatch source when Shopify option swatches aren't set: a JSON
// metafield `custom.swatches` like {"Olive":"#625d1f","Black":"#000000"}.
const SWATCHES_KEY = "swatches";
const COLOUR_KEYS = ["colour", "color"];

const COLOUR_SWATCHES: Record<string, string> = {
    Black: "#000000",
    Grey: "#7b7d78",
    Graphite: "#4a4a4a",
    "Ranger Green": "#4b5320",
    White: "#e9e9e6",
    Olive: "#625d1f",
};
export const colourSwatch = (name: string | null | undefined) =>
    name
        ? COLOUR_SWATCHES[name] ??
          Object.entries(COLOUR_SWATCHES).find(
              ([key]) => key.toLowerCase() === name.trim().toLowerCase(),
          )?.[1] ??
          null
        : null;

const SKU_COLOURS: Record<string, string> = {
    blk: "Black",
    black: "Black",
    grey: "Grey",
    gray: "Grey",
    graphite: "Graphite",
    olive: "Olive",
    ranger: "Ranger Green",
    white: "White",
};
const colourFromSku = (sku: string | null | undefined) => {
    const code = sku?.trim().split(/[-_]/).pop()?.toLowerCase();
    return code ? SKU_COLOURS[code] ?? null : null;
};
const COLOUR_BY_HANDLE: Record<string, string> = {
    "es-rs": "Black",
    "es-st": "Grey",
    "es-cap": "Black",
    "line-sling": "Grey",
};

const METAFIELD_IDENTIFIERS = [
    ...SPEC_KEYS,
    ...RATING_KEYS.flatMap((r) =>
        r.fallback ? [r.key, r.fallback.key] : [r.key],
    ),
    DETAIL_TITLE_KEY,
    CATEGORY_LABEL_KEY,
    SWATCHES_KEY,
    ...COLOUR_KEYS,
]
    .map((key) => `{ namespace: "custom", key: "${key}" }`)
    .join(", ");

const PRODUCT_FIELDS = `
    handle
    title
    descriptionHtml
    availableForSale
    tags
    priceRange { minVariantPrice { amount currencyCode } }
    compareAtPriceRange { minVariantPrice { amount currencyCode } }
    options { name optionValues { name swatch { color } } }
    variants(first: 100) {
        nodes {
            id
            availableForSale
            sku
            price { amount currencyCode }
            compareAtPrice { amount currencyCode }
            selectedOptions { name value }
        }
    }
    images(first: 30) {
        nodes {
            altText
            url(transform: { maxWidth: 1000, preferredContentType: WEBP })
            fullUrl: url(transform: { maxWidth: 2000, preferredContentType: WEBP })
        }
    }
    metafields(identifiers: [${METAFIELD_IDENTIFIERS}]) { key value type }
`;

// Rounded up — prices are whole numbers on this store.
const money = (amount: string, code: string) =>
    `${Math.ceil(Number(amount))} ${code}`;

// Shopify leaves compare-at null when a variant isn't discounted. Ignore
// stale values that aren't actually above the selling price.
const salePrice = (
    compareAt: { amount: string; currencyCode: string } | null | undefined,
    price: { amount: string; currencyCode: string },
) =>
    compareAt && Number(compareAt.amount) > Number(price.amount)
        ? money(compareAt.amount, compareAt.currencyCode)
        : null;

function parseList(value: string, type: string): string[] {
    if (type.startsWith("list.")) {
        try {
            return (JSON.parse(value) as string[]).map((v) => v.trim());
        } catch {
            return [];
        }
    }
    const t = value.trim();
    return t ? [t] : [];
}

const isPlaceholderOption = (o: any) =>
    o.name === "Title" &&
    o.optionValues.length === 1 &&
    o.optionValues[0].name === "Default Title";

function mapShopify(p: any): Product {
    const price = p.priceRange.minVariantPrice;
    const compareAtPrice = salePrice(p.compareAtPriceRange?.minVariantPrice, price);
    const specs: Record<string, string[]> = {};
    const ratingMap: Record<string, number> = {};
    let detailTitle = "";
    let categoryLabels: string[] = [];
    let swatchMap: Record<string, string> = {};
    let colour = "";

    for (const mf of p.metafields ?? []) {
        if (!mf) continue;
        if (mf.key === DETAIL_TITLE_KEY) detailTitle = mf.value.trim();
        else if (mf.key === CATEGORY_LABEL_KEY)
            categoryLabels = parseList(mf.value, mf.type).filter(Boolean);
        else if (mf.key === SWATCHES_KEY) {
            try {
                swatchMap = JSON.parse(mf.value);
            } catch {}
        } else if (COLOUR_KEYS.includes(mf.key) && mf.value) {
            colour = mf.value.trim();
        } else if (mf.key.startsWith("rating_")) {
            const n = Number(mf.value);
            if (Number.isFinite(n))
                ratingMap[mf.key] = Math.max(0, Math.min(RATING_MAX, n));
        } else specs[mf.key] = parseList(mf.value, mf.type);
    }

    const options: ProductOption[] = (p.options ?? [])
        .filter((o: any) => !isPlaceholderOption(o))
        .map((o: any) => ({
            name: o.name,
            values: o.optionValues.map((v: any) => ({
                name: v.name,
                swatch: v.swatch?.color ?? swatchMap[v.name] ?? null,
            })),
        }));

    const variants: Variant[] = (p.variants?.nodes ?? []).map((v: any) => ({
        id: v.id,
        available: !!v.availableForSale,
        price: money(v.price.amount, v.price.currencyCode),
        compareAtPrice: salePrice(v.compareAtPrice, v.price),
        options: Object.fromEntries(
            v.selectedOptions.map((o: any) => [o.name, o.value]),
        ),
    }));

    return {
        slug: p.handle,
        name: p.title,
        price: money(price.amount, price.currencyCode),
        compareAtPrice,
        colour:
            colour ||
            colourFromSku(p.variants?.nodes?.[0]?.sku) ||
            COLOUR_BY_HANDLE[p.handle] ||
            null,
        available: !!p.availableForSale && variants.some((v) => v.available),
        detailTitle: detailTitle || p.title,
        description: p.descriptionHtml ?? "",
        images: p.images.nodes.map((i: any) => ({
            url: i.url,
            full: i.fullUrl,
            alt: i.altText ?? p.title,
        })),
        tags: categoryLabels.length > 0 ? categoryLabels : p.tags ?? [],
        options,
        variants,
        ratings: RATING_KEYS.flatMap((r) => {
            if (r.key in ratingMap)
                return [{ label: r.label, value: ratingMap[r.key] }];
            if (r.fallback && r.fallback.key in ratingMap)
                return [
                    { label: r.fallback.label, value: ratingMap[r.fallback.key] },
                ];
            return [];
        }),
        specs,
    };
}

function fromFallback(p: { slug: string; name: string; price: string }): Product {
    return {
        ...p,
        available: true,
        detailTitle: p.name,
        description: "",
        images: [],
        tags: [],
        options: [],
        variants: [],
        ratings: [],
        specs: {},
    };
}

// Canonical shop order; unlisted products fall to the end in source order.
const SLUG_ORDER = ["range-pant", "es-rs", "es-st", "line-sling", "es-cap"];
const rank = (slug: string) => {
    const i = SLUG_ORDER.indexOf(slug);
    return i === -1 ? SLUG_ORDER.length : i;
};
const byCanonicalOrder = (a: Product, b: Product) => rank(a.slug) - rank(b.slug);

// Memoized per build so header, pages and explorations share one fetch.
let cache: Promise<Product[]> | null = null;

async function fetchProducts(): Promise<Product[]> {
    if (productSource === "demo") return (await getDemoProducts()).sort(byCanonicalOrder);
    if (!shopifyConfigured)
        return fallbackProducts.map(fromFallback).sort(byCanonicalOrder);
    try {
        const data = await shopify<{ products: { nodes: any[] } }>(
            `query { products(first: 100) { nodes { ${PRODUCT_FIELDS} } } }`,
        );
        return data.products.nodes.map(mapShopify).sort(byCanonicalOrder);
    } catch (err) {
        console.warn("[shopify] product fetch failed, using fallback:", err);
        return fallbackProducts.map(fromFallback).sort(byCanonicalOrder);
    }
}

export function getProducts(): Promise<Product[]> {
    return (cache ??= fetchProducts());
}

export async function getProduct(handle: string): Promise<Product | null> {
    return (await getProducts()).find((p) => p.slug === handle) ?? null;
}

// Every tag in use — the shop's filter pills. Known tags lead in this order
// (as in Figma); any others follow in first-seen order.
const TAG_ORDER = ["Performance", "Hybrid"];

export async function getProductTags(): Promise<string[]> {
    const seen = new Set<string>();
    for (const p of await getProducts()) p.tags.forEach((t) => seen.add(t));
    const rankTag = (t: string) =>
        TAG_ORDER.includes(t) ? TAG_ORDER.indexOf(t) : TAG_ORDER.length;
    return [...seen].sort((a, b) => rankTag(a) - rankTag(b));
}
