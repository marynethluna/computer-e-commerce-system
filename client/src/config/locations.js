/**
 * Province → city/municipality options for registration, addresses and checkout.
 * Covers HEXORA TECH's delivery area (Cavite same-day zone, Metro Manila & nearby CALABARZON / Central Luzon).
 * Add provinces here to expand coverage – the lists are plain data.
 */
export const LOCATIONS = {
  Cavite: ['Alfonso', 'Amadeo', 'Bacoor', 'Carmona', 'Cavite City', 'Dasmariñas', 'General Emilio Aguinaldo', 'General Mariano Alvarez', 'General Trias', 'Imus', 'Indang', 'Kawit', 'Magallanes', 'Maragondon', 'Mendez', 'Naic', 'Noveleta', 'Rosario', 'Silang', 'Tagaytay', 'Tanza', 'Ternate', 'Trece Martires'],
  'Metro Manila': ['Caloocan', 'Las Piñas', 'Makati', 'Malabon', 'Mandaluyong', 'Manila', 'Marikina', 'Muntinlupa', 'Navotas', 'Parañaque', 'Pasay', 'Pasig', 'Pateros', 'Quezon City', 'San Juan', 'Taguig', 'Valenzuela'],
  Laguna: ['Biñan', 'Cabuyao', 'Calamba', 'Los Baños', 'San Pablo', 'San Pedro', 'Santa Cruz', 'Santa Rosa', 'Bay', 'Calauan', 'Pagsanjan'],
  Batangas: ['Batangas City', 'Lipa', 'Tanauan', 'Santo Tomas', 'Nasugbu', 'Bauan', 'Calaca', 'Lemery', 'Rosario', 'San Jose'],
  Rizal: ['Antipolo', 'Angono', 'Binangonan', 'Cainta', 'Morong', 'Rodriguez', 'San Mateo', 'Tanay', 'Taytay', 'Teresa'],
  Bulacan: ['Malolos', 'Meycauayan', 'San Jose del Monte', 'Baliuag', 'Bocaue', 'Guiguinto', 'Marilao', 'Norzagaray', 'Plaridel', 'Santa Maria'],
  Pampanga: ['Angeles', 'San Fernando', 'Mabalacat', 'Apalit', 'Guagua', 'Lubao', 'Mexico', 'Porac'],
};
export const PROVINCES = Object.keys(LOCATIONS);
export const citiesOf = (province) => (LOCATIONS[province] ? [...LOCATIONS[province]].sort((a, b) => a.localeCompare(b)) : []);
