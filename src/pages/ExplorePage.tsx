import { useMemo } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import type { AITool, Category, PricingModel, SortOption } from '../types/tool';
import { ToolCard } from '../components/ToolCard';

interface ExplorePageProps {
  tools: AITool[];
  categories: Category[];
  query: string;
  selectedCategory: string;
  selectedPricing: PricingModel | 'all';
  sortBy: SortOption;
  favorites: string[];
  onQueryChange: (q: string) => void;
  onCategoryChange: (slug: string) => void;
  onPricingChange: (pricing: PricingModel | 'all') => void;
  onSortChange: (sort: SortOption) => void;
  onClearFilters: () => void;
  onToggleFavorite: (toolId: string) => void;
  onOpenDetails: (slug: string) => void;
}

export function ExplorePage({
  tools,
  categories,
  query,
  selectedCategory,
  selectedPricing,
  sortBy,
  favorites,
  onQueryChange,
  onCategoryChange,
  onPricingChange,
  onSortChange,
  onClearFilters,
  onToggleFavorite,
  onOpenDetails,
}: ExplorePageProps) {
  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.slug, cat])),
    [categories],
  );

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matched = tools.filter((tool) => {
      if (selectedCategory !== 'all' && tool.categorySlug !== selectedCategory) {
        return false;
      }
      if (selectedPricing !== 'all' && tool.pricing !== selectedPricing) {
        return false;
      }
      if (!q) return true;

      const cat = categoryMap.get(tool.categorySlug);
      const catLabel = cat ? cat.name.toLowerCase() : '';
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.domain.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });

    return matched.sort((a, b) => {
      if (sortBy === 'newest') {
        return (
          new Date(b.discoveredAt || b.createdAt).getTime() -
          new Date(a.discoveredAt || a.createdAt).getTime()
        );
      }
      if (sortBy === 'popular') {
        return b.popularityScore - a.popularityScore;
      }
      return a.name.localeCompare(b.name);
    });
  }, [tools, query, selectedCategory, selectedPricing, sortBy, categoryMap]);

  const hasActiveFilter =
    query.trim() !== '' || selectedCategory !== 'all' || selectedPricing !== 'all';

  const pricingOptions: Array<{ value: PricingModel | 'all'; label: string }> = [
    { value: 'all', label: 'All Pricing' },
    { value: 'Free', label: 'Free' },
    { value: 'Freemium', label: 'Freemium' },
    { value: 'Paid', label: 'Paid' },
    { value: 'Unknown', label: 'Unknown' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
          Explore AI Tools
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Search by name or capability, filter by category and pricing, and compare verified tools.
        </p>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="mt-8 rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-5 relative flex items-center rounded-xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#111019] px-3.5 focus-within:border-[#6D28D9] dark:focus-within:border-[#8B5CF6]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search any AI tool by name, domain, or task..."
              aria-label="Search any AI tool"
              className="w-full bg-transparent px-3 py-2.5 text-sm text-[#171329] dark:text-[#FFFFFF] placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-4">
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label="Filter by category"
              className="w-full rounded-xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#111019] px-3.5 py-2.5 text-sm text-[#171329] dark:text-[#FFFFFF] focus:border-[#6D28D9] dark:focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label="Sort tools"
              className="w-full rounded-xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#111019] px-3.5 py-2.5 text-sm text-[#171329] dark:text-[#FFFFFF] focus:border-[#6D28D9] dark:focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="popular">Most popular</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#FFFFFF] dark:bg-[#111019] p-1 border border-slate-200 dark:border-[#2E2550]">
            {pricingOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPricingChange(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedPricing === opt.value
                    ? 'bg-[#6D28D9] dark:bg-[#8B5CF6] text-white'
                    : 'text-slate-600 hover:text-[#171329] dark:text-slate-300 dark:hover:text-[#FFFFFF]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              {filteredTools.length} tools found
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#111019] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#6D28D9] dark:hover:text-[#FFFFFF] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Grid or Empty State */}
      {filteredTools.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-12 text-center">
          <h2 className="text-lg font-semibold text-[#171329] dark:text-[#FFFFFF]">
            No matching AI tools found
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Try clearing a filter or searching with a broader keyword.
          </p>
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Clear filters</span>
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool) => (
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
      )}
    </div>
  );
}
