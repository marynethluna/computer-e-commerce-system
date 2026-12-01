// Business constants ported from Project A (luntiang-hapag-laravel/app/Http/Controllers/CartController.php)
// + marketplace order settings (all overridable in server/.env).
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
export const settings = {
  get deliveryFee() { return Number(process.env.DELIVERY_FEE ?? 50); },
  get freeDeliveryKeyword() { return process.env.FREE_DELIVERY_KEYWORD ?? 'Paragon Village'; },
  /**
   * Stock reservation for unpaid GCash / Maya / bank-transfer orders: the order (and its reserved stock) is
   * cancelled and released automatically after this many hours. Decimals allowed (0.5 = 30 minutes).
   */
  get paymentDeadlineHours() { return num(process.env.PAYMENT_DEADLINE_HOURS, 24); },
  /** After a payment fails verification the customer gets at least this many hours to pay again. */
  get paymentRetryHours() { return num(process.env.PAYMENT_RETRY_HOURS, 12); },
  /**
   * Demo payment simulator (no real payment gateway is integrated). When on, customers can create a
   * clearly-labelled SIMULATED payment that still needs admin confirmation. Turn off in production.
   */
  get paymentSimulation() { return String(process.env.PAYMENT_SIMULATION ?? 'true').toLowerCase() !== 'false'; },
  /** Delivered orders the customer never confirms ("Order received") are confirmed automatically after this many days. */
  get autoCompleteDays() { return num(process.env.AUTO_COMPLETE_DAYS, 3); },
  /** Return / refund requests are accepted for this many days after the order is CONFIRMED as received (manually or automatically). */
  get returnWindowDays() { return num(process.env.RETURN_WINDOW_DAYS, 7); },
  /** Products at or below this stock level raise a low-stock alert when an order reserves them. */
  get lowStock() { return num(process.env.LOW_STOCK_ALERT, 5); },
  /** Where customers send online payments (shown in the "Pay now" dialog). */
  get paymentAccounts() {
    return {
      gcash: { label: 'GCash', name: process.env.STORE_ACCOUNT_NAME || 'HEXORA TECH', number: process.env.STORE_GCASH || '09123654789' },
      maya: { label: 'Maya', name: process.env.STORE_ACCOUNT_NAME || 'HEXORA TECH', number: process.env.STORE_MAYA || '09123654789' },
      bank_transfer: { label: process.env.STORE_BANK_NAME || 'BDO Unibank', name: process.env.STORE_ACCOUNT_NAME || 'HEXORA TECH', number: process.env.STORE_BANK_ACCOUNT || '0012 3456 7890' },
    };
  },
};
