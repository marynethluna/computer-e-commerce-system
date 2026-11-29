import { useState } from 'react';
import { OrdersAPI } from './api';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';

/** Mirrors server/services/reviewService.js RECEIVABLE_STATUSES. */
export const canReceive = (status) => ['ready', 'delivered'].includes(String(status).toLowerCase());

/** POST /api/orders/:n/cancel – only while the order is still "Order placed" (active). */
export function useCancelOrder(onDone) {
  const confirm = useConfirm();
  const { showToast } = useToast();
  const [cancelling, setBusy] = useState(null);
  const cancel = async (orderNumber) => {
    const ok = await confirm({
      title: `Cancel order ${orderNumber}?`,
      message: 'Your reserved items will be released back to stock. This cannot be undone.',
      confirmText: 'Yes, cancel order',
      danger: true,
    });
    if (!ok) return;
    setBusy(orderNumber);
    try {
      const d = await OrdersAPI.cancel(orderNumber, 'Cancelled by customer');
      onDone(d.order);
      showToast(d.message || 'Your order has been cancelled.', true, 'Order cancelled');
    } catch (e) {
      showToast(e.message, false);
    } finally {
      setBusy(null);
    }
  };
  return { cancel, cancelling };
}
