import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { AITool, Category, PricingModel, SortOption } from '../types/tool';
import { ToolCard } from '../components/ToolCard';
import { CategoryIcon } from '../components/CategoryIcon';
import { ToolLogo } from '../components/ToolLogo';

interface HomePageProps {
  tools: AITool[];
  categories: Category[];
  favorites: string[];
  onToggleFavorite: (toolId: string) => void;
  onOpenDetails: (slug: string) => void;
  onExploreWith: (opts: {
    query?: string;
    categorySlug?: string;
    pricing?: PricingModel | 'all';
    sort?: SortOption;
  }) => void;
  onNavigate: (route: string) => void;
}

export function HomePage({
  tools,
  categories,
  favorites,
  onToggleFavorite,
  onOpenDetails,
  onExploreWith,
  onNavigate,
}: HomePageProps) {
  const [heroSearch, setHeroSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.slug, cat])),
    [categories],
  );

  const toolCountsByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tool of tools) {
      counts.set(tool.categorySlug, (counts.get(tool.categorySlug) ?? 0) + 1);
    }
    return counts;
  }, [tools]);

  const liveSuggestions = useMemo(() => {
    const q = heroSearch.trim().toLowerCase();
    if (!q) return [];
    return tools
      .filter(
        (tool) =>
          tool.name.toLowerCase().includes(q) ||
          tool.domain.toLowerCase().includes(q) ||
          tool.shortDescription.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [heroSearch, tools]);

  const featuredTools = useMemo(
    () => tools.filter((tool) => tool.isFeatured).slice(0, 6),
    [tools],
  );

  const recentTools = useMemo(
    () =>
      [...tools]
        .sort(
          (a, b) =>
            new Date(b.discoveredAt || b.createdAt).getTime() -
            new Date(a.discoveredAt || a.createdAt).getTime(),
        )
        .slice(0, 6),
    [tools],
  );

  const freeTools = useMemo(
    () => tools.filter((tool) => tool.pricing === 'Free').slice(0, 6),
    [tools],
  );

  const popularTools = useMemo(
    () => [...tools].sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 6),
    [tools],
  );

  const freeOrFreemiumCount = useMemo(
    () => tools.filter((tool) => tool.pricing === 'Free' || tool.pricing === 'Freemium').length,
    [tools],
  );

  const popularCategories = categories.slice(0, 8);

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onExploreWith({ query: heroSearch.trim(), categorySlug: 'all', pricing: 'all', sort: 'popular' });
  };

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] transition-colors duration-200">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-4xl rounded-full bg-[#6D28D9]/10 dark:bg-[#8B5CF6]/20 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-balance text-3xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF] sm:text-5xl leading-[1.15]">
              Discover the right AI tool in seconds
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              Browse automatically verified AI platforms across 12 categories with clear pricing and direct official website links.
            </p>

            {/* Large Search Bar with Live Results */}
            <div className="relative mt-8 mx-auto max-w-2xl">
              <form
                onSubmit={handleHeroSubmit}
                className="flex items-center rounded-2xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#111019] p-2 shadow-sm transition-colors focus-within:border-[#6D28D9] dark:focus-within:border-[#8B5CF6]"
              >
                <Search className="ml-3 h-5 w-5 shrink-0 text-slate-400" />
                <input
                  type="search"
                  value={heroSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setHeroSearch(e.target.value)}
                  placeholder="Search any AI tool"
                  aria-label="Search any AI tool"
                  className="w-full bg-transparent px-3.5 py-2.5 text-sm sm:text-base text-[#171329] dark:text-[#FFFFFF] placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              {searchFocused && liveSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 z-30 mt-2 rounded-2xl border border-slate-200 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#1B1530] p-2 text-left shadow-xl">
                  {liveSuggestions.map((item) => {
                    const cat = categoryMap.get(item.categorySlug);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onOpenDetails(item.slug);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[#F8FAFC] dark:hover:bg-[#251E42]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ToolLogo name={item.name} logoUrl={item.logoUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#171329] dark:text-[#FFFFFF] truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {cat ? cat.name : item.categorySlug}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD] shrink-0">
                          {item.pricing}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Category Filters */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                Quick filters:
              </span>
              {categories.slice(0, 6).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onExploreWith({ categorySlug: cat.slug, query: '' })}
                  className="rounded-lg border border-slate-200 bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#6D28D9] hover:text-[#6D28D9] dark:border-[#2E2550] dark:bg-[#111019]/70 dark:text-slate-300 dark:hover:border-[#8B5CF6] dark:hover:text-[#FFFFFF] transition-colors whitespace-nowrap"
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Summary KPI Strip */}
            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-slate-200 dark:border-[#2E2550] pt-8 max-w-xl mx-auto">
              <div>
                <p className="text-2xl font-bold text-[#171329] dark:text-[#FFFFFF] tabular-nums">
                  {tools.length}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Verified tools</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[#171329] dark:text-[#FFFFFF] tabular-nums">
                  {categories.length}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Categories</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-[#171329] dark:text-[#FFFFFF] tabular-nums">
                  {freeOrFreemiumCount}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Free & freemium</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
              Featured
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              High-impact AI platforms trusted daily for writing, coding, research, and design.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExploreWith({ sort: 'popular', pricing: 'all', categorySlug: 'all' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#8B5CF6] dark:hover:text-[#A78BFA] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {featuredTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              category={categoryMap.get(tool.categorySlug)}
              isFavorite={favorites.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
              onOpenDetails={onOpenDetails}
            />
          ))}
        </div>
      </section>

      {/* Popular Categories Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
              Popular Categories
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Jump directly into the workflow category you need most.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/categories')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#8B5CF6] dark:hover:text-[#A78BFA] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {popularCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onExploreWith({ categorySlug: cat.slug, query: '' })}
              className="group flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] dark:border-[#2E2550] dark:bg-[#1B1530] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#6D28D9]/50 dark:hover:border-[#8B5CF6]/60"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#6D28D9]/10 text-[#6D28D9] border border-[#6D28D9]/20 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD] dark:border-[#8B5CF6]/30">
                <CategoryIcon name={cat.iconName} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#171329] dark:text-[#FFFFFF] group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] transition-colors">
                  {cat.name}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {toolCountsByCategory.get(cat.slug) ?? 0} tools
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recently Added Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
              Recently Added
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Newly discovered and verified AI tools automatically added to the directory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExploreWith({ sort: 'newest', pricing: 'all', categorySlug: 'all' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#8B5CF6] dark:hover:text-[#A78BFA] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {recentTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              category={categoryMap.get(tool.categorySlug)}
              isFavorite={favorites.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
              onOpenDetails={onOpenDetails}
            />
          ))}
        </div>
      </section>

      {/* Free AI Tools Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
              Free AI Tools
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Start immediately with completely free AI tools.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExploreWith({ pricing: 'Free', categorySlug: 'all', query: '' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#8B5CF6] dark:hover:text-[#A78BFA] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {freeTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              category={categoryMap.get(tool.categorySlug)}
              isFavorite={favorites.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
              onOpenDetails={onOpenDetails}
            />
          ))}
        </div>
      </section>

      {/* Most Popular Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
              Most Popular
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Widely adopted AI tools across engineering, media, and productivity.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExploreWith({ sort: 'popular', pricing: 'all', categorySlug: 'all' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] hover:text-[#5B21B6] dark:text-[#8B5CF6] dark:hover:text-[#A78BFA] transition-colors whitespace-nowrap shrink-0"
          >
            <span>View all</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {popularTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              category={categoryMap.get(tool.categorySlug)}
              isFavorite={favorites.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
              onOpenDetails={onOpenDetails}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
