// ── Cart (Shopify Storefront Cart API) ─────────────────────────────────────
// The site is static, so the cart lives entirely in the browser: the cart id
// is kept in localStorage and every change round-trips to Shopify, which owns
// the truth (lines, totals, checkout URL). The public Storefront token is
// designed to be shipped to browsers; it's read from <meta name="shopify-*">
// set in Layout.astro.
//
// UI contract (all optional — the module no-ops on what isn't there):
//   [data-cart-toggle]   button(s) that open the cart; always visible
//   [data-cart-count]    total quantity
//   #cart-panel          the drawer (CartPanel.astro)
// Other modules add lines with `addToCart(variantId)`.
// In demo mode (PRODUCT_SOURCE=demo) the same UI runs on a local cart.

import { flicker, flickerOut } from "./flicker";

const API_VERSION = "2025-01";
// Separate keys so switching PRODUCT_SOURCE never feeds a demo cart to
// Shopify (or the reverse).
const STORAGE_KEY = (() => {
    const mode = document.querySelector<HTMLMetaElement>('meta[name="cart-mode"]')?.content;
    return mode === "demo" ? "ob:demo-cart" : "ob:cart-id";
})();

export interface CartLine {
    id: string;
    quantity: number;
    title: string; // product title
    variantTitle: string; // "M / Olive" or "Default Title"
    handle: string;
    image: string | null;
    multiply?: boolean; // blend onto the grey tile (demo images on white)
    price: string; // line total, "390 CAD"
}

export interface Cart {
    id: string;
    checkoutUrl: string;
    totalQuantity: number;
    subtotal: string;
    lines: CartLine[];
}

const CART_FIELDS = `
    id
    checkoutUrl
    totalQuantity
    cost { subtotalAmount { amount currencyCode } }
    lines(first: 100) {
        nodes {
            id
            quantity
            cost { totalAmount { amount currencyCode } }
            merchandise {
                ... on ProductVariant {
                    title
                    image { url(transform: { maxWidth: 300, preferredContentType: WEBP }) }
                    product { title handle featuredImage { url(transform: { maxWidth: 300, preferredContentType: WEBP }) } }
                }
            }
        }
    }
`;

const money = (m: { amount: string; currencyCode: string }) =>
    `${Math.ceil(Number(m.amount))} ${m.currencyCode}`;

function config() {
    const meta = (n: string) =>
        document.querySelector<HTMLMetaElement>(`meta[name="${n}"]`)?.content ?? "";
    return { domain: meta("shopify-domain"), token: meta("shopify-token") };
}

async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const { domain, token } = config();
    if (!domain || !token) throw new Error("Shopify not configured");
    const res = await fetch(`https://${domain}/api/${API_VERSION}/graphql.json`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": token,
        },
        body: JSON.stringify({ query, variables }),
    });
    const { data, errors } = await res.json();
    if (errors) throw new Error(JSON.stringify(errors));
    return data as T;
}

function mapCart(c: any): Cart {
    return {
        id: c.id,
        checkoutUrl: c.checkoutUrl,
        totalQuantity: c.totalQuantity,
        subtotal: money(c.cost.subtotalAmount),
        lines: c.lines.nodes.map((l: any) => ({
            id: l.id,
            quantity: l.quantity,
            title: l.merchandise.product.title,
            variantTitle: l.merchandise.title,
            handle: l.merchandise.product.handle,
            image:
                l.merchandise.image?.url ??
                l.merchandise.product.featuredImage?.url ??
                null,
            price: money(l.cost.totalAmount),
        })),
    };
}

// ── Backends ─────────────────────────────────────────────────────────────
// Same interface, two implementations. <meta name="cart-mode"> picks one:
//   shopify — the Storefront Cart API (cart lives in Shopify)
//   demo    — a local cart priced from the #demo-catalog JSON the layout
//             embeds; checkout is disabled.
interface Backend {
    load(id: string): Promise<Cart | null>;
    add(cart: Cart | null, merchandiseId: string, quantity: number): Promise<Cart>;
    update(cart: Cart, lineId: string, quantity: number): Promise<Cart>;
    remove(cart: Cart, lineId: string): Promise<Cart>;
}

type Mut = { cart: any; userErrors: { message: string }[] };
function unwrap(m: Mut): Cart {
    if (m.userErrors?.length) throw new Error(m.userErrors[0].message);
    return mapCart(m.cart);
}

const shopifyBackend: Backend = {
    async load(id) {
        const d = await gql<{ cart: any }>(
            `query($id: ID!) { cart(id: $id) { ${CART_FIELDS} } }`,
            { id },
        );
        // A cart that was checked out (or expired) comes back null.
        return d.cart ? mapCart(d.cart) : null;
    },
    async add(cart, merchandiseId, quantity) {
        const lines = [{ merchandiseId, quantity }];
        if (cart) {
            const d = await gql<{ cartLinesAdd: Mut }>(
                `mutation($id: ID!, $lines: [CartLineInput!]!) {
                    cartLinesAdd(cartId: $id, lines: $lines) { cart { ${CART_FIELDS} } userErrors { message } }
                }`,
                { id: cart.id, lines },
            );
            return unwrap(d.cartLinesAdd);
        }
        const d = await gql<{ cartCreate: Mut }>(
            `mutation($lines: [CartLineInput!]!) {
                cartCreate(input: { lines: $lines }) { cart { ${CART_FIELDS} } userErrors { message } }
            }`,
            { lines },
        );
        return unwrap(d.cartCreate);
    },
    async update(cart, lineId, quantity) {
        const d = await gql<{ cartLinesUpdate: Mut }>(
            `mutation($id: ID!, $lines: [CartLineUpdateInput!]!) {
                cartLinesUpdate(cartId: $id, lines: $lines) { cart { ${CART_FIELDS} } userErrors { message } }
            }`,
            { id: cart.id, lines: [{ id: lineId, quantity }] },
        );
        return unwrap(d.cartLinesUpdate);
    },
    async remove(cart, lineId) {
        const d = await gql<{ cartLinesRemove: Mut }>(
            `mutation($id: ID!, $ids: [ID!]!) {
                cartLinesRemove(cartId: $id, lineIds: $ids) { cart { ${CART_FIELDS} } userErrors { message } }
            }`,
            { id: cart.id, ids: [lineId] },
        );
        return unwrap(d.cartLinesRemove);
    },
};

// Demo: the cart "id" is the localStorage payload itself — a JSON list of
// { v: variantId, q: quantity } — and a line's id is its variant id.
interface DemoEntry {
    title: string;
    variantTitle: string;
    handle: string;
    image: string | null;
    multiply?: boolean;
    amount: number;
    currency: string;
}
function demoCatalog(): Record<string, DemoEntry> {
    try {
        return JSON.parse(document.getElementById("demo-catalog")?.textContent ?? "{}");
    } catch {
        return {};
    }
}
type DemoLine = { v: string; q: number };
function demoCart(lines: DemoLine[]): Cart | null {
    const cat = demoCatalog();
    const known = lines.filter((l) => cat[l.v] && l.q > 0);
    if (!known.length) return null;
    const currency = cat[known[0].v].currency;
    const total = known.reduce((n, l) => n + cat[l.v].amount * l.q, 0);
    return {
        id: JSON.stringify(known),
        checkoutUrl: "",
        totalQuantity: known.reduce((n, l) => n + l.q, 0),
        subtotal: `${total} ${currency}`,
        lines: known.map((l) => ({
            id: l.v,
            quantity: l.q,
            title: cat[l.v].title,
            variantTitle: cat[l.v].variantTitle,
            handle: cat[l.v].handle,
            image: cat[l.v].image,
            multiply: cat[l.v].multiply,
            price: `${cat[l.v].amount * l.q} ${cat[l.v].currency}`,
        })),
    };
}
const demoLines = (cart: Cart | null): DemoLine[] =>
    cart ? cart.lines.map((l) => ({ v: l.id, q: l.quantity })) : [];

const demoBackend: Backend = {
    async load(id) {
        try {
            return demoCart(JSON.parse(id));
        } catch {
            return null;
        }
    },
    async add(cart, v, q) {
        const lines = demoLines(cart);
        const hit = lines.find((l) => l.v === v);
        if (hit) hit.q += q;
        else lines.push({ v, q });
        const next = demoCart(lines);
        if (!next) throw new Error("Unknown product");
        return next;
    },
    async update(cart, v, q) {
        return demoCart(demoLines(cart).map((l) => (l.v === v ? { v, q } : l)))!;
    },
    async remove(cart, v) {
        return demoCart(demoLines(cart).filter((l) => l.v !== v))!;
    },
};

const isDemo = () =>
    document.querySelector<HTMLMetaElement>('meta[name="cart-mode"]')?.content === "demo";
const backend = (): Backend => (isDemo() ? demoBackend : shopifyBackend);

// ── State ────────────────────────────────────────────────────────────────
let cart: Cart | null = null;

const storage = {
    get: () => {
        try {
            return localStorage.getItem(STORAGE_KEY);
        } catch {
            return null;
        }
    },
    set: (id: string | null) => {
        try {
            if (id) localStorage.setItem(STORAGE_KEY, id);
            else localStorage.removeItem(STORAGE_KEY);
        } catch {}
    },
};

function commit(next: Cart | null) {
    cart = next;
    storage.set(next?.id ?? null);
    render();
    document.dispatchEvent(new CustomEvent("cart:change", { detail: cart }));
}

async function load() {
    const id = storage.get();
    if (!id) return commit(null);
    try {
        commit(await backend().load(id));
    } catch (e) {
        console.warn("[cart] load failed", e);
    }
}

export async function addToCart(merchandiseId: string, quantity = 1) {
    commit(await backend().add(cart, merchandiseId, quantity));
    openCart();
}

async function setQuantity(lineId: string, quantity: number) {
    if (!cart) return;
    commit(
        quantity <= 0
            ? await backend().remove(cart, lineId)
            : await backend().update(cart, lineId, quantity),
    );
    if (!cart?.totalQuantity) closeCart();
}

// ── Rendering ────────────────────────────────────────────────────────────
const esc = (s: string) =>
    s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function render() {
    const qty = cart?.totalQuantity ?? 0;
    document.querySelectorAll<HTMLElement>("[data-cart-count]").forEach((el) => {
        el.textContent = String(qty);
    });
    document.querySelectorAll<HTMLElement>("[data-cart-toggle]").forEach((el) => {
        el.hidden = false;
    });

    const list = document.getElementById("cart-lines");
    const subtotal = document.getElementById("cart-subtotal");
    const checkout = document.getElementById("cart-checkout") as HTMLAnchorElement | null;
    if (!list) return;

    list.innerHTML = (cart?.lines ?? [])
        .map(
            (l) => `
        <li class="cart-line grid grid-cols-[4.5rem_minmax(0,1fr)] gap-s" data-line="${esc(l.id)}">
            <a href="/shop/${esc(l.handle)}" class="block aspect-[4/5] bg-tile">
                ${l.image ? `<img src="${esc(l.image)}" alt="" class="w-full h-full object-cover${l.multiply ? " mix-blend-multiply" : ""}" loading="lazy" />` : ""}
            </a>
            <div class="flex min-w-0 flex-col justify-between">
                <div class="min-w-0 break-words">
                    <p>${esc(l.title)}</p>
                    ${l.variantTitle !== "Default Title" ? `<p class="text-muted">${esc(l.variantTitle)}</p>` : ""}
                    <p>${esc(l.price)}</p>
                </div>
                <div class="flex items-center gap-2xs text-2xs">
                    <button type="button" data-qty="${l.quantity - 1}" class="h-11 w-11 rounded-full bg-tile cursor-pointer hover:bg-ink hover:text-white transition-colors lg:h-[1.375rem] lg:w-[1.375rem]" aria-label="Decrease quantity">−</button>
                    <span class="min-w-4 text-center">${l.quantity}</span>
                    <button type="button" data-qty="${l.quantity + 1}" class="h-11 w-11 rounded-full bg-tile cursor-pointer hover:bg-ink hover:text-white transition-colors lg:h-[1.375rem] lg:w-[1.375rem]" aria-label="Increase quantity">+</button>
                    <button type="button" data-qty="0" class="ml-auto inline-flex min-h-11 items-center underline cursor-pointer text-muted hover:text-ink lg:min-h-0">Remove</button>
                </div>
            </div>
        </li>`,
        )
        .join("");

    if (subtotal) subtotal.textContent = cart?.subtotal ?? "";
    if (checkout && cart) {
        // Demo mode has nowhere to check out; the click handler explains.
        checkout.href = cart.checkoutUrl || "#";
        checkout.toggleAttribute("data-demo", !cart.checkoutUrl);
    }
}

// ── Open / close ─────────────────────────────────────────────────────────
function panelEls() {
    const panel = document.getElementById("cart-panel");
    const veil = document.getElementById("cart-veil");
    return { panel, veil };
}

let cartReturnFocus: HTMLElement | null = null;

export function openCart() {
    const { panel, veil } = panelEls();
    if (!panel || !veil || !panel.hidden) return;
    cartReturnFocus = document.activeElement as HTMLElement | null;
    document.documentElement.style.overflow = "hidden";
    panel.hidden = false;
    veil.hidden = false;
    flicker([veil], { sort: false });
    flicker(panel.querySelectorAll<HTMLElement>("[data-cart-flicker], .cart-line"));
    panel.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
}

export function closeCart() {
    const { panel, veil } = panelEls();
    if (!panel || !veil || panel.hidden) return;
    flickerOut(
        [...panel.querySelectorAll<HTMLElement>("[data-cart-flicker], .cart-line"), veil],
        () => {
            panel.hidden = true;
            veil.hidden = true;
            document.documentElement.style.overflow = "";
            cartReturnFocus?.focus({ preventScroll: true });
        },
    );
}

// ── Wiring ───────────────────────────────────────────────────────────────
declare global {
    interface Window {
        __obCartWired?: boolean;
    }
}

if (!window.__obCartWired) {
    window.__obCartWired = true;

    // Delegated, so it survives page swaps and re-rendered lines.
    document.addEventListener("click", async (e) => {
        const t = e.target as HTMLElement;
        if (t.closest("[data-cart-toggle]")) {
            e.preventDefault();
            const { panel } = panelEls();
            panel?.hidden ? openCart() : closeCart();
            return;
        }
        if (t.closest("[data-cart-close]") || t.id === "cart-veil") {
            closeCart();
            return;
        }
        if (t.closest("#cart-checkout[data-demo]")) {
            e.preventDefault();
            const note = document.getElementById("cart-demo-note");
            if (note) {
                note.hidden = false;
                flicker([note]);
            }
            return;
        }
        const qtyBtn = t.closest<HTMLButtonElement>("#cart-panel [data-qty]");
        if (qtyBtn) {
            const line = qtyBtn.closest<HTMLElement>("[data-line]")?.dataset.line;
            if (!line) return;
            qtyBtn.disabled = true;
            try {
                await setQuantity(line, Number(qtyBtn.dataset.qty));
            } catch (err) {
                console.warn("[cart] update failed", err);
                qtyBtn.disabled = false;
            }
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeCart();
            return;
        }
        if (e.key !== "Tab") return;
        const { panel } = panelEls();
        if (!panel || panel.hidden) return;
        const focusables = Array.from(
            panel.querySelectorAll<HTMLElement>(
                "a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])",
            ),
        ).filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    });

    // Fetch once on boot; on later navigations the header + panel persist,
    // so a re-render is enough to repaint any new [data-cart-count].
    load();
    document.addEventListener("astro:page-load", render);
    // Coming back from Shopify checkout via the back button restores a
    // bfcache'd page — refetch so a completed order clears the cart.
    window.addEventListener("pageshow", (e) => {
        if (e.persisted) load();
    });
}
