import { useEffect, useState } from 'react';
import { Logo } from './Logo';

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setExiting(true), 1450);
    const t2 = window.setTimeout(() => onDone(), 1900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0B0F1A] transition-opacity duration-450 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="Loading ChaarYaar"
    >
      {/* Subtle ambient radial glow reflecting the 4 ChaarYaar seats */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 38% 42%, rgba(255,92,141,0.14), transparent 36%), radial-gradient(circle at 62% 40%, rgba(251,191,36,0.12), transparent 34%), radial-gradient(circle at 60% 62%, rgba(20,184,166,0.12), transparent 36%), radial-gradient(circle at 40% 64%, rgba(99,102,241,0.14), transparent 38%)',
        }}
      />

      <div className="relative flex flex-col items-center gap-5 px-6 text-center animate-pop-in">
        <Logo variant="iconOnly" size="xl" animated />
        <div>
          <div className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
            <span className="text-white">Chaar</span>
            <span className="text-[#FBBF24]">Yaar</span>
          </div>
          <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-300">
            4 Friends. 1 Room. Endless Vibes.
          </p>
          <p className="mt-1 text-xs font-medium tracking-wide text-[#FF5C8D]">
            Play. Call. Vibe.
          </p>
        </div>

        {/* 4 sequential node indicators */}
        <div className="mt-2 flex items-center gap-2.5" aria-hidden="true">
          <span className="h-2 w-2 rounded-full bg-[#FF5C8D] animate-cy-node-1" />
          <span className="h-2 w-2 rounded-full bg-[#FBBF24] animate-cy-node-2" />
          <span className="h-2 w-2 rounded-full bg-[#14B8A6] animate-cy-node-3" />
          <span className="h-2 w-2 rounded-full bg-[#6366F1] animate-cy-node-4" />
        </div>
      </div>
    </div>
  );
}
