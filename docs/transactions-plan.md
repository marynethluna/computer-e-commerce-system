# Inventory, variations, payments & refunds – implementation plan

## 1. What already exists (inspected, reused)
| Area | Existing implementation | Gap |
|---|---|---|
| Stock reservation | `services/inventoryService.js` – checkout `reserve()` takes stock with a `stock ≥ qty` conditional `$inc` inside a transaction; `commit()` on seller confirmation; `release()` on cancel/expiry, guarded by `order.inventory_status` | Product-level only, no movement ledger, no variant stock, no "reserved" figure for the admin |
| Reservation expiry | `PAYMENT_DEADLINE_HOURS` + `services/orderJobs.js` (expire unpaid orders, release stock) | Hours only, failed payments not covered |
| Cart | Session cart `[{id, qty}]` (Project A port, `services/cartService.js`) + `CartItem` mirror | Keyed by product id → cannot hold two variants of one product |
| Order items | `{product_id, product_name, image, price, quantity, variation:''}` | No SKU, attributes or line subtotal |
| Payment | Fields on `Order` (`payment_status` unpaid/verifying/paid/cod_pending/refund_pending/refunded/voided, `payment_reference`, `paid_at`) | No payment records/history, no failed / partially refunded, COD marked paid on customer confirmation, no simulation flag |
| Refunds | `order.refund` sub-document (cancellations) and `return.refund` sub-document (returns) – two separate, unlinked records | No refund records, no partial-refund accounting, cancelled orders flip payment to `refund_pending` |
| Shipping | Manual courier/tracking entry, tracking events, ETA (`orderService.arrangeShipment/markShipped/trackingUpdate`) | Dates always "now", not labelled as manual |
| Gateway / courier API | **None integrated** (manual GCash/Maya/bank verification, manual courier updates) | Must be labelled as manual / simulated |

## 2. Data model changes (extend, no duplicates)
- **Product** (`models/Product.js`): `sku`, `variants[]` `{sku (unique), attributes[{name,value}], price, stock, image, is_active}`. Product `stock` = sum of active variant stock and `price` = lowest variant price (kept in sync atomically by the same `$inc`).
- **StockMovement** (new `models/StockMovement.js`): ledger of every stock change – product, SKU, signed quantity, balance after, type (`reserve`, `release`, `deduct`, `return_restock`, `adjustment`, `initial`), order / return reference, actor, timestamp. Unique `ref` key per order+type+SKU → the database itself rejects a second deduction/restore.
- **Order items**: + `sku`, `attributes`, `line_total` (`variation` label kept). `inventory_moves` + `sku`. Remove `order.refund` (migrated to Refund records).
- **Payment** (new `models/Payment.js`): one record per payment attempt – order, method, amount, reference, provider (`manual` | `simulated` | `cod`), status (`pending`, `paid`, `failed`, `partially_refunded`, `refunded`), paid date, verifier, refunded amount, history. Unique `(method, reference)`; at most one pending payment per order.
- **Refund** (new `models/Refund.js`): order, payment, optional return request, original payment reference, refund reference (unique), amount, reason, method, status (`requested`, `under_review`, `approved`, `rejected`, `processing`, `completed`, `failed`), request/processing/completion dates, responsible admin, history. Unique `source_key` (one refund per cancellation / return).
- **Order.payment_status** adds `failed`, `partially_refunded`; drops `refund_pending` (a cancelled paid order stays `paid` with an open Refund until it is completed). `verifying` = "Pending (verification)", `cod_pending` = "Pending (COD)".
- **ReturnRequest**: + `sku`, `variation`, `refund_id` (its `refund` sub-document is replaced by the linked Refund record).

## 3. Files
**Server – new:** `models/StockMovement.js`, `models/Payment.js`, `models/Refund.js`, `services/paymentService.js`, `services/refundService.js`, `data/product_variants.json`, `test/inventory.test.js`, `test/refund.test.js`.
**Server – changed:** `models/Product.js`, `models/Order.js`, `models/CartItem.js`, `models/ReturnRequest.js`, `services/inventoryService.js`, `services/cartService.js`, `services/mongoRepo.js`, `services/orderLifecycle.js`, `services/orderService.js`, `services/returnService.js`, `services/orderMigration.js`, `services/orderJobs.js`, `config/settings.js`, `controllers/checkoutController.js`, `controllers/cartController.js`, `controllers/productController.js`, `controllers/orderController.js`, `controllers/supportController.js`, `controllers/admin/catalogController.js`, `controllers/admin/ordersController.js`, `controllers/admin/serviceController.js`, `routes/api.js`, `routes/admin.js`, `seed.js`, `.env.example`.
**Client – changed:** `lib/api.js`, `lib/orderStatus.js`, `pages/ProductDetail.jsx` (variation picker), `components/ProductCard.jsx`, `pages/Cart.jsx`, `pages/Checkout.jsx`, `pages/Orders.jsx`, `pages/account/OrdersTab.jsx`, `components/OrderActions.jsx`, `components/OrderTimeline.jsx`, `components/ReturnsPanel.jsx`, `admin/pages/Products.jsx` (variants, reserved stock, stock history), `admin/pages/Orders.jsx` (payments, refunds, COD collection, shipment dates), `admin/pages/Service.jsx` (return refunds + refund records).

## 4. Stages
1. Inventory core: variants, ledger, variant-aware reserve/commit/release/restock, reserved figures, cart line keys, checkout snapshots, admin variant CRUD + stock adjustments.
2. Payments & refunds: records, statuses, simulated/manual providers, COD collection, refund workflow (partial, duplicate-proof), returns linked to refunds, migration of old sub-documents.
3. Shipping: manual shipment/delivery dates, "manually updated" labelling.
4. Backend tests (unit + end-to-end against a replica set: the 13 required scenarios), then the React screens, then browser QA.
