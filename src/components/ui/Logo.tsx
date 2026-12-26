import { useId } from 'react';

interface LogoProps {
  variant?: 'full' | 'iconOnly';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
  wordmarkAccent?: 'amber' | 'coral';
}

const SIZE_MAP = {
  xs: { box: 26, text: 'text-sm', gap: 'gap-2' },
  sm: { box: 32, text: 'text-base', gap: 'gap-2.5' },
  md: { box: 38, text: 'text-lg', gap: 'gap-2.5' },
  lg: { box: 52, text: 'text-2xl', gap: 'gap-3' },
  xl: { box: 84, text: 'text-4xl', gap: 'gap-4' },
} as const;

export function Logo({
  variant = 'full',
  size = 'md',
  animated = false,
  className = '',
  wordmarkAccent = 'amber',
}: LogoProps) {
  const uid = useId().replace(/:/g, '');
  const dims = SIZE_MAP[size];

  const coralId = `cy-coral-${uid}`;
  const amberId = `cy-amber-${uid}`;
  const tealId = `cy-teal-${uid}`;
  const indigoId = `cy-indigo-${uid}`;
  const ringId = `cy-ring-${uid}`;

  const icon = (
    <svg
      width={dims.box}
      height={dims.box}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 overflow-visible"
      aria-hidden={variant === 'full'}
      role={variant === 'iconOnly' ? 'img' : undefined}
      aria-label={variant === 'iconOnly' ? 'ChaarYaar' : undefined}
    >
      <defs>
        <linearGradient id={coralId} x1="6" y1="6" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7AA2" />
          <stop offset="100%" stopColor="#FF5C8D" />
        </linearGradient>
        <linearGradient id={amberId} x1="36" y1="6" x2="58" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient id={tealId} x1="36" y1="36" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#14B8A6" />
        </linearGradient>
        <linearGradient id={indigoId} x1="6" y1="36" x2="28" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id={ringId} x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF5C8D" stopOpacity="0.8" />
          <stop offset="35%" stopColor="#FBBF24" stopOpacity="0.9" />
          <stop offset="68%" stopColor="#14B8A6" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {/* Dark rounded housing plate */}
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#0B0F1A" stroke="#1E293B" strokeWidth="1.5" />

      {/* Four symmetrical 4-player room nodes */}
      <rect
        x="8"
        y="8"
        width="21"
        height="21"
        rx="7.5"
        fill={`url(#${coralId})`}
        className={animated ? 'animate-cy-node-1' : undefined}
        style={{ transformOrigin: '18.5px 18.5px' }}
      />
      <rect
        x="35"
        y="8"
        width="21"
        height="21"
        rx="7.5"
        fill={`url(#${amberId})`}
        className={animated ? 'animate-cy-node-2' : undefined}
        style={{ transformOrigin: '45.5px 18.5px' }}
      />
      <rect
        x="35"
        y="35"
        width="21"
        height="21"
        rx="7.5"
        fill={`url(#${tealId})`}
        className={animated ? 'animate-cy-node-3' : undefined}
        style={{ transformOrigin: '45.5px 45.5px' }}
      />
      <rect
        x="8"
        y="35"
        width="21"
        height="21"
        rx="7.5"
        fill={`url(#${indigoId})`}
        className={animated ? 'animate-cy-node-4' : undefined}
        style={{ transformOrigin: '18.5px 45.5px' }}
      />

      {/* Subtle corner seating glints */}
      <circle cx="15" cy="15" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />
      <circle cx="49" cy="15" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />
      <circle cx="49" cy="49" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />
      <circle cx="15" cy="49" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />

      {/* Central live soundwave / room hub ring */}
      <circle cx="32" cy="32" r="12.5" fill="#0B0F1A" stroke={`url(#${ringId})`} strokeWidth="2.2" />

      {/* Central play triangle representing live games, calls & music */}
      <path
        d="M29.4 26.8L37.4 32L29.4 37.2V26.8Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );

  if (variant === 'iconOnly') {
    return <span className={`inline-flex items-center justify-center ${className}`}>{icon}</span>;
  }

  return (
    <span className={`inline-flex items-center ${dims.gap} whitespace-nowrap shrink-0 ${className}`}>
      {icon}
      <span className={`font-display ${dims.text} font-extrabold tracking-tight leading-none`}>
        <span className="text-white">Chaar</span>
        <span className={wordmarkAccent === 'coral' ? 'text-[#FF5C8D]' : 'text-[#FBBF24]'}>
          Yaar
        </span>
      </span>
    </span>
  );
}
