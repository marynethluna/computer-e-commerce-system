/** Project A "How Harvest-on-Demand Works" strip, adapted to the PC-parts order flow. */
const STEPS = [
  ['🛒', 'You Order', 'Browse & place order'],
  ['✅', 'Confirmed', 'Payment verified'],
  ['🔧', 'Tested', 'Quality-checked'],
  ['📦', 'Pack', 'Bubble-wrapped'],
  ['🏠', 'Deliver', 'Same-day'],
];

export default function HowItWorks() {
  return (
    <section className="mt-10 border-y border-line-soft bg-white py-10">
      <div className="mx-auto max-w-7xl px-6 text-center">
        <h2 className="mb-8 text-2xl font-black">How Ordering Works</h2>
        <div className="flex flex-wrap items-start justify-center gap-2 lg:gap-3">
          {STEPS.map((s, i) => (
            <div key={s[1]} className="contents">
              <div className="w-[100px] rounded-xl bg-page p-4 text-center sm:w-[120px]">
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-mint text-xl">{s[0]}</div>
                <p className="text-xs font-black">{s[1]}</p>
                <p className="mt-0.5 text-[10px] text-muted">{s[2]}</p>
              </div>
              {i < STEPS.length - 1 && <span className="self-center text-xl font-black text-mint-border">→</span>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
