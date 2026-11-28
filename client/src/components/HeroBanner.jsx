import { Link } from 'react-router-dom';

// In-page anchors (#grid) must be plain <a> so the browser scrolls; routes use <Link>.
const Go = ({ to, ...rest }) => (to.startsWith('#') ? <a href={to} {...rest} /> : <Link to={to} {...rest} />);
import { ArrowRight, ArrowLong } from './Icons';

/**
 * Project B hero ("Find Your Favorite Products / GET GEAR AND ENJOY GAMING") rebuilt with
 * Project A's hero structure: rounded-2xl image panel, dark gradient overlay, pill badge,
 * premium white "Shop Now" pill with green arrow chip + glass secondary button.
 */
export default function HeroBanner({
  image = '/images/products/herobanner.png',
  badge = 'Gaming Gear · Same-Day Delivery',
  title = (<>Find Your Favorite Products<br />Get Gear and Enjoy Gaming</>),
  text = 'Shop the latest gadgets, monitors, GPUs, CPUs, RAM, and other gaming essentials at unbeatable prices.',
  primary = { to: '/products', label: 'Shop Now' },
  secondary = { to: '/about', label: 'Learn More' },
  compact = false,
}) {
  return (
    <div className={`relative mb-8 overflow-hidden rounded-2xl bg-[#03081F] ${compact ? 'h-[280px] sm:h-[300px]' : 'h-[340px] sm:h-[380px]'}`}>
      <img src={image} alt="" className="absolute inset-y-0 right-0 h-full w-full object-cover object-right sm:w-[70%] sm:object-contain" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />
      <div className="relative flex h-full flex-col justify-center px-6 text-white sm:px-10">
        <span className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-brand/85 px-3 py-1 text-xs font-black">{badge}</span>
        <h1 className="max-w-[560px] text-[26px] font-black uppercase leading-[1.15] tracking-[-.5px] sm:text-[34px]">{title}</h1>
        <p className="mt-3 max-w-[460px] text-sm text-white/90 sm:text-base">{text}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {primary && (
            <Go
              to={primary.to}
              className="group relative inline-flex items-center rounded-full bg-white py-1.5 pl-7 pr-1.5 text-[14px] font-black tracking-[-0.2px] text-brand-deep shadow-[0_10px_30px_rgba(0,0,0,0.22),0_1px_0_rgba(255,255,255,0.9)_inset] ring-1 ring-white/10 transition-all duration-300 ease-out hover:-translate-y-[1px] hover:bg-[#f6fef6] hover:shadow-[0_16px_40px_rgba(0,0,0,0.32)] active:translate-y-0 active:scale-[0.98]"
            >
              <span>{primary.label}</span>
              <span className="ml-3 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-white shadow-[0_4px_12px_rgba(23,97,31,0.35)] transition-all duration-300 group-hover:translate-x-0.5 group-hover:bg-brand-dark">
                <ArrowRight className="h-4 w-4" />
              </span>
            </Go>
          )}
          {secondary && (
            <Go
              to={secondary.to}
              className="group inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-[14px] font-bold text-white shadow-[0_2px_12px_rgba(0,0,0,0.12)] backdrop-blur-md transition-all duration-300 hover:border-white/40 hover:bg-white/20"
            >
              <span>{secondary.label}</span>
              <ArrowLong className="h-4 w-4 opacity-80 transition-transform duration-300 group-hover:translate-x-1" />
            </Go>
          )}
        </div>
      </div>
    </div>
  );
}
