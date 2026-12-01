import { Link } from 'react-router-dom';
import { POLICIES } from '../config/policies';
import { site } from '../config/site';
import { TruckIcon, StoreIcon, ClockIcon, PinIcon, CheckIcon, CashIcon } from './Icons';

const d = POLICIES.delivery;
const p = POLICIES.pickup;

function Row({ icon: Icon, label, children }) {
  return (
    <li className="flex gap-3 py-3">
      <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" />
      <div className="min-w-0 text-sm">
        <p className="font-medium text-fg">{label}</p>
        <p className="text-muted">{children}</p>
      </div>
    </li>
  );
}

/** Home → Delivery & Pick-Up details (cut-off, same-day terms, prep time, fees). */
export default function DeliveryInfo() {
  return (
    <section aria-labelledby="fulfil-title">
      <div className="mb-8 max-w-2xl">
        <p className="eyebrow mb-2">Delivery &amp; pick-up</p>
        <h2 id="fulfil-title" className="text-2xl font-semibold sm:text-3xl">Get your gear today</h2>
        <p className="mt-2 text-[15px] text-muted">Choose delivery or store pick-up at checkout. Every order is checked, sealed and packed with protective padding for graphics cards and monitors.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="card flex flex-col p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary-ink"><TruckIcon className="h-6 w-6" /></span>
            <div className="flex-1">
              <h3 className="text-lg font-semibold">Delivery</h3>
              <p className="text-xs text-muted">Riders out {d.deliveryWindow}</p>
            </div>
            <span className="rounded-full bg-subtle px-3 py-1 text-sm font-semibold">₱{d.fee} flat</span>
          </div>
          <ul className="mt-4 divide-y divide-line-soft">
            <Row icon={ClockIcon} label={`Same-day cut-off: ${d.sameDayCutoff}`}>Orders placed before {d.sameDayCutoff} (GCash, Maya and bank transfer: paid before {d.sameDayCutoff}) arrive the same day by 8:00 PM. After the cut-off they arrive the next day – your exact delivery date is shown at checkout.</Row>
            <Row icon={PinIcon} label="Same-day service area">{d.sameDayArea.join(', ')} (Cavite). Next-day for {d.nextDayArea}.</Row>
            <Row icon={CashIcon} label="Delivery fee">₱{d.fee} per order. <span className="font-medium text-success">Free</span> inside {d.freeZone} or with a free-delivery coupon such as FREESHIP.</Row>
            <Row icon={CheckIcon} label="On arrival">Inspect the seal with the rider. COD orders are paid upon handover, and an official receipt is included.</Row>
          </ul>
        </article>
        <article className="card flex flex-col p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary-ink"><StoreIcon className="h-6 w-6" /></span>
            <div className="flex-1">
              <h3 className="text-lg font-semibold">Store pick-up</h3>
              <p className="text-xs text-muted">{POLICIES.storeHours}</p>
            </div>
            <span className="rounded-full bg-success-soft px-3 py-1 text-sm font-semibold text-success">Free</span>
          </div>
          <ul className="mt-4 divide-y divide-line-soft">
            <Row icon={ClockIcon} label={`Ready in ${p.prepTime}`}>Counted from when the store sees your order – we'll notify you when it's packed. Orders placed after {p.lastOrder} are ready the next morning by {p.nextMorning}.</Row>
            <Row icon={PinIcon} label="Pick-up location">{site.address}. <a href={site.mapsUrl} target="_blank" rel="noreferrer" className="font-medium text-primary-ink hover:text-primary-hover">Get directions</a></Row>
            <Row icon={CheckIcon} label="What to bring">{p.bring}. Someone else picking up? Add their name in the order notes.</Row>
            <Row icon={StoreIcon} label={`Held for ${p.holdDays} days`}>Unclaimed orders are cancelled after {p.holdDays} days and prepaid amounts are refunded in full.</Row>
          </ul>
        </article>
      </div>
      <p className="mt-4 text-center text-sm text-muted">
        Questions about your area? <Link to="/faq" className="font-medium text-primary-ink hover:text-primary-hover">Read the delivery FAQ</Link> or call {site.phone}.
      </p>
    </section>
  );
}
