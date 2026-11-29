import { useTheme } from '../context/ThemeContext';
import { SunIcon, MoonIcon } from './Icons';

/** Header light/dark switch: shows a sun in light mode and a moon in dark mode. */
export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={dark}
      className={`group relative flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-fg ${className}`}
    >
      <SunIcon className={`absolute h-[20px] w-[20px] transition-all duration-300 ${dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'}`} />
      <MoonIcon className={`absolute h-[19px] w-[19px] transition-all duration-300 ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0'}`} />
    </button>
  );
}
