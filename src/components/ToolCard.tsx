import { ArrowUpRight, Heart } from 'lucide-react';
import type { AITool, Category } from '../types/tool';
import { ToolLogo } from './ToolLogo';

interface ToolCardProps {
  tool: AITool;
  category?: Category;
  isFavorite: boolean;
  onToggleFavorite: (toolId: string) => void;
  onOpenDetails: (slug: string) => void;
}

export function ToolCard({
  tool,
  category,
  isFavorite,
  onToggleFavorite,
  onOpenDetails,
}: ToolCardProps) {
  const categoryName = category ? category.name : tool.categorySlug;

  const pricingColorClass =
    tool.pricing === 'Free'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-500/15 dark:border-emerald-500/30'
      : tool.pricing === 'Freemium'
        ? 'text-[#6D28D9] bg-[#6D28D9]/10 border-[#6D28D9]/25 dark:text-[#C4B5FD] dark:bg-[#8B5CF6]/15 dark:border-[#8B5CF6]/35'
        : tool.pricing === 'Paid'
          ? 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-500/15 dark:border-amber-500/30'
          : 'text-slate-600 bg-slate-100 border-slate-200 dark:text-slate-300 dark:bg-slate-800/70 dark:border-slate-700';

  const safeWebsiteUrl = /^https?:\/\//i.test(tool.websiteUrl) ? tool.websiteUrl : '#';

  return (
    <article className="group flex flex-col justify-between rounded-2xl bg-[#F8FAFC] dark:bg-[#1B1530] border border-slate-200 dark:border-[#2E2550] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#6D28D9]/45 dark:hover:border-[#8B5CF6]/60">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <ToolLogo name={tool.name} logoUrl={tool.logoUrl} size="md" />
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#171329] dark:text-[#FFFFFF] truncate group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] transition-colors">
                {tool.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                {categoryName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleFavorite(tool.id)}
            aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            aria-pressed={isFavorite}
            className={`h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6] ${
              isFavorite
                ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-500/15 dark:border-rose-500/40 dark:text-rose-400'
                : 'bg-[#FFFFFF] border-slate-200 text-slate-500 hover:text-[#171329] dark:bg-[#111019]/70 dark:border-[#342A5E] dark:text-slate-300 dark:hover:text-[#FFFFFF]'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${pricingColorClass}`}
          >
            {tool.pricing}
          </span>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
            {tool.domain}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200 line-clamp-2 min-h-[2.75rem]">
          {tool.shortDescription}
        </p>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-[#2E2550] flex items-center gap-2.5">
        <a
          href={safeWebsiteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6]"
        >
          <span>Official website</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
        </a>

        <button
          type="button"
          onClick={() => onOpenDetails(tool.slug)}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#171329] hover:bg-slate-100 dark:border-[#342A5E] dark:bg-[#111019]/70 dark:text-[#FFFFFF] dark:hover:bg-[#251E42] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6]"
        >
          Details
        </button>
      </div>
    </article>
  );
}
