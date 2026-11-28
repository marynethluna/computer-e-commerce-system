/** In-memory implementation of the repo interface – used ONLY by unit tests (no database needed). */
export function createMemoryRepo(products, { promos = [], claims = [], addresses = {} } = {}) {
  const byId = new Map(products.map((p) => [p.id, { _id: p.id, is_active: true, stock_multiplier: 1, ...p }]));
  const dbCarts = new Map();
  return {
    dbCarts,
    async findActiveProduct(id) { const p = byId.get(id); return p && p.is_active ? p : null; },
    async findProduct(id) { return byId.get(Number(id)) ?? null; },
    async findProductsByIds(ids) { return new Map(ids.filter((i) => byId.has(i)).map((i) => [i, byId.get(i)])); },
    async getDefaultAddress(userId) { return addresses[userId] ?? null; },
    async validClaimedPromo(userId, code) {
      if (!userId || !code) return null;
      const p = promos.find((x) => x.code === code && x.is_active !== false);
      if (!p) return null;
      const c = claims.find((x) => x.user_id === userId && x.code === code);
      if (!c || c.used_at) return null;
      return p;
    },
    async listClaimedCoupons(userId) {
      return claims.filter((c) => c.user_id === userId && !c.used_at).map((c) => promos.find((p) => p.code === c.code)).filter(Boolean);
    },
    async syncToDb(userId, cart) { dbCarts.set(userId, cart.map((i) => ({ ...i }))); },
    async loadFromDb(userId) { return (dbCarts.get(userId) || []).map((i) => ({ ...i })); },
  };
}
