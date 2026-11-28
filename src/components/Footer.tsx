import { BrandLogo } from './Navbar';

interface FooterProps {
  onNavigate: (route: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] transition-colors duration-200">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2 space-y-4">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="inline-flex items-center rounded-lg"
            >
              <BrandLogo />
            </a>
            <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              AI tools discovery directory built for fast search, clear pricing, and verified official links.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All listed URLs are automatically verified and point directly to official product domains.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-[#171329] dark:text-[#FFFFFF]">Explore</h4>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {[
                { route: '/', label: 'Home' },
                { route: '/explore', label: 'Explore AI' },
                { route: '/categories', label: 'Categories' },
                { route: '/about', label: 'About' },
              ].map((item) => (
                <li key={item.route}>
                  <a
                    href={`#${item.route}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(item.route);
                    }}
                    className="hover:text-[#6D28D9] dark:hover:text-[#FFFFFF] transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-[#171329] dark:text-[#FFFFFF]">Platform</h4>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {[
                { route: '/favorites', label: 'Favorites' },
                { route: '/login', label: 'Sign In' },
              ].map((item) => (
                <li key={item.route}>
                  <a
                    href={`#${item.route}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(item.route);
                    }}
                    className="hover:text-[#6D28D9] dark:hover:text-[#FFFFFF] transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-slate-200 dark:border-[#2E2550] pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>© 2026 Khojum AI. All rights reserved.</span>
          <span>Every verified AI tool, organized in one place.</span>
        </div>
      </div>
    </footer>
  );
}
