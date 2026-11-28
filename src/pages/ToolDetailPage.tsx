import { useMemo } from 'react';
import { ArrowLeft, ArrowUpRight, Check, Heart } from 'lucide-react';
import type { AITool, Category } from '../types/tool';
import { ToolLogo } from '../components/ToolLogo';
import { ToolCard } from '../components/ToolCard';

interface ToolDetailPageProps {
  slug: string;
  tools: AITool[];
  categories: Category[];
  favorites: string[];
  onToggleFavorite: (toolId: string) => void;
  onOpenDetails: (slug: string) => void;
  onNavigate: (route: string) => void;
}

export function ToolDetailPage({
  slug,
  tools,
  categories,
  favorites,
  onToggleFavorite,
  onOpenDetails,
  onNavigate,
}: ToolDetailPageProps) {
  const tool = useMemo(() => tools.find((item) => item.slug === slug), [tools, slug]);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.slug, cat])),
    [categories],
  );

  if (!tool) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8 text-center">
        <h1 className="text-2xl font-bold text-[#171329] dark:text-[#FFFFFF]">Tool not found</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          The requested AI tool does not exist in our verified directory.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/explore')}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#6D28D9] dark:bg-[#8B5CF6] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore AI</span>
        </button>
      </div>
    );
  }

  const category = categoryMap.get(tool.categorySlug);
  const categoryName = category ? category.name : tool.categorySlug;
  const isFav = favorites.includes(tool.id);
  const safeWebsiteUrl = /^https?:\/\//i.test(tool.websiteUrl) ? tool.websiteUrl : '#';

  const relatedTools = tools
    .filter((item) => item.categorySlug === tool.categorySlug && item.id !== tool.id)
    .slice(0, 3);

  const discoveredLabel = (tool.discoveredAt || tool.createdAt).slice(0, 10);
  const verifiedLabel = (tool.lastVerifiedAt || tool.createdAt).slice(0, 10);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 space-y-14">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/explore')}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#171329] dark:text-slate-300 dark:hover:text-[#FFFFFF] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore AI</span>
        </button>

        <div className="mt-6 rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <ToolLogo name={tool.name} logoUrl={tool.logoUrl} size="lg" />
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#171329] dark:text-[#FFFFFF]">
                  {tool.name}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                  <span>{categoryName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#6D28D9] dark:text-[#C4B5FD]">
                    {tool.pricing}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {tool.domain}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(tool.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                  isFav
                    ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                    : 'border-slate-300 bg-[#FFFFFF] text-[#171329] hover:bg-slate-100 dark:border-[#342A5E] dark:bg-[#111019] dark:text-[#FFFFFF] dark:hover:bg-[#251E42]'
                }`}
              >
                <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                <span>{isFav ? 'Remove from favorites' : 'Save to favorites'}</span>
              </button>

              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <span>Official website</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 border-t border-slate-200 dark:border-[#2E2550] pt-6">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Category</p>
              <p className="mt-1 text-sm font-medium text-[#171329] dark:text-[#FFFFFF]">
                {categoryName}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Pricing</p>
              <p className="mt-1 text-sm font-medium text-[#171329] dark:text-[#FFFFFF]">
                {tool.pricing}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Official domain</p>
              <p className="mt-1 text-sm font-mono text-slate-700 dark:text-slate-200">
                {tool.domain}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Discovery source</p>
              <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-200">
                {tool.discoverySource || 'Official Catalog'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Verified on</p>
              <p className="mt-1 text-sm font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {verifiedLabel || discoveredLabel}
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8 border-t border-slate-200 dark:border-[#2E2550] pt-8">
            <div className="lg:col-span-2">
              <h2 className="text-lg font-semibold text-[#171329] dark:text-[#FFFFFF]">Overview</h2>
              <p className="mt-3 text-base leading-relaxed text-slate-700 dark:text-slate-200">
                {tool.fullDescription}
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-[#171329] dark:text-[#FFFFFF]">
                Key Capabilities
              </h2>
              <ul className="mt-3 space-y-2.5">
                {tool.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9] dark:text-[#8B5CF6]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {relatedTools.length > 0 && (
        <section>
          <h2 className="text-2xl font-bold text-[#171329] dark:text-[#FFFFFF] mb-6">
            Related Tools in this Category
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {relatedTools.map((rel) => (
              <ToolCard
                key={rel.id}
                tool={rel}
                category={categoryMap.get(rel.categorySlug)}
                isFavorite={favorites.includes(rel.id)}
                onToggleFavorite={onToggleFavorite}
                onOpenDetails={onOpenDetails}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
