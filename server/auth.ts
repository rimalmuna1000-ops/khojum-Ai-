import type { NextFunction, Request, Response } from 'express';

export interface SupabaseAuthUser {
  sub: string;
  email: string;
  fullName: string;
  avatarUrl: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: SupabaseAuthUser;
}

interface SupabaseAuthApiResponse {
  id?: string;
  aud?: string;
  email?: string;
  app_metadata?: {
    provider?: string;
    providers?: string[];
  };
  user_metadata?: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
  identities?: Array<{ provider?: string }>;
}

export function getPublicSupabaseConfig(): {
  configured: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
} {
  const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  let supabaseUrl = '';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:') {
        supabaseUrl = parsed.origin;
      }
    } catch {
      supabaseUrl = '';
    }
  }

  return {
    configured: Boolean(supabaseUrl && anonKey),
    supabaseUrl,
    supabaseAnonKey: anonKey,
  };
}

function getSafeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export async function verifySupabaseGoogleToken(
  accessToken: string,
): Promise<SupabaseAuthUser | null> {
  const config = getPublicSupabaseConfig();
  const apiKey =
    config.supabaseAnonKey ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    '';

  if (!config.supabaseUrl || !apiKey) {
    return null;
  }

  try {
    const res = await fetch(`${config.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return null;
    }

    const user = (await res.json()) as SupabaseAuthApiResponse;
    if (!user?.id || !user?.email || user.aud !== 'authenticated') {
      return null;
    }

    // Enforce Google OAuth exclusively
    const providers = user.app_metadata?.providers ?? [];
    const identityProviders = (user.identities ?? []).map((i) => i.provider);
    const isGoogleUser =
      user.app_metadata?.provider === 'google' ||
      providers.includes('google') ||
      identityProviders.includes('google');

    if (!isGoogleUser) {
      return null;
    }

    const email = user.email.trim().toLowerCase();
    const fullName =
      user.user_metadata?.full_name?.trim() ||
      user.user_metadata?.name?.trim() ||
      email.split('@')[0];
    const avatarUrl =
      getSafeHttpsUrl(user.user_metadata?.avatar_url) ||
      getSafeHttpsUrl(user.user_metadata?.picture);

    return {
      sub: user.id,
      email,
      fullName,
      avatarUrl,
    };
  } catch {
    return null;
  }
}

export async function requireUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Google sign-in is required.' });
    return;
  }

  const verified = await verifySupabaseGoogleToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Your Google session is invalid or expired. Please sign in again.' });
    return;
  }

  req.auth = verified;
  next();
}
