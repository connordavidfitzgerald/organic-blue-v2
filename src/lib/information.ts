// Copy for the Information + Contact pages (ported from v1).
// About section: the "Index" definitions become accordions under the about text.
export const aboutAccordions = [
    {
        term: "Organic",
        body: "The primal layer of human experience: learning through the senses, movement, and direct engagement with the natural world. It reflects our innate connection to ecosystems, the body, and the rhythms of the earth, grounding us in presence, calm, and sustainable ways of living.",
    },
    {
        term: "Blue",
        body: "The modern layer of human experience: learning through technology, built environments, and evolving systems that extend human capability. It represents innovation, networks, and the tools that guide progress toward more connected, sustainable, and human-centered futures.",
    },
    {
        term: "Reconnecting with the Organic",
        body: "The foundation where Organic Blue lives. It is not a return to the past, but a reawakening of the sensory intelligence already within us, awareness of the body, movement, environment, and natural rhythms often muted by modern life. By restoring this connection, technology, design, and innovation can operate with intention, creating a balanced state where contemporary systems and human instinct exist in harmony.",
    },
];

// FAQ section.
export const faqIntro =
    "Every Organic Blue piece is made to order, by one set of hands, in our studio in Montréal, Québec. Because each item is crafted individually rather than pulled from existing stock, please allow for production time before your order ships (see Production & Shipping Timelines below).";

export const faqAccordions = [
    {
        term: "Returns",
        body: "We do not accept returns or offer refunds, except in cases where an item arrives damaged. If your order arrives damaged, please contact us within 30 days of delivery with:\n\n- Your order number\n- Photos of the damaged item and packaging.\n\nWe will review your claim and arrange a resolution.",
    },
    {
        term: "Repairs",
        body: "We stand behind the quality of our work. If your item requires repair due to a manufacturing fault, we will repair it free of charge.\n\n- Repair cost: Free\n- Shipping cost: Customer is responsible for shipping the item to and from our studio\n\nTo initiate a repair, contact us with your order number and a description (and photos, if possible) of the issue.",
    },
    {
        term: "Exchanges",
        body: "We do not offer exchanges. Please review sizing, colour, and product details carefully before placing your order, as all sales are final.",
    },
    {
        term: "Shipping",
        body: "All orders ship via DHL Express International, depending on your selected shipping method at checkout.\n\n- All orders ship from Montréal, Québec, Canada\n- Tracking information will be provided once your order ships\n- International customers are responsible for any customs duties, taxes, or import fees applied by their country",
    },
    {
        term: "Production & Shipping Timelines",
        body: "Evening Sun Capsule\n\n- Production time: 3-4 weeks\n\nOrders placed for the Evening Sun capsule will be crafted to order throughout September, with all pieces shipping out on October 1, 2026. For questions about your order, repairs, or shipping, please contact us at info@organicblue000.com",
    },
];

// Contact section. Rendered as plain text links on desktop and as tappable rows
// in the mobile stack.
export const email = "info@organicblue000.com";
export const contactLinks = [
    { label: email, href: `mailto:${email}` },
    { label: "Instagram", href: "https://www.instagram.com/organicblue000" }, 
];

export const services = [
    "Research.",
    "Prototyping.",
    "Concepting.",
    "World Building.",
    "Creative Direction.",
    "Small batch production.",
    "Technical Product design.",
];

// Lightweight body formatting so accordion copy can mix paragraphs and bullets:
//   • a blank line starts a new paragraph
//   • a line starting with "- " becomes a bullet
export type Block = { type: "p"; text: string } | { type: "ul"; items: string[] };

export function parseBody(body: string): Block[] {
    const blocks: Block[] = [];
    let para: string[] = [];
    let list: string[] = [];
    const flushPara = () => {
        if (para.length) blocks.push({ type: "p", text: para.join(" ") });
        para = [];
    };
    const flushList = () => {
        if (list.length) blocks.push({ type: "ul", items: list });
        list = [];
    };
    for (const raw of body.split("\n")) {
        const line = raw.trim();
        if (line === "") {
            flushPara();
            flushList();
        } else if (line.startsWith("- ")) {
            flushPara();
            list.push(line.slice(2).trim());
        } else {
            flushList();
            para.push(line);
        }
    }
    flushPara();
    flushList();
    return blocks;
}

export const aboutIntro =
    "Organic Blue is a Montreal-based design studio working across technical garments, objects and spatial experiences. Our practice is built around a single question: How do the environments we move through shape the way we experience ourselves?";
