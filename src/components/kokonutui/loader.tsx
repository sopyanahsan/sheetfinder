import type { CSSProperties, HTMLAttributes } from 'react';

// Port of the Kokonut UI "Loader" (Feedback collection, free/open-source) with the same props
// and ring geometry. Styling lives in src/styles/index.css (.sf-loader*) so SheetFinder does not
// depend on a Tailwind/shadcn setup.

interface LoaderProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> {
  title?: string;
  /** Pass an empty string to show the title alone. */
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASS = {
  sm: 'is-sm',
  md: 'is-md',
  lg: 'is-lg',
} as const;

const ringMask = (stops: string) => `radial-gradient(circle at 50% 50%, ${stops})`;

// Rings are tinted with `currentColor`, so one set covers light and dark mode and the loader
// can be recoloured via CSS.
const RINGS: { id: string; style: CSSProperties }[] = [
  {
    id: 'outer',
    style: {
      background: 'conic-gradient(from 0deg, transparent 0deg, currentColor 90deg, transparent 180deg)',
      mask: ringMask('transparent 35%, black 37%, black 39%, transparent 41%'),
      WebkitMask: ringMask('transparent 35%, black 37%, black 39%, transparent 41%'),
      opacity: 0.8,
      animationDuration: '3s',
    },
  },
  {
    id: 'primary',
    style: {
      background:
        'conic-gradient(from 0deg, transparent 0deg, currentColor 120deg, color-mix(in srgb, currentColor 50%, transparent) 240deg, transparent 360deg)',
      mask: ringMask('transparent 42%, black 44%, black 48%, transparent 50%'),
      WebkitMask: ringMask('transparent 42%, black 44%, black 48%, transparent 50%'),
      opacity: 0.9,
      animationDuration: '1.2s',
    },
  },
  {
    id: 'counter',
    style: {
      background:
        'conic-gradient(from 180deg, transparent 0deg, color-mix(in srgb, currentColor 60%, transparent) 45deg, transparent 90deg)',
      mask: ringMask('transparent 52%, black 54%, black 56%, transparent 58%'),
      WebkitMask: ringMask('transparent 52%, black 54%, black 56%, transparent 58%'),
      opacity: 0.35,
      animationDuration: '4s',
      animationDirection: 'reverse',
    },
  },
  {
    id: 'accent',
    style: {
      background:
        'conic-gradient(from 270deg, transparent 0deg, color-mix(in srgb, currentColor 40%, transparent) 20deg, transparent 40deg)',
      mask: ringMask('transparent 61%, black 62%, black 63%, transparent 64%'),
      WebkitMask: ringMask('transparent 61%, black 62%, black 63%, transparent 64%'),
      opacity: 0.5,
      animationDuration: '3.5s',
    },
  },
];

export default function Loader({
  title = 'Configuring your account...',
  subtitle = 'Please wait while we prepare everything for you',
  size = 'md',
  className,
  ...props
}: LoaderProps) {
  const sizeClass = SIZE_CLASS[size];
  return (
    <div className={`sf-loader ${sizeClass}${className ? ` ${className}` : ''}`} {...props}>
      <div aria-hidden="true" className="sf-loader-rings">
        {RINGS.map((ring) => (
          <div className="sf-loader-ring" key={ring.id} style={ring.style} />
        ))}
      </div>

      <output aria-live="polite" className="sf-loader-copy">
        <span className="sf-loader-title">{title}</span>
        {subtitle && <span className="sf-loader-subtitle">{subtitle}</span>}
      </output>
    </div>
  );
}

export type { LoaderProps };
