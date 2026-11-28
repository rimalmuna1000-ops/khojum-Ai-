import { useState } from 'react';

interface ToolLogoProps {
  name: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

const PALETTES = [
  'from-[#6D28D9]/15 to-[#8B5CF6]/20 text-[#6D28D9] dark:text-[#C4B5FD] border-[#6D28D9]/25 dark:border-[#8B5CF6]/35',
  'from-indigo-500/15 to-purple-500/20 text-indigo-700 dark:text-indigo-200 border-indigo-500/25 dark:border-indigo-400/35',
  'from-violet-500/15 to-fuchsia-500/20 text-violet-700 dark:text-violet-200 border-violet-500/25 dark:border-violet-400/35',
];

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function getPaletteIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % PALETTES.length;
}

export function ToolLogo({ name, logoUrl, size = 'md' }: ToolLogoProps) {
  const [hasError, setHasError] = useState(false);

  const sizeClass =
    size === 'lg'
      ? 'h-16 w-16 rounded-2xl text-xl'
      : size === 'sm'
        ? 'h-9 w-9 rounded-lg text-xs'
        : 'h-11 w-11 rounded-xl text-sm';

  if (!logoUrl || hasError) {
    const palette = PALETTES[getPaletteIndex(name)];
    return (
      <div
        aria-hidden="true"
        className={`${sizeClass} shrink-0 flex items-center justify-center font-bold tracking-tight bg-gradient-to-br ${palette} border select-none`}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 flex items-center justify-center bg-[#FFFFFF] dark:bg-[#251E42] border border-slate-200 dark:border-[#342A5E] overflow-hidden p-1.5`}
    >
      <img
        src={logoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="h-full w-full object-contain rounded-md"
        loading="lazy"
      />
    </div>
  );
}
