import { useId } from 'react';

interface CycCoinIconProps {
  className?: string;
}

/**
 * Branded ChaarYaar Coins (CYC) emblem — crisp geometric disc with
 * neon amber rim and subtle 4-point room spark inside.
 */
export function CycCoinIcon({ className = 'h-4 w-4' }: CycCoinIconProps) {
  const id = useId().replace(/:/g, '');
  const gradId = `cyc-g-${id}`;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill={`url(#${gradId})`} />
      <circle cx="12" cy="12" r="7.5" fill="#0B0F1A" fillOpacity="0.2" stroke="#FEF3C7" strokeOpacity="0.7" strokeWidth="1" />
      <path
        d="M12 6.8L13.5 10.5L17.2 12L13.5 13.5L12 17.2L10.5 13.5L6.8 12L10.5 10.5L12 6.8Z"
        fill="#FFFBEB"
      />
    </svg>
  );
}
