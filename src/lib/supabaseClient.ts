import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export interface SupabaseAuthConfig {
  configured: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface GoogleAuthProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSafeAvatarUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed URLs
  }
  return '';
}

export function extractGoogleProfile(user: User): GoogleAuthProfile {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email = (user.email ?? '').trim();
  const rawName =
    (typeof metadata.full_name === 'string' && metadata.full_name.trim()) ||
    (typeof metadata.name === 'string' && metadata.name.trim()) ||
    (email ? email.split('@')[0] : 'Khojum User');
  const avatarUrl =
    getSafeAvatarUrl(metadata.avatar_url) || getSafeAvatarUrl(metadata.picture);

  return {
    id: user.id,
    email,
    fullName: rawName,
    avatarUrl,
  };
}

export function getEnvSupabaseConfig(): SupabaseAuthConfig {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
  const supabaseAnonKey =
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';
  return {
    configured: Boolean(supabaseUrl && supabaseAnonKey),
    supabaseUrl,
    supabaseAnonKey,
  };
}

export function getOrCreateSupabaseClient(
  config?: Partial<SupabaseAuthConfig>,
): SupabaseClient | null {
  const envCfg = getEnvSupabaseConfig();
  const supabaseUrl = (config?.supabaseUrl || envCfg.supabaseUrl).trim();
  const supabaseAnonKey = (config?.supabaseAnonKey || envCfg.supabaseAnonKey).trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  const cacheSignature = `${supabaseUrl}::${supabaseAnonKey}`;
  if (cachedClient && cachedKey === cacheSignature) {
    return cachedClient;
  }

  cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storageKey: 'khojum-ai-supabase-auth',
    },
  });
  cachedKey = cacheSignature;
  return cachedClient;
}
