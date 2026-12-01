/**
 * HEXORA TECH store policies – single source for the home page, checkout, FAQ fallbacks and legal pages.
 * Fees here must match server/config/settings (deliveryFee = 50, freeDeliveryKeyword = 'Paragon Village').
 */
export const POLICIES = {
  supportEmail: 'support@hexoratech.ph',
  supportHours: 'Daily, 9:00 AM – 8:00 PM',
  storeHours: 'Daily, 9:00 AM – 8:00 PM',
  delivery: {
    fee: 50,
    freeZone: 'Paragon Village',
    sameDayCutoff: '2:00 PM',
    sameDayArea: ['Trece Martires', 'General Trias', 'Tanza', 'Naic', 'Indang', 'Amadeo', 'Dasmariñas'],
    deliveryWindow: '9:00 AM – 8:00 PM',
    nextDayArea: 'Metro Manila, Laguna and the rest of Cavite',
    provincial: '2–5 business days via partner courier for other covered provinces',
  },
  pickup: {
    fee: 0,
    prepTime: '30–60 minutes', // after the store sees the order (deliveryEta.js → pickupPrepMinutes)
    nextMorning: '10:00 AM',
    lastOrder: '6:00 PM',
    holdDays: 7,
    bring: 'Order number and a valid ID',
  },
  returnDays: 7,
  refundDays: '3–5 business days',
};
