import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AITool, Category } from '../types/tool';
import { CategoryIcon } from '../components/CategoryIcon';

interface CategoriesPageProps {
  categories: Category[];
  tools: AITool[];
  onSelectCategory: (slug: string) => void;
}

export function CategoriesPage({ categories, tools, onSelectCategory }: CategoriesPageProps) {
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const tool of tools) {
      map.set(tool.categorySlug, (map.get(tool.categorySlug) ?? 0) + 1);
    }
    return map;
  }, [tools]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <h1 className="text-3xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
          All 12 AI Categories
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Every tool in Khojum AI is organized into 12 practical categories for fast discovery.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => {
          const count = counts.get(cat.slug) ?? 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.slug)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#6D28D9]/50 dark:hover:border-[#8B5CF6]/60"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#6D28D9]/10 text-[#6D28D9] border border-[#6D28D9]/20 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD] dark:border-[#8B5CF6]/30">
                    <CategoryIcon name={cat.iconName} className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                    {count} tools
                  </span>
                </div>

                <h2 className="mt-4 text-lg font-semibold text-[#171329] dark:text-[#FFFFFF] group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] transition-colors">
                  {cat.name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {cat.description}
                </p>
              </div>

              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                <span>Explore category</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
