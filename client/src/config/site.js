// Store identity. Layout, colours and components follow Project A (Luntiang H.A.P.A.G.);
// the catalogue is Project B (JanShop). Change these values to rebrand.
export const site = {
  name: 'JanShop',
  tagline: 'Gaming Gear & PC Components',
  subTagline: 'Powered by the Luntiang H.A.P.A.G. storefront',
  announcement: 'Message us for bulk PC builds  |  Order before 2 PM – Same-Day Delivery  |  JanShop',
  phone: '0998-572-1327',
  address: 'Nostalji Subd., Paliparan I, Dasmariñas, Cavite',
  mapsUrl: 'https://maps.app.goo.gl/mZ2NZzbCeGwh2M27A',
  hours: 'Open Everyday',
  year: 2026,
};

// Category metadata (Project B pages: monitor.php, gpu.php, cpu.php, ram.php, mouse.php)
export const CATEGORIES = [
  { slug: 'monitor', name: 'Monitor', title: 'Gaming Monitors', blurb: 'High-refresh displays for competitive and immersive gaming.', hero: '/images/products/herobanner.png', icon: 'monitor' },
  { slug: 'gpu', name: 'GPU', title: 'Graphics Cards', blurb: 'Choose from the latest NVIDIA GeForce and AMD Radeon graphics cards.', hero: '/images/products/gpuimage.jpg', icon: 'gpu' },
  { slug: 'cpu', name: 'CPU', title: 'Processors', blurb: 'Choose from our collection of high-performance processors.', hero: '/images/products/gpuimage.jpg', icon: 'cpu' },
  { slug: 'ram', name: 'RAM', title: 'Memory (RAM)', blurb: 'Fast DDR5 memory kits to keep every frame smooth.', hero: '/images/products/gpuimage.jpg', icon: 'ram' },
  { slug: 'mouse', name: 'Mouse', title: 'Gaming Mouse', blurb: 'Lightweight, precise and wireless – pick your weapon.', hero: '/images/products/gpuimage.jpg', icon: 'mouse' },
];
export const categoryBySlug = (slug) => CATEGORIES.find((c) => c.slug === String(slug).toLowerCase());
