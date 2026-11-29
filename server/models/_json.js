/** Shared toJSON: expose `id`, hide `_id`. */
export const withId = { transform(_d, ret) { ret.id = ret._id; delete ret._id; return ret; } };
export const stamps = { createdAt: 'created_at', updatedAt: 'updated_at' };
