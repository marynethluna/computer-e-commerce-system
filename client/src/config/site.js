// Store identity – change these values to rebrand. Catalogue data comes from the API (MongoDB).
export const site = {
  name: 'HEXORA TECH',
  shortName: 'Hexora',
  tagline: 'Power Your Setup. Elevate Your Game.',
  description: 'Premium computer hardware and peripherals retailer.',
  phone: '0912-365-4789',
  phoneHref: 'tel:+639123654789',
  email: 'support@hexoratech.ph', // replace with the store's real support inbox
  address: 'Paragon Village, Brgy. Cabuco, Trece Martires City, Cavite',
  mapsUrl: 'https://maps.app.goo.gl/JnJHTQZuSWmaJBfe8',
  hours: 'Daily, 9:00 AM – 8:00 PM',
  year: 2026,
  // Replace with the store's real pages
  social: [
    { label: 'Facebook', href: 'https://www.facebook.com/joms.gacita', icon: 'facebook' },
    { label: 'Find us on Google Maps', href: 'https://maps.app.goo.gl/JnJHTQZuSWmaJBfe8', icon: 'map' },
  ],
};

// Category metadata – `name` must match the product.category values stored in MongoDB.
export const CATEGORIES = [
  { slug: 'cpu', name: 'CPU', title: 'Processors', short: 'Processors', blurb: 'Intel Core and AMD Ryzen processors for gaming, creation and everyday performance.', icon: 'cpu' },
  { slug: 'gpu', name: 'GPU', title: 'Graphics Cards', short: 'Graphics Cards', blurb: 'NVIDIA GeForce and AMD Radeon graphics cards for high-refresh gaming and AI workloads.', icon: 'gpu' },
  { slug: 'ram', name: 'RAM', title: 'Memory', short: 'Memory', blurb: 'Fast DDR5 memory kits from Corsair, G.Skill, Kingston and more.', icon: 'ram' },
  { slug: 'monitor', name: 'Monitor', title: 'Monitors', short: 'Monitors', blurb: 'High-refresh gaming and productivity displays from Samsung, LG, MSI and AOC.', icon: 'monitor' },
  { slug: 'keyboard', name: 'Keyboard', title: 'Keyboards', short: 'Keyboards', blurb: 'Mechanical keyboards from Redragon, Keychron, Logitech, HyperX and more, from 60% to full-size.', icon: 'keyboard' },
  { slug: 'mouse', name: 'Mouse', title: 'Mice', short: 'Mice', blurb: 'Lightweight wireless and precision mice for gaming and productivity.', icon: 'mouse' },
  { slug: 'headset', name: 'Headset', title: 'Headsets & Audio', short: 'Headsets', blurb: 'Wired and wireless headsets from Redragon, HyperX, Logitech, Razer and SteelSeries.', icon: 'headset' },
];
export const categoryBySlug = (slug) => CATEGORIES.find((c) => c.slug === String(slug).toLowerCase() || c.name.toLowerCase() === String(slug).toLowerCase());
