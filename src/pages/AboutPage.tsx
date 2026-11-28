import { CheckCircle2, Layers, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/Navbar';

interface AboutPageProps {
  onNavigate: (route: string) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-12">
      <section className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-8 sm:p-10">
        <div className="space-y-4">
          <BrandLogo />
          <h1 className="text-3xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
            About Khojum AI
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Built to help creators, students, and engineering teams discover trustworthy AI tools without noise.
          </p>
        </div>

        <div className="mt-8 border-t border-slate-200 dark:border-[#2E2550] pt-8">
          <h2 className="text-xl font-semibold text-[#171329] dark:text-[#FFFFFF]">Our Purpose</h2>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Finding reliable AI platforms often means sorting through broken links, copycat sites, and unclear pricing. Khojum AI solves this by indexing only verified official websites with clear Free, Freemium, Paid, and Unknown labels across 12 structured categories.
          </p>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/explore')}
            className="rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            Browse All Tools
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/categories')}
            className="rounded-xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] dark:bg-[#111019] px-5 py-2.5 text-sm font-semibold text-[#171329] dark:text-[#FFFFFF] hover:bg-slate-100 dark:hover:bg-[#251E42] transition-colors"
          >
            Browse Categories
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-[#171329] dark:text-[#FFFFFF] mb-6">
          How Khojum AI Works
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-6">
            <ShieldCheck className="h-6 w-6 text-[#6D28D9] dark:text-[#8B5CF6]" />
            <h3 className="mt-4 text-base font-semibold text-[#171329] dark:text-[#FFFFFF]">
              Verified Official Links
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Every listing links directly to the tool’s verified official domain and prevents duplicate entries automatically.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-6">
            <Layers className="h-6 w-6 text-[#6D28D9] dark:text-[#8B5CF6]" />
            <h3 className="mt-4 text-base font-semibold text-[#171329] dark:text-[#FFFFFF]">
              12 Structured Categories
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Tools are organized cleanly across Chatbots, Image, Video, Voice, Coding, Writing, Marketing, Education, Productivity, Automation, Business, and Research.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-6">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            <h3 className="mt-4 text-base font-semibold text-[#171329] dark:text-[#FFFFFF]">
              Automated AI Discovery
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Scheduled discovery continuously indexes public AI launches, verifies website health and pricing, and keeps the directory fresh automatically.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
