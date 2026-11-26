// ── Demo catalogue ────────────────────────────────────────────────────────
// Products from the Figma shop page (file g3Bo26JE5mJXyvoCVk4Uds, frame
// 1:376), in exactly the shape mapShopify() produces, so every page and the
// cart treat them like real Shopify data.
//
// Active while PRODUCT_SOURCE=demo (see .env). To reconnect the live store,
// set PRODUCT_SOURCE=shopify; nothing else changes.
//
// Range Pant copy, sizes and colours are from the Figma ITEM PAGE; the other
// products' options and ratings are placeholders for the demo.

import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";
import type { Product, ProductOption } from "./products";

import rangePant1 from "../assets/demo/range-pant-1.jpg";
import rangePant2 from "../assets/demo/range-pant-2.jpg";
import rangePant3 from "../assets/demo/range-pant-3.jpg";
import rangePant4 from "../assets/demo/range-pant-4.jpg";
import rangePant5 from "../assets/demo/range-pant-5.jpg";
import rangePant6 from "../assets/demo/range-pant-6.jpg";
import esRs1 from "../assets/demo/es-rs-1.jpg";
import esSt1 from "../assets/demo/es-st-1.jpg";
import lineSling1 from "../assets/demo/line-sling-1.jpg";
import esCap1 from "../assets/demo/es-cap-1.jpg";

const CURRENCY = "CAD";

interface DemoSpec {
    slug: string;
    name: string;
    detailTitle?: string;
    price: number;
    tags: string[];
    description: string; // HTML, like Shopify's descriptionHtml
    images: { src: ImageMetadata; alt: string }[];
    sizes: string[];
    colours: { name: string; hex: string }[];
    // Size/colour combos that are out of stock, e.g. "XL / Black".
    soldOut?: string[];
    // Images shot on white: multiply them onto the grey tile.
    multiply?: boolean;
    ratings: { weight: number; performance: number; durability: number; quickDry: number };
    sizing?: string[]; // Size Guide lines
}

const DEMO: DemoSpec[] = [
    {
        slug: "range-pant",
        name: "RANGE PANT",
        detailTitle: "Range Pant",
        price: 435,
        tags: ["Hybrid"],
        description:
            "<p>The Range Pant is a lightweight everyday essential. Articulated knee construction allows for ultimate range of movement. Featuring adjustable ankle cuff and waistband, bound inside seams.</p><p>Selected Fabric: 100% Nylon Ripstop</p>",
        images: [
            { src: rangePant1, alt: "Range Pant in Olive, front" },
            { src: rangePant2, alt: "Range Pant in Olive, side" },
            { src: rangePant3, alt: "Range Pant in Black, front" },
            { src: rangePant4, alt: "Range Pant in Black, back" },
            { src: rangePant5, alt: "Range Pant in Black, flat" },
            { src: rangePant6, alt: "Range Pant in Olive, flat back" },
        ],
        sizes: ["S", "M", "L", "XL"],
        colours: [
            { name: "Olive", hex: "#625d1f" },
            { name: "Black", hex: "#000000" },
        ],
        soldOut: ["XL / Black"],
        ratings: { weight: 3, performance: 7, durability: 8, quickDry: 9 },
        sizing: [
            "S: waist 28–30 in, inseam 30 in",
            "M: waist 31–33 in, inseam 31 in",
            "L: waist 34–36 in, inseam 32 in",
            "XL: waist 37–39 in, inseam 32 in",
            "Relaxed fit. Waistband and ankle cuffs adjust.",
        ],
    },
    {
        slug: "es-rs",
        name: "ES.RS 32L Fast-pack",
        price: 675,
        tags: ["Performance"],
        description:
            "<p>A 32 litre roll-top fast-pack built for long days moving light. A vest-style harness carries two bottles up front, and a single-piece body keeps seams and weight to a minimum.</p><p>Selected Fabric: Dyneema® Composite Fabric</p>",
        images: [{ src: esRs1, alt: "ES.RS 32L Fast-pack, worn" }],
        multiply: true,
        sizes: ["S/M", "L/XL"],
        colours: [{ name: "Graphite", hex: "#4a4a4a" }],
        ratings: { weight: 2, performance: 10, durability: 7, quickDry: 8 },
        sizing: [
            "S/M: torso 40–48 cm, chest 80–96 cm",
            "L/XL: torso 46–54 cm, chest 94–112 cm",
        ],
    },
    {
        slug: "es-st",
        name: "ES.ST 30L City-pack",
        price: 560,
        tags: ["Hybrid"],
        description:
            "<p>A 30 litre roll-top day pack for the commute and the trail. Bungee lacing holds a layer on the front panel, and the low-profile shoulder straps sit flat under a jacket.</p><p>Selected Fabric: Ultra™ Grid 200</p>",
        images: [{ src: esSt1, alt: "ES.ST 30L City-pack, worn" }],
        multiply: true,
        sizes: ["One size"],
        colours: [
            { name: "White Grid", hex: "#e9e9e6" },
            { name: "Graphite", hex: "#4a4a4a" },
        ],
        ratings: { weight: 4, performance: 7, durability: 9, quickDry: 6 },
    },
    {
        slug: "line-sling",
        name: "LINE SLING",
        detailTitle: "Line Sling",
        price: 210,
        tags: ["Hybrid"],
        description:
            "<p>A flat sacoche for the essentials. Reflective cord strap with sliding toggles for quick length changes, and a full-width zip opening.</p><p>Selected Fabric: Dyneema® Composite Fabric</p>",
        images: [{ src: lineSling1, alt: "Line Sling" }],
        sizes: ["One size"],
        colours: [{ name: "Grey", hex: "#7b7d78" }],
        ratings: { weight: 1, performance: 6, durability: 8, quickDry: 10 },
    },
    {
        slug: "es-cap",
        name: "ES.CAP",
        price: 180,
        tags: ["Performance"],
        description:
            "<p>A soft-brim running cap with a drawcord back for one-hand fit. Flatlocked panels and a reflective stitch line.</p><p>Selected Fabric: Recycled Polyester Mesh</p>",
        images: [{ src: esCap1, alt: "ES.CAP, worn" }],
        sizes: ["S/M", "L/XL"],
        colours: [{ name: "Black", hex: "#111111" }],
        soldOut: ["S/M / Black"],
        ratings: { weight: 1, performance: 9, durability: 6, quickDry: 10 },
    },
];

// Stable fake GIDs, so cart lines key the same way Shopify's would.
const gid = (slug: string, i: number) => `gid://demo/ProductVariant/${slug}-${i}`;

async function toProduct(d: DemoSpec): Promise<Product> {
    const price = `${d.price} ${CURRENCY}`;
    const options: ProductOption[] = [
        { name: "Size", values: d.sizes.map((name) => ({ name, swatch: null })) },
        { name: "Colour", values: d.colours.map((c) => ({ name: c.name, swatch: c.hex })) },
    ];
    const soldOut = new Set(d.soldOut ?? []);
    const variants = d.sizes.flatMap((size, si) =>
        d.colours.map((c, ci) => ({
            id: gid(d.slug, si * d.colours.length + ci),
            available: !soldOut.has(`${size} / ${c.name}`),
            price,
            options: { Size: size, Colour: c.name },
        })),
    );
    // Same two sizes Shopify's transform serves: ~1000px for tiles and
    // ~2000px for the gallery, as WebP.
    const images = await Promise.all(
        d.images.map(async ({ src, alt }) => {
            const [small, large] = await Promise.all([
                getImage({ src, width: Math.min(1000, src.width), format: "webp" }),
                getImage({ src, width: Math.min(2000, src.width), format: "webp" }),
            ]);
            return { url: small.src, full: large.src, alt, multiply: d.multiply };
        }),
    );
    return {
        slug: d.slug,
        name: d.name,
        price,
        colour: d.colours[0]?.name ?? null,
        available: variants.some((v) => v.available),
        detailTitle: d.detailTitle ?? d.name,
        description: d.description,
        images,
        tags: d.tags,
        options,
        variants,
        ratings: [
            { label: "Weight", value: d.ratings.weight },
            { label: "Performance", value: d.ratings.performance },
            { label: "Durability", value: d.ratings.durability },
            { label: "Quick dry", value: d.ratings.quickDry },
        ],
        specs: d.sizing ? { sizing: d.sizing } : {},
    };
}

export function getDemoProducts(): Promise<Product[]> {
    return Promise.all(DEMO.map(toProduct));
}
