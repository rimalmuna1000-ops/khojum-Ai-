import { useEffect, useMemo } from 'react';
import { Heart, Loader2, ShieldCheck, User } from 'lucide-react';
import type { AITool, Category } from '../types/tool';
import { ToolCard } from '../components/ToolCard';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
}

function GoogleLogoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

interface FavoritesPageProps {
  tools: AITool[];
  categories: Category[];
  favorites: string[];
  currentUser: AuthUser | null;
  onToggleFavorite: (toolId: string) => void;
  onOpenDetails: (slug: string) => void;
  onNavigate: (route: string) => void;
  onContinueWithGoogle: () => void;
  authLoading: boolean;
}

export function FavoritesPage({
  tools,
  categories,
  favorites,
  currentUser,
  onToggleFavorite,
  onOpenDetails,
  onNavigate,
  onContinueWithGoogle,
  authLoading,
}: FavoritesPageProps) {
  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.slug, cat])),
    [categories],
  );

  const savedTools = useMemo(
    () => tools.filter((tool) => favorites.includes(tool.id)),
    [tools, favorites],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
          Saved Favorites
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Your bookmarked AI tools for quick access.
        </p>
      </div>

      {!currentUser ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-10 sm:p-12 text-center">
          <User className="mx-auto h-10 w-10 text-[#6D28D9] dark:text-[#8B5CF6]" />
          <h2 className="mt-4 text-lg font-semibold text-[#171329] dark:text-[#FFFFFF]">
            Sign in with Google to view your favorites
          </h2>
          <p className="mt-2 max-w-md mx-auto text-sm text-slate-600 dark:text-slate-300">
            Use your Google account to automatically create your profile, save favorite AI tools,
            and keep them synced whenever you revisit.
          </p>
          <div className="mt-6 flex items-center justify-center">
            <button
              type="button"
              onClick={onContinueWithGoogle}
              disabled={authLoading}
              className="inline-flex items-center justify-center gap-3 rounded-xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] hover:bg-slate-50 dark:bg-[#111019] dark:hover:bg-[#251E42] disabled:opacity-60 px-6 py-3 text-sm font-semibold text-[#171329] dark:text-[#FFFFFF] shadow-sm transition-colors"
            >
              {authLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9] dark:text-[#8B5CF6]" />
              ) : (
                <GoogleLogoIcon />
              )}
              <span>Continue with Google</span>
            </button>
          </div>
        </div>
      ) : savedTools.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-12 text-center">
          <Heart className="mx-auto h-10 w-10 text-slate-400 dark:text-slate-500" />
          <h2 className="mt-4 text-lg font-semibold text-[#171329] dark:text-[#FFFFFF]">
            No favorites saved yet
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Click the heart icon on any AI tool card to save it here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/explore')}
            className="mt-6 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            Explore AI Tools
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {savedTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              category={categoryMap.get(tool.categorySlug)}
              isFavorite={true}
              onToggleFavorite={onToggleFavorite}
              onOpenDetails={onOpenDetails}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface AuthPageProps {
  currentUser: AuthUser | null;
  authLoading: boolean;
  authError: string;
  onContinueWithGoogle: () => void;
  onNavigate: (route: string) => void;
}

export function AuthPage({
  currentUser,
  authLoading,
  authError,
  onContinueWithGoogle,
  onNavigate,
}: AuthPageProps) {
  useEffect(() => {
    if (currentUser) {
      onNavigate('/');
    }
  }, [currentUser, onNavigate]);

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className="rounded-2xl border border-slate-200 dark:border-[#2E2550] bg-[#F8FAFC] dark:bg-[#1B1530] p-7 sm:p-8 space-y-6 shadow-sm">
        <div className="text-center space-y-2">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#6D28D9]/10 dark:bg-[#8B5CF6]/20 text-[#6D28D9] dark:text-[#C4B5FD]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#171329] dark:text-[#FFFFFF]">
            Sign in to Khojum AI
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Continue with your Google account to automatically create your profile and sync your
            saved AI tools.
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-500/40 dark:bg-rose-500/15 px-4 py-3 text-xs leading-relaxed text-rose-700 dark:text-rose-200"
          >
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={onContinueWithGoogle}
          disabled={authLoading}
          className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-slate-300 dark:border-[#342A5E] bg-[#FFFFFF] hover:bg-slate-50 dark:bg-[#111019] dark:hover:bg-[#251E42] disabled:opacity-60 px-5 py-3.5 text-sm font-semibold text-[#171329] dark:text-[#FFFFFF] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] dark:focus-visible:ring-[#8B5CF6]"
        >
          {authLoading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9] dark:text-[#8B5CF6]" />
              <span>Connecting to Google...</span>
            </>
          ) : (
            <>
              <GoogleLogoIcon />
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <div className="border-t border-slate-200 dark:border-[#2E2550] pt-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Secured by Supabase Google Authentication. New accounts are created automatically on first
          sign-in.
        </div>
      </div>
    </div>
  );
}
