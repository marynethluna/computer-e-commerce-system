import { CartIcon, CheckBadgeIcon, WrenchIcon, BoxIcon, TruckIcon } from './Icons';

/** Ordering process strip (order → confirm → test → pack → deliver). */
const STEPS = [
  [CartIcon, 'You order', 'Browse and place your order online'],
  [CheckBadgeIcon, 'Confirmed', 'Payment verified by our team'],
  [WrenchIcon, 'Tested', 'Every part is quality-checked'],
  [BoxIcon, 'Packed', 'Securely packed and sealed'],
  [TruckIcon, 'Delivered', 'Same day for orders before 2 PM'],
];

export default function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="border-y border-line bg-subtle py-16">
      <div className="container-page">
        <div className="mx-auto mb-10 max-w-xl text-center">
          <p className="eyebrow mb-2">How ordering works</p>
          <h2 id="how-title" className="text-2xl font-semibold sm:text-[28px]">From checkout to your desk</h2>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map(([Icon, title, text], i) => (
            <li key={title} className="card relative p-5">
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary-ink">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="font-display text-sm font-medium text-faint">0{i + 1}</span>
              </div>
              <p className="mt-4 font-display font-semibold text-fg">{title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
