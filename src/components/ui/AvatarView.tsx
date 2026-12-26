import { AVATAR_PRESETS } from '../../types/game';

interface AvatarViewProps {
  avatarId: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  speaking?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-16 w-16 text-lg',
};

export function AvatarView({ avatarId, name, size = 'md', speaking = false, className = '' }: AvatarViewProps) {
  const preset = AVATAR_PRESETS.find((a) => a.id === avatarId) ?? AVATAR_PRESETS[0];
  const displayInitials = name
    ? name
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : preset.initials;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold tracking-wide text-white select-none transition-transform duration-150 ${SIZE_MAP[size]} ${
        speaking ? 'animate-speaker-ring ring-2 ring-emerald-400' : 'ring-1 ring-white/15'
      } ${className}`}
      style={{
        background: `linear-gradient(135deg, ${preset.bgFrom}, ${preset.bgTo})`,
      }}
      title={name ?? preset.label}
    >
      <span className="drop-shadow-sm">{displayInitials || preset.initials}</span>
    </div>
  );
}
