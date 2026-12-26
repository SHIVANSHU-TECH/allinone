import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackGradient?: string;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackGradient = 'from-slate-900 via-slate-800 to-amber-950',
  fallbackLabel,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${fallbackGradient} text-slate-300 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Gamepad2 className="h-10 w-10 text-amber-400/70 mb-2" />
        {fallbackLabel && <span className="font-display text-sm font-semibold tracking-wide text-slate-200">{fallbackLabel}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
