import { useState } from 'react';
import { Heart, LogOut, Menu, Moon, Sun, User, X } from 'lucide-react';
import type { ThemeMode } from '../types/tool';
import type { AuthUser } from '../pages/WorkspacePages';

interface NavbarProps {
  currentRoute: string;
  theme: ThemeMode;
  favoritesCount: number;
  currentUser: AuthUser | null;
  onNavigate: (route: string) => void;
  onToggleTheme: () => void;
  onLogoutUser: () => void;
}

export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#6D28D9] dark:bg-[#8B5CF6] text-white shadow-sm">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="7" width="16" height="12" rx="3" />
          <path d="M12 3v4" />
          <circle cx="12" cy="3" r="1" fill="currentColor" />
          <path d="M9 13h.01" strokeWidth="2.5" />
          <path d="M15 13h.01" strokeWidth="2.5" />
          <path d="M9.5 16.5c1.5.8 3.5.8 5 0" />
        </svg>
      </span>
      <span className="text-lg font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
        Khojum AI
      </span>
    </span>
  );
}

function UserAvatar({ user }: { user: AuthUser }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (user.fullName || user.email || 'U').charAt(0).toUpperCase();

  if (user.avatarUrl && !imgFailed) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-6 w-6 rounded-full object-cover border border-slate-200 dark:border-[#342A5E]"
      />
    );
  }

  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#6D28D9] dark:bg-[#8B5CF6] text-[11px] font-bold text-white">
      {initial}
    </span>
  );
}

export function Navbar({
  currentRoute,
  theme,
  favoritesCount,
  currentUser,
  onNavigate,
  onToggleTheme,
  onLogoutUser,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { route: '/', label: 'Home' },
    { route: '/explore', label: 'Explore AI' },
    { route: '/categories', label: 'Categories' },
    { route: '/about', label: 'About' },
  ];

  const handleLinkClick = (route: string) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-[#2E2550] bg-[#FFFFFF]/95 dark:bg-[#111019]/95 backdrop-blur-md transition-colors duration-200">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:gap-8 lg:px-8">
        {/* Brand mark */}
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('/');
          }}
          className="inline-flex items-center shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6]"
        >
          <BrandLogo />
        </a>

        {/* Main navigation */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-6">
          {navLinks.map((item) => {
            const isActive =
              item.route === '/'
                ? currentRoute === '/'
                : currentRoute.startsWith(item.route);
            return (
              <a
                key={item.route}
                href={`#${item.route}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.route);
                }}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  isActive
                    ? 'text-[#6D28D9] border-[#6D28D9] dark:text-[#FFFFFF] dark:border-[#8B5CF6]'
                    : 'text-slate-600 border-transparent hover:text-[#171329] dark:text-slate-300 dark:hover:text-[#FFFFFF]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Action controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#171329] hover:bg-slate-100 dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF] dark:hover:bg-[#251E42] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6]"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-amber-300" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[#6D28D9]" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleLinkClick('/favorites')}
            aria-label="Favorites"
            className={`hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6] ${
              currentRoute === '/favorites'
                ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-500/50 dark:bg-rose-500/15 dark:text-rose-300'
                : 'border-slate-200 bg-[#F8FAFC] text-[#171329] hover:bg-slate-100 dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF] dark:hover:bg-[#251E42]'
            }`}
          >
            <Heart className="h-3.5 w-3.5" />
            <span className="tabular-nums">{favoritesCount}</span>
          </button>

          {currentUser ? (
            <div className="hidden sm:flex items-center gap-2">
              <div
                title={currentUser.email}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#171329] dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF]"
              >
                <UserAvatar user={currentUser} />
                <span className="max-w-[130px] truncate">{currentUser.fullName}</span>
              </div>
              <button
                type="button"
                onClick={onLogoutUser}
                aria-label="Log out"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-[#171329] hover:bg-slate-100 dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF] dark:hover:bg-[#251E42] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('/login')}
              className={`hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                currentRoute === '/login'
                  ? 'bg-[#5B21B6] dark:bg-[#7C3AED] text-white'
                  : 'bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-white'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-[#F8FAFC] text-[#171329] dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-[#2E2550] bg-[#FFFFFF] dark:bg-[#111019] px-4 py-4 space-y-3">
          {currentUser && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] px-3 py-2.5">
              <UserAvatar user={currentUser} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#171329] dark:text-[#FFFFFF]">
                  {currentUser.fullName}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {currentUser.email}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-1">
            {navLinks.map((item) => {
              const isActive =
                item.route === '/'
                  ? currentRoute === '/'
                  : currentRoute.startsWith(item.route);
              return (
                <a
                  key={item.route}
                  href={`#${item.route}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.route);
                  }}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#6D28D9]/10 text-[#6D28D9] dark:bg-[#8B5CF6]/20 dark:text-[#FFFFFF]'
                      : 'text-slate-700 hover:bg-[#F8FAFC] dark:text-slate-300 dark:hover:bg-[#1B1530]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-[#2E2550] grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleLinkClick('/favorites')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#171329] dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF]"
            >
              <Heart className="h-4 w-4 text-rose-500" />
              <span>Favorites ({favoritesCount})</span>
            </button>

            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLogoutUser();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#171329] dark:border-[#2E2550] dark:bg-[#1B1530] dark:text-[#FFFFFF]"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLinkClick('/login')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#6D28D9] dark:bg-[#8B5CF6] px-3 py-2.5 text-xs font-semibold text-white"
              >
                <User className="h-4 w-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
