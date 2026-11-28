import { CATEGORIES } from '../src/data/categories';
import { normalizeDomain } from '../src/data/tools';
import type { AITool, DiscoveryRun, DiscoverySettings, PricingModel, ToolStatus } from '../src/types/tool';
import { getDb, saveDb } from './store';

interface SupabaseAiToolRow {
  id: string;
  name: string;
  website_url: string;
  description?: string | null;
  logo_url?: string | null;
  category: string;
  pricing_type?: string | null;
  tags?: string[] | null;
  status: string;
  created_at?: string;
  slug?: string | null;
  domain?: string | null;
  highlights?: string[] | null;
  is_featured?: boolean | null;
  is_popular?: boolean | null;
  popularity_score?: number | null;
  discovery_source?: string | null;
  discovered_at?: string | null;
  last_verified_at?: string | null;
}

function getSupabaseOrigin(): string {
  const raw = (process.env.SUPABASE_URL ?? '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function getSupabaseSecretKey(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    ''
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseOrigin() && getSupabaseSecretKey());
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const key = getSupabaseSecretKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: key,
    ...extra,
  };
  // Legacy JWT service_role keys require Authorization Bearer; new sb_secret_ keys use apikey
  if (key.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function mapCategoryNameToSlug(categoryNameOrSlug: string): string {
  const lower = categoryNameOrSlug.trim().toLowerCase();
  const matched = CATEGORIES.find(
    (c) => c.slug === lower || c.name.toLowerCase() === lower,
  );
  return matched ? matched.slug : 'ai-chatbots';
}

function mapCategorySlugToName(slug: string): string {
  const matched = CATEGORIES.find((c) => c.slug === slug);
  return matched ? matched.name : 'AI Chatbots';
}

function mapSupabasePricing(raw: string | null | undefined): PricingModel {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'free') return 'Free';
  if (lower === 'freemium') return 'Freemium';
  if (lower === 'paid') return 'Paid';
  return 'Unknown';
}

function mapSupabaseStatus(raw: string | null | undefined): ToolStatus {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'published' || lower === 'approved') return 'approved';
  if (lower === 'rejected') return 'rejected';
  return 'pending';
}

function mapLocalStatusToSupabase(status: ToolStatus): 'pending' | 'published' | 'rejected' {
  if (status === 'approved') return 'published';
  return status;
}

function makeSlug(name: string, id: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'ai-tool'}-${id.slice(0, 6)}`;
}

export async function syncCatalogFromSupabase(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const origin = getSupabaseOrigin();

  try {
    const res = await fetch(`${origin}/rest/v1/ai_tools?select=*&order=created_at.desc`, {
      headers: buildHeaders(),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return;

    const rows = (await res.json()) as SupabaseAiToolRow[];
    if (!Array.isArray(rows) || rows.length === 0) {
      // Seed initial verified tools to Supabase non-destructively if remote table is empty
      const db = getDb();
      for (const tool of db.tools) {
        await upsertToolToSupabase(tool);
      }
      return;
    }

    const db = getDb();
    const byDomain = new Map(db.tools.map((t) => [t.domain, t]));

    for (const row of rows) {
      const domain = (row.domain && row.domain.trim()) || normalizeDomain(row.website_url);
      if (!domain) continue;

      const mapped: AITool = {
        id: row.id,
        slug: row.slug || makeSlug(row.name, row.id),
        name: row.name,
        websiteUrl: row.website_url,
        domain,
        logoUrl:
          row.logo_url ||
          `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
        categorySlug: mapCategoryNameToSlug(row.category),
        pricing: mapSupabasePricing(row.pricing_type),
        shortDescription: row.description || `${row.name} AI tool.`,
        fullDescription: row.description || `${row.name} AI tool.`,
        highlights:
          Array.isArray(row.highlights) && row.highlights.length > 0
            ? row.highlights
            : [`Verified domain (${domain})`],
        isFeatured: Boolean(row.is_featured),
        isPopular: Boolean(row.is_popular),
        popularityScore: typeof row.popularity_score === 'number' ? row.popularity_score : 75,
        createdAt: (row.created_at || new Date().toISOString()).slice(0, 10),
        discoveredAt: row.discovered_at || row.created_at || new Date().toISOString(),
        lastVerifiedAt: row.last_verified_at || row.created_at || new Date().toISOString(),
        discoverySource: row.discovery_source || 'Supabase Catalog',
        status: mapSupabaseStatus(row.status),
      };

      const existing = byDomain.get(domain);
      if (!existing) {
        byDomain.set(domain, mapped);
      } else {
        // Merge remote status/updates cleanly
        existing.status = mapped.status;
        existing.lastVerifiedAt = mapped.lastVerifiedAt;
        if (mapped.discoverySource) existing.discoverySource = mapped.discoverySource;
      }
    }

    db.tools = Array.from(byDomain.values());
    saveDb();
  } catch {
    // Keep local persistent store active when Supabase is unreachable or unmigrated
  }
}

export async function upsertToolToSupabase(tool: AITool): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const origin = getSupabaseOrigin();

  try {
    const payload = {
      name: tool.name,
      website_url: tool.websiteUrl,
      description: tool.shortDescription,
      logo_url: tool.logoUrl || null,
      category: mapCategorySlugToName(tool.categorySlug),
      pricing_type: tool.pricing,
      status: mapLocalStatusToSupabase(tool.status),
      slug: tool.slug,
      domain: tool.domain,
      highlights: tool.highlights,
      is_featured: tool.isFeatured,
      is_popular: tool.isPopular,
      popularity_score: tool.popularityScore,
      discovery_source: tool.discoverySource || 'Automated Discovery',
      discovered_at: tool.discoveredAt || new Date().toISOString(),
      last_verified_at: tool.lastVerifiedAt || new Date().toISOString(),
    };

    const res = await fetch(`${origin}/rest/v1/ai_tools?on_conflict=website_url`, {
      method: 'POST',
      headers: buildHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    // If migration columns haven't been added yet, fall back to base Turn 2 columns cleanly
    if (!res.ok) {
      const basePayload = {
        name: tool.name,
        website_url: tool.websiteUrl,
        description: tool.shortDescription,
        logo_url: tool.logoUrl || null,
        category: mapCategorySlugToName(tool.categorySlug),
        pricing_type: tool.pricing.toLowerCase(),
        status: mapLocalStatusToSupabase(tool.status),
      };
      await fetch(`${origin}/rest/v1/ai_tools?on_conflict=website_url`, {
        method: 'POST',
        headers: buildHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(basePayload),
        signal: AbortSignal.timeout(5000),
      });
    }
  } catch {
    // Never interrupt local persistence if remote sync fails
  }
}

export async function deleteToolFromSupabase(websiteUrl: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const origin = getSupabaseOrigin();
  try {
    const params = new URLSearchParams({ website_url: `eq.${websiteUrl}` });
    await fetch(`${origin}/rest/v1/ai_tools?${params.toString()}`, {
      method: 'DELETE',
      headers: buildHeaders(),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Ignore remote network failures
  }
}

export async function syncDiscoveryRunToSupabase(
  run: DiscoveryRun,
  settings: DiscoverySettings,
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const origin = getSupabaseOrigin();
  try {
    await Promise.allSettled([
      fetch(`${origin}/rest/v1/discovery_runs`, {
        method: 'POST',
        headers: buildHeaders({ Prefer: 'return=minimal' }),
        body: JSON.stringify({
          started_at: run.startedAt,
          finished_at: run.finishedAt,
          trigger_type: run.triggerType,
          provider: run.provider,
          status: run.status,
          candidates_found: run.candidatesFound,
          verified_published: run.verifiedPublished,
          pending_review: run.pendingReview,
          updated_existing: run.updatedExisting,
          rejected_count: run.rejectedCount,
          error_message: run.errorMessage,
        }),
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`${origin}/rest/v1/discovery_settings?on_conflict=id`, {
        method: 'POST',
        headers: buildHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({
          id: 1,
          interval_hours: settings.intervalHours,
          is_paused: settings.isPaused,
          is_running: settings.isRunning,
          last_run_at: settings.lastRunAt,
          last_success_at: settings.lastSuccessAt,
          next_run_at: settings.nextRunAt,
          updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(5000),
      }),
    ]);
  } catch {
    // Ignore if discovery tables are not yet created in Supabase
  }
}
