import { deliveryEta, etaText, serviceName } from './deliveryEta';
import { fmtDate } from './orderStatus';

const DONE = ['delivered', 'completed', 'cancelled', 'returned'];

/**
 * What to promise for an order right now (customer + admin views):
 *  • shipped with a courier ETA      → the admin's date ("Courier ETA")
 *  • online order not paid yet       → a live preview "if paid now" (the same-day clock starts at payment)
 *  • otherwise                       → the ETA stored when the order was placed / paid
 * → { text, service, late, preview, courier } or null (delivered, cancelled, older orders without an ETA)
 */
export function orderEta(o, now = Date.now()) {
  if (!o || DONE.includes(o.status) || o.delivered_at) return null;
  if (o.shipment?.estimated_delivery) return { text: fmtDate(o.shipment.estimated_delivery, false), service: 'Courier ETA', late: false, preview: false, courier: true };
  if (!o.eta?.by) return null;
  if (o.eta.awaiting_payment && ['unpaid', 'failed'].includes(o.payment_status)) {
    const e = deliveryEta({ now, method: o.delivery_method, province: o.delivery_province, city: o.delivery_city, slot: o.delivery_method === 'pickup' ? '' : o.preferred_delivery_time });
    return { text: etaText(e, now), service: serviceName(e), late: false, preview: true, courier: false, same_day: e.same_day };
  }
  return { text: etaText(o.eta, now), service: serviceName(o.eta), late: new Date(o.eta.by).getTime() < now, preview: false, courier: false, same_day: o.eta.same_day };
}
