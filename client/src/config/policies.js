/**
 * HEXORA TECH store policies – single source for the home page, checkout, FAQ fallbacks and legal pages.
 * Fees here must match server/config/settings (deliveryFee = 50, freeDeliveryKeyword = 'Nostalji').
 */
export const POLICIES = {
  supportEmail: 'support@hexoratech.ph',
  supportHours: 'Daily, 9:00 AM – 8:00 PM',
  storeHours: 'Daily, 9:00 AM – 8:00 PM',
  delivery: {
    fee: 50,
    freeZone: 'Nostalji Subdivision',
    sameDayCutoff: '2:00 PM',
    sameDayArea: ['Dasmariñas', 'Imus', 'Bacoor', 'General Trias', 'GMA', 'Silang', 'Carmona'],
    deliveryWindow: '9:00 AM – 8:00 PM',
    nextDayArea: 'Metro Manila, Laguna and the rest of Cavite',
    provincial: '2–5 business days via partner courier for other covered provinces',
  },
  pickup: {
    fee: 0,
    prepTime: '1–3 hours',
    lastOrder: '6:00 PM',
    holdDays: 7,
    bring: 'Order number and a valid ID',
  },
  returnDays: 7,
  refundDays: '3–5 business days',
};
