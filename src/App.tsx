import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AITool, Category, PricingModel, SortOption, ThemeMode } from './types/tool';
import { CATEGORIES } from './data/categories';
import { VERIFIED_TOOLS } from './data/tools';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { ExplorePage } from './pages/ExplorePage';
import { CategoriesPage } from './pages/CategoriesPage';
import { AboutPage } from './pages/AboutPage';
import { ToolDetailPage } from './pages/ToolDetailPage';
import {
  AuthPage,
  type AuthUser,
  FavoritesPage,
} from './pages/WorkspacePages';
import {
  extractGoogleProfile,
  getEnvSupabaseConfig,
  getOrCreateSupabaseClient,
  type SupabaseAuthConfig,
} from './lib/supabaseClient';

function getInitialRoute(): string {
  const hash = window.location.hash.replace(/^#/, '');
  return hash.startsWith('/') ? hash : '/';
}

export default function App() {
  const [route, setRoute] = useState<string>(getInitialRoute);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('khojum_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'dark';
  });

  const [tools, setTools] = useState<AITool[]>(VERIFIED_TOOLS);
  const [categories, setCategories] = useState<Category[]>(CATEGORIES);

  const [supabaseClient, setSupabaseClient] = useState<SupabaseClient | null>(() =>
    getOrCreateSupabaseClient(getEnvSupabaseConfig()),
  );
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [exploreQuery, setExploreQuery] = useState('');
  const [exploreCategory, setExploreCategory] = useState('all');
  const [explorePricing, setExplorePricing] = useState<PricingModel | 'all'>('all');
  const [exploreSort, setExploreSort] = useState<SortOption>('newest');

  const processedCallbacksRef = useRef<Set<string>>(new Set());
  const popupMonitorRef = useRef<number | null>(null);
  const routeRef = useRef<string>(route);
  routeRef.current = route;

  const navigate = useCallback((nextRoute: string) => {
    window.location.hash = nextRoute;
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearPopupMonitor = useCallback(() => {
    if (popupMonitorRef.current !== null) {
      window.clearInterval(popupMonitorRef.current);
      popupMonitorRef.current = null;
    }
  }, []);

  const syncVerifiedGoogleSession = useCallback(
    async (session: Session | null, redirectFromAuthRoute = false) => {
      if (!session?.access_token || !session.user) {
        setUserToken(null);
        setCurrentUser(null);
        setFavorites([]);
        return;
      }

      const fallbackProfile = extractGoogleProfile(session.user);
      setUserToken(session.access_token);
      setCurrentUser(fallbackProfile);
      setAuthError('');
      setAuthNotice(null);

      try {
        const res = await fetch('/api/auth/session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
        });

        if (res.ok) {
          const data = (await res.json()) as {
            user?: AuthUser;
            favorites?: string[];
          };
          if (data.user) {
            setCurrentUser({
              id: data.user.id,
              email: data.user.email,
              fullName: data.user.fullName || fallbackProfile.fullName,
              avatarUrl: data.user.avatarUrl || fallbackProfile.avatarUrl,
            });
          }
          if (Array.isArray(data.favorites)) {
            setFavorites(data.favorites);
          }
        }
      } catch {
        // Retain Google profile from Supabase session even if backend sync is temporarily unavailable
      } finally {
        setAuthLoading(false);
        clearPopupMonitor();
        if (redirectFromAuthRoute || routeRef.current === '/login') {
          navigate('/');
        }
      }
    },
    [clearPopupMonitor, navigate],
  );

  const fetchCatalog = useCallback(async () => {
    try {
      const [toolsRes, catsRes] = await Promise.all([
        fetch('/api/tools'),
        fetch('/api/categories'),
      ]);
      if (toolsRes.ok) {
        const data = (await toolsRes.json()) as { tools?: AITool[] };
        if (Array.isArray(data.tools)) {
          setTools(data.tools);
        }
      }
      if (catsRes.ok) {
        const data = (await catsRes.json()) as { categories?: Category[] };
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
      }
    } catch {
      // Keep bundled catalog fallback when offline
    }
  }, []);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Load Supabase public auth configuration from server (or Vite env)
  useEffect(() => {
    let active = true;
    const initClient = async () => {
      const envCfg = getEnvSupabaseConfig();
      if (envCfg.configured) {
        const client = getOrCreateSupabaseClient(envCfg);
        if (active && client) setSupabaseClient(client);
        return;
      }

      try {
        const res = await fetch('/api/auth/config');
        if (!res.ok) return;
        const cfg = (await res.json()) as SupabaseAuthConfig;
        if (active && cfg.configured) {
          const client = getOrCreateSupabaseClient(cfg);
          if (client) setSupabaseClient(client);
        }
      } catch {
        // Ignore config fetch failures
      }
    };

    void initClient();
    return () => {
      active = false;
    };
  }, []);

  // Restore persisted Supabase session across refreshes & listen for auth state updates
  useEffect(() => {
    if (!supabaseClient) return;

    let mounted = true;

    const completeDirectUrlLoginIfNeeded = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const errorDesc = params.get('error_description') || params.get('error');

      if (errorDesc) {
        if (mounted) {
          setAuthError(errorDesc);
          setAuthLoading(false);
        }
        window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
        return;
      }

      if (code && !processedCallbacksRef.current.has(code)) {
        processedCallbacksRef.current.add(code);
        setAuthLoading(true);
        const { data, error } = await supabaseClient.auth.exchangeCodeForSession(code);
        window.history.replaceState({}, document.title, window.location.pathname + '#/');
        if (error) {
          if (mounted) {
            setAuthError(error.message || 'Unable to complete Google sign-in.');
            setAuthLoading(false);
          }
          return;
        }
        if (mounted && data.session) {
          await syncVerifiedGoogleSession(data.session, true);
          return;
        }
      }

      const { data, error } = await supabaseClient.auth.getSession();
      if (mounted) {
        if (error) {
          setAuthError(error.message);
        } else if (data.session) {
          await syncVerifiedGoogleSession(data.session, routeRef.current === '/login');
        }
      }
    };

    void completeDirectUrlLoginIfNeeded();

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setUserToken(null);
        setCurrentUser(null);
        setFavorites([]);
        setAuthLoading(false);
        return;
      }
      if (session && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION')) {
        void syncVerifiedGoogleSession(session, event === 'SIGNED_IN');
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabaseClient, syncVerifiedGoogleSession]);

  // Handle Google OAuth popup callbacks via both window.postMessage and BroadcastChannel
  useEffect(() => {
    if (!supabaseClient) return;

    const handleCallbackPayload = async (payload: {
      type?: string;
      search?: string;
      hash?: string;
    }) => {
      if (payload?.type !== 'KHOJUM_GOOGLE_AUTH_CALLBACK') return;

      const searchParams = new URLSearchParams(payload.search || '');
      const hashRaw = (payload.hash || '').replace(/^#/, '');
      const hashParams = new URLSearchParams(hashRaw);

      const errMsg =
        searchParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error_description') ||
        hashParams.get('error');

      if (errMsg) {
        clearPopupMonitor();
        setAuthLoading(false);
        setAuthError(errMsg);
        return;
      }

      const code = searchParams.get('code');
      if (code) {
        if (processedCallbacksRef.current.has(code)) return;
        processedCallbacksRef.current.add(code);
        clearPopupMonitor();
        setAuthLoading(true);
        setAuthError('');

        const { data, error } = await supabaseClient.auth.exchangeCodeForSession(code);
        if (error || !data.session) {
          setAuthLoading(false);
          setAuthError(error?.message || 'Google sign-in could not be verified. Please try again.');
          return;
        }
        await syncVerifiedGoogleSession(data.session, true);
        return;
      }

      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');
      if (accessToken && refreshToken) {
        if (processedCallbacksRef.current.has(accessToken)) return;
        processedCallbacksRef.current.add(accessToken);
        clearPopupMonitor();
        setAuthLoading(true);
        setAuthError('');

        const { data, error } = await supabaseClient.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error || !data.session) {
          setAuthLoading(false);
          setAuthError(error?.message || 'Unable to restore Google session. Please try again.');
          return;
        }
        await syncVerifiedGoogleSession(data.session, true);
      }
    };

    const onWindowMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (
        origin !== window.location.origin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost')
      ) {
        return;
      }
      if (event.data && typeof event.data === 'object') {
        void handleCallbackPayload(event.data as { type?: string; search?: string; hash?: string });
      }
    };

    window.addEventListener('message', onWindowMessage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('khojum_google_auth');
      channel.onmessage = (event) => {
        if (event.data && typeof event.data === 'object') {
          void handleCallbackPayload(
            event.data as { type?: string; search?: string; hash?: string },
          );
        }
      };
    }

    return () => {
      window.removeEventListener('message', onWindowMessage);
      channel?.close();
    };
  }, [clearPopupMonitor, supabaseClient, syncVerifiedGoogleSession]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('khojum_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getInitialRoute());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => () => clearPopupMonitor(), [clearPopupMonitor]);

  const handleContinueWithGoogle = async () => {
    setAuthError('');
    setAuthNotice(null);

    if (!supabaseClient) {
      setAuthError(
        'Google Sign-In is waiting for Supabase configuration (SUPABASE_URL and SUPABASE_ANON_KEY).',
      );
      navigate('/login');
      return;
    }

    setAuthLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { data, error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (error || !data?.url) {
        setAuthLoading(false);
        setAuthError(error?.message || 'Could not initiate Google sign-in. Please try again.');
        navigate('/login');
        return;
      }

      const width = 540;
      const height = 680;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

      const popup = window.open(
        data.url,
        'khojum_google_oauth',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
      );

      if (!popup) {
        if (window.self === window.top) {
          window.location.assign(data.url);
          return;
        }
        setAuthLoading(false);
        setAuthError('Pop-up blocked by browser. Please allow pop-ups to sign in with Google.');
        navigate('/login');
        return;
      }

      clearPopupMonitor();
      popupMonitorRef.current = window.setInterval(() => {
        if (popup.closed) {
          clearPopupMonitor();
          // Give callback events a short moment to complete before treating closure as cancellation
          window.setTimeout(() => {
            setAuthLoading((stillLoading) => {
              if (stillLoading) {
                setAuthError('Google sign-in window was closed before completing.');
              }
              return false;
            });
          }, 900);
        }
      }, 450);
    } catch {
      setAuthLoading(false);
      setAuthError('Unable to connect to Google authentication. Please try again.');
      navigate('/login');
    }
  };

  const handleLogoutUser = async () => {
    clearPopupMonitor();
    setAuthLoading(false);
    setAuthError('');
    setAuthNotice(null);
    setUserToken(null);
    setCurrentUser(null);
    setFavorites([]);

    if (supabaseClient) {
      await supabaseClient.auth.signOut().catch(() => {});
    }
  };

  const handleToggleFavorite = async (toolId: string) => {
    if (!userToken || !currentUser) {
      setAuthNotice('Please sign in with Google to save AI tools to your favorites.');
      return;
    }

    const isFav = favorites.includes(toolId);
    const nextOptimistic = isFav
      ? favorites.filter((id) => id !== toolId)
      : [...favorites, toolId];
    setFavorites(nextOptimistic);

    try {
      const res = await fetch(`/api/favorites/${encodeURIComponent(toolId)}`, {
        method: isFav ? 'DELETE' : 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
      });
      if (res.status === 401) {
        setUserToken(null);
        setCurrentUser(null);
        setFavorites([]);
        setAuthNotice('Your Google session expired. Please sign in again to manage favorites.');
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { favorites?: string[] };
        if (Array.isArray(data.favorites)) {
          setFavorites(data.favorites);
        }
      }
    } catch {
      setFavorites(favorites);
    }
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleExploreWith = (opts: {
    query?: string;
    categorySlug?: string;
    pricing?: PricingModel | 'all';
    sort?: SortOption;
  }) => {
    if (opts.query !== undefined) setExploreQuery(opts.query);
    if (opts.categorySlug !== undefined) setExploreCategory(opts.categorySlug);
    if (opts.pricing !== undefined) setExplorePricing(opts.pricing);
    if (opts.sort !== undefined) setExploreSort(opts.sort);
    navigate('/explore');
  };

  const handleClearFilters = () => {
    setExploreQuery('');
    setExploreCategory('all');
    setExplorePricing('all');
    setExploreSort('newest');
  };

  const renderPage = () => {
    if (route.startsWith('/tools/')) {
      const slug = route.replace('/tools/', '').split('?')[0];
      return (
        <ToolDetailPage
          slug={slug}
          tools={tools}
          categories={categories}
          favorites={favorites}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          onOpenDetails={(s) => navigate(`/tools/${s}`)}
          onNavigate={navigate}
        />
      );
    }

    switch (route) {
      case '/explore':
        return (
          <ExplorePage
            tools={tools}
            categories={categories}
            query={exploreQuery}
            selectedCategory={exploreCategory}
            selectedPricing={explorePricing}
            sortBy={exploreSort}
            favorites={favorites}
            onQueryChange={setExploreQuery}
            onCategoryChange={setExploreCategory}
            onPricingChange={setExplorePricing}
            onSortChange={setExploreSort}
            onClearFilters={handleClearFilters}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onOpenDetails={(s) => navigate(`/tools/${s}`)}
          />
        );
      case '/categories':
        return (
          <CategoriesPage
            categories={categories}
            tools={tools}
            onSelectCategory={(slug) =>
              handleExploreWith({ categorySlug: slug, query: '', pricing: 'all' })
            }
          />
        );
      case '/about':
        return <AboutPage onNavigate={navigate} />;
      case '/favorites':
        return (
          <FavoritesPage
            tools={tools}
            categories={categories}
            favorites={favorites}
            currentUser={currentUser}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onOpenDetails={(s) => navigate(`/tools/${s}`)}
            onNavigate={navigate}
            onContinueWithGoogle={() => void handleContinueWithGoogle()}
            authLoading={authLoading}
          />
        );
      case '/login':
        return (
          <AuthPage
            currentUser={currentUser}
            authLoading={authLoading}
            authError={authError}
            onContinueWithGoogle={() => void handleContinueWithGoogle()}
            onNavigate={navigate}
          />
        );
      case '/':
      default:
        return (
          <HomePage
            tools={tools}
            categories={categories}
            favorites={favorites}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onOpenDetails={(s) => navigate(`/tools/${s}`)}
            onExploreWith={handleExploreWith}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#171329] dark:bg-[#111019] dark:text-[#FFFFFF] transition-colors duration-200">
      <Navbar
        currentRoute={route}
        theme={theme}
        favoritesCount={favorites.length}
        currentUser={currentUser}
        onNavigate={navigate}
        onToggleTheme={handleToggleTheme}
        onLogoutUser={() => void handleLogoutUser()}
      />

      {authNotice && (
        <div className="border-b border-[#6D28D9]/25 bg-[#6D28D9]/10 dark:border-[#8B5CF6]/35 dark:bg-[#8B5CF6]/15 px-4 py-2.5 text-center text-xs font-medium text-[#171329] dark:text-[#FFFFFF]">
          <span>{authNotice}</span>
          <button
            type="button"
            onClick={() => {
              setAuthNotice(null);
              navigate('/login');
            }}
            className="ml-3 font-semibold text-[#6D28D9] dark:text-[#C4B5FD] underline"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={() => setAuthNotice(null)}
            className="ml-3 text-slate-500 hover:text-[#171329] dark:text-slate-300 dark:hover:text-[#FFFFFF]"
          >
            Dismiss
          </button>
        </div>
      )}

      <main className="flex-1">{renderPage()}</main>
      <Footer onNavigate={navigate} />
    </div>
  );
}
