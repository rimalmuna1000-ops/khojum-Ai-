import dns from 'dns/promises';
import net from 'net';
import type { AITool, DiscoveryRun, PricingModel } from '../src/types/tool';
import { CATEGORIES } from '../src/data/categories';
import { normalizeDomain } from '../src/data/tools';
import {
  findDuplicateTool,
  isGeminiDiscoveryConfigured,
  runGeminiAiDiscovery,
} from '../src/lib/discovery';
import { getDb, saveDb } from './store';
import { syncDiscoveryRunToSupabase, upsertToolToSupabase } from './supabaseSync';

interface SearchCandidate {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

const AGGREGATOR_DOMAINS = new Set([
  'youtube.com',
  'youtu.be',
  'twitter.com',
  'x.com',
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'reddit.com',
  'medium.com',
  'substack.com',
  'wikipedia.org',
  'en.wikipedia.org',
  'news.ycombinator.com',
  'github.com',
  'huggingface.co',
  'producthunt.com',
  'techcrunch.com',
  'theverge.com',
  'forbes.com',
]);

const PARKED_SIGNALS = [
  'domain is for sale',
  'buy this domain',
  'parked free',
  'this domain may be for sale',
  'godaddy',
  'namecheap parking',
  'coming soon',
  '403 forbidden',
  '404 not found',
];

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    return (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80')
    );
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Unsupported URL protocol');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local hostname blocked');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP address blocked');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Resolved private IP address blocked');
  }

  return parsed;
}

async function isAllowedByRobots(origin: string): Promise<boolean> {
  try {
    const robotsUrl = new URL('/robots.txt', origin).toString();
    const res = await fetch(robotsUrl, {
      headers: { 'User-Agent': 'KhojumAI-Discovery/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return true;
    const text = await res.text();
    const lines = text.split(/\r?\n/);
    let inWildcard = false;
    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim().toLowerCase();
      if (!line) continue;
      if (line.startsWith('user-agent:')) {
        const agent = line.replace('user-agent:', '').trim();
        inWildcard = agent === '*';
      } else if (inWildcard && line === 'disallow: /') {
        return false;
      }
    }
    return true;
  } catch {
    return true;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTag(html: string, key: string): string {
  const patterns = [
    new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${key}["']`, 'i'),
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) return decodeHtmlEntities(match[1]);
  }
  return '';
}

function extractTitle(html: string): string {
  const ogTitle = extractMetaTag(html, 'og:title');
  if (ogTitle && ogTitle.length <= 80) return ogTitle;
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

function extractLogoUrl(html: string, origin: string, domain: string): string {
  const iconMatch = html.match(
    /<link[^>]+rel=["'](?:apple-touch-icon|icon|shortcut icon)["'][^>]+href=["']([^"']+)["']/i,
  );
  if (iconMatch?.[1]) {
    try {
      const resolved = new URL(iconMatch[1], origin);
      if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
        return resolved.toString();
      }
    } catch {
      // Fall back to favicon service
    }
  }
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
}

function inferCategory(text: string): string {
  const lower = text.toLowerCase();
  const rules: Array<{ slug: string; keywords: string[] }> = [
    { slug: 'ai-coding', keywords: ['code', 'coding', 'developer', 'ide', 'github', 'programming', 'api', 'sdk', 'react', 'typescript'] },
    { slug: 'ai-image-generation', keywords: ['image', 'photo', 'art', 'illustration', 'avatar', 'design', 'logo', 'text-to-image'] },
    { slug: 'ai-video-generation', keywords: ['video', 'clip', 'animation', 'filmmaker', 'footage', 'text-to-video'] },
    { slug: 'ai-voice-generation', keywords: ['voice', 'audio', 'speech', 'tts', 'dubbing', 'podcast', 'music', 'song', 'sound'] },
    { slug: 'ai-writing', keywords: ['write', 'writing', 'copywriting', 'grammar', 'blog', 'essay', 'paraphrase', 'article'] },
    { slug: 'ai-marketing', keywords: ['marketing', 'seo', 'ad ', 'ads', 'campaign', 'social media', 'growth', 'brand'] },
    { slug: 'ai-education', keywords: ['learn', 'study', 'tutor', 'student', 'education', 'course', 'teacher', 'language'] },
    { slug: 'ai-automation', keywords: ['automate', 'automation', 'workflow', 'zap', 'webhook', 'trigger', 'agent'] },
    { slug: 'ai-business', keywords: ['crm', 'sales', 'customer support', 'enterprise', 'b2b', 'support ticket', 'analytics'] },
    { slug: 'ai-research', keywords: ['research', 'paper', 'academic', 'citation', 'literature', 'pdf', 'scholar'] },
    { slug: 'ai-productivity', keywords: ['notes', 'meeting', 'transcript', 'slides', 'presentation', 'calendar', 'workspace', 'productivity'] },
    { slug: 'ai-chatbots', keywords: ['chat', 'chatbot', 'assistant', 'llm', 'conversational', 'copilot', 'prompt'] },
  ];

  let bestSlug = 'ai-chatbots';
  let bestScore = 0;

  for (const rule of rules) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSlug = rule.slug;
    }
  }

  return CATEGORIES.some((c) => c.slug === bestSlug) ? bestSlug : 'ai-chatbots';
}

function inferPricing(text: string): PricingModel {
  const lower = text.toLowerCase();
  if (lower.includes('free trial') || lower.includes('freemium') || (lower.includes('free') && lower.includes('pro'))) {
    return 'Freemium';
  }
  if (lower.includes('open source') || lower.includes('open-source') || lower.includes('100% free') || lower.includes('completely free')) {
    return 'Free';
  }
  if (lower.includes('pricing') || lower.includes('subscription') || lower.includes('/month') || lower.includes('paid plan')) {
    return 'Paid';
  }
  if (lower.includes('free')) {
    return 'Freemium';
  }
  return 'Unknown';
}

function cleanToolName(rawTitle: string, fallbackName: string): string {
  const candidate = rawTitle.split(/\s+[|\-–—:]\s+/)[0]?.trim() || fallbackName;
  return candidate.slice(0, 60).trim() || fallbackName;
}

async function fetchCandidatesFromProvider(): Promise<{ provider: string; candidates: SearchCandidate[] }> {
  const queries = [
    'new AI tools 2026 official website',
    'AI coding productivity voice video tool official site',
  ];

  // 2. Optional Google Custom Search JSON API (requires both GOOGLE_SEARCH_API_KEY and GOOGLE_SEARCH_CX)
  if (process.env.GOOGLE_SEARCH_API_KEY && process.env.GOOGLE_SEARCH_CX) {
    const results: SearchCandidate[] = [];
    for (const q of queries) {
      const url = new URL('https://www.googleapis.com/customsearch/v1');
      url.searchParams.set('key', process.env.GOOGLE_SEARCH_API_KEY);
      url.searchParams.set('cx', process.env.GOOGLE_SEARCH_CX);
      url.searchParams.set('q', q);
      url.searchParams.set('num', '8');
      const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Google Search API returned HTTP ${res.status}`);
      const json = (await res.json()) as {
        items?: Array<{ title?: string; link?: string; snippet?: string }>;
      };
      for (const item of json.items ?? []) {
        if (item.link) {
          results.push({
            title: item.title ?? '',
            url: item.link,
            snippet: item.snippet ?? '',
            source: 'Google Custom Search API',
          });
        }
      }
    }
    return { provider: 'Google Custom Search API', candidates: results };
  }

  // 2. Tavily Search API
  if (process.env.TAVILY_API_KEY) {
    const results: SearchCandidate[] = [];
    for (const q of queries) {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: process.env.TAVILY_API_KEY,
          query: q,
          max_results: 8,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Tavily Search API returned HTTP ${res.status}`);
      const json = (await res.json()) as {
        results?: Array<{ title?: string; url?: string; content?: string }>;
      };
      for (const item of json.results ?? []) {
        if (item.url) {
          results.push({
            title: item.title ?? '',
            url: item.url,
            snippet: item.content ?? '',
            source: 'Tavily Search API',
          });
        }
      }
    }
    return { provider: 'Tavily Search API', candidates: results };
  }

  // 3. Serper Search API
  if (process.env.SERPER_API_KEY) {
    const results: SearchCandidate[] = [];
    for (const q of queries) {
      const res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': process.env.SERPER_API_KEY,
        },
        body: JSON.stringify({ q, num: 8 }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Serper API returned HTTP ${res.status}`);
      const json = (await res.json()) as {
        organic?: Array<{ title?: string; link?: string; snippet?: string }>;
      };
      for (const item of json.organic ?? []) {
        if (item.link) {
          results.push({
            title: item.title ?? '',
            url: item.link,
            snippet: item.snippet ?? '',
            source: 'Serper Search API',
          });
        }
      }
    }
    return { provider: 'Serper Search API', candidates: results };
  }

  // 4. Real Public AI Discovery Sources (Hacker News Show HN + GitHub Public AI Repositories with homepages)
  const candidates: SearchCandidate[] = [];

  const [hnRes, ghRes] = await Promise.allSettled([
    fetch('https://hn.algolia.com/api/v1/search?query=Show%20HN%20AI&tags=story&hitsPerPage=12', {
      signal: AbortSignal.timeout(8000),
    }),
    fetch(
      'https://api.github.com/search/repositories?q=topic:ai-tool+stars:%3E500&sort=updated&per_page=10',
      {
        headers: { 'User-Agent': 'KhojumAI-Discovery/1.0', Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(8000),
      },
    ),
  ]);

  if (hnRes.status === 'fulfilled' && hnRes.value.ok) {
    const hnJson = (await hnRes.value.json()) as {
      hits?: Array<{ title?: string; url?: string; story_text?: string }>;
    };
    for (const hit of hnJson.hits ?? []) {
      if (hit.url) {
        candidates.push({
          title: (hit.title ?? '').replace(/^Show HN:\s*/i, ''),
          url: hit.url,
          snippet: hit.story_text ?? '',
          source: 'Hacker News Launch Feed',
        });
      }
    }
  }

  if (ghRes.status === 'fulfilled' && ghRes.value.ok) {
    const ghJson = (await ghRes.value.json()) as {
      items?: Array<{ name?: string; homepage?: string; description?: string }>;
    };
    for (const repo of ghJson.items ?? []) {
      if (repo.homepage && /^https?:\/\//i.test(repo.homepage)) {
        candidates.push({
          title: repo.name ?? '',
          url: repo.homepage,
          snippet: repo.description ?? '',
          source: 'GitHub Public AI Directory',
        });
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error('All discovery sources were unreachable.');
  }

  return { provider: 'Public AI Indexes (Hacker News & GitHub API)', candidates };
}

async function verifyCandidate(candidate: SearchCandidate): Promise<{
  outcome: 'publish' | 'pending' | 'reject';
  domain: string;
  officialUrl: string;
  name: string;
  description: string;
  logoUrl: string;
  categorySlug: string;
  pricing: PricingModel;
}> {
  const parsed = await assertSafeExternalUrl(candidate.url);
  const domain = normalizeDomain(parsed.toString());

  if (!domain || AGGREGATOR_DOMAINS.has(domain)) {
    return {
      outcome: 'reject',
      domain,
      officialUrl: parsed.toString(),
      name: candidate.title,
      description: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
    };
  }

  const officialOrigin = `${parsed.protocol}//${parsed.host}`;
  const allowed = await isAllowedByRobots(officialOrigin);
  if (!allowed) {
    return {
      outcome: 'pending',
      domain,
      officialUrl: officialOrigin,
      name: cleanToolName(candidate.title, domain),
      description: candidate.snippet.slice(0, 220),
      logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
      categorySlug: inferCategory(`${candidate.title} ${candidate.snippet}`),
      pricing: inferPricing(candidate.snippet),
    };
  }

  const res = await fetch(officialOrigin, {
    headers: {
      'User-Agent': 'KhojumAI-Discovery/1.0 (+https://khojum.ai)',
      Accept: 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(7000),
  });

  if (!res.ok) {
    return {
      outcome: 'reject',
      domain,
      officialUrl: officialOrigin,
      name: candidate.title,
      description: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
    };
  }

  // Re-verify final redirected URL domain is also safe
  const finalParsed = await assertSafeExternalUrl(res.url || officialOrigin);
  const finalDomain = normalizeDomain(finalParsed.toString());
  if (!finalDomain || AGGREGATOR_DOMAINS.has(finalDomain)) {
    return {
      outcome: 'reject',
      domain: finalDomain,
      officialUrl: finalParsed.toString(),
      name: candidate.title,
      description: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
    };
  }

  const html = (await res.text()).slice(0, 250_000);
  const lowerHtml = html.toLowerCase();

  if (PARKED_SIGNALS.some((sig) => lowerHtml.includes(sig))) {
    return {
      outcome: 'reject',
      domain: finalDomain,
      officialUrl: `${finalParsed.protocol}//${finalParsed.host}`,
      name: candidate.title,
      description: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
    };
  }

  const pageTitle = extractTitle(html);
  const metaDesc =
    extractMetaTag(html, 'description') ||
    extractMetaTag(html, 'og:description') ||
    candidate.snippet;

  const combinedText = `${pageTitle} ${metaDesc} ${candidate.title} ${candidate.snippet}`;
  const hasAiSignals = /\b(ai|artificial intelligence|llm|gpt|model|copilot|agent|neural|machine learning|generative)\b/i.test(
    combinedText,
  );

  if (!hasAiSignals) {
    return {
      outcome: 'reject',
      domain: finalDomain,
      officialUrl: `${finalParsed.protocol}//${finalParsed.host}`,
      name: pageTitle,
      description: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
    };
  }

  const cleanName = cleanToolName(pageTitle || candidate.title, finalDomain);
  const cleanDesc = (metaDesc || '').trim().slice(0, 220);
  const finalOrigin = `${finalParsed.protocol}//${finalParsed.host}`;
  const logoUrl = extractLogoUrl(html, finalOrigin, finalDomain);
  const categorySlug = inferCategory(combinedText);
  const pricing = inferPricing(`${combinedText} ${lowerHtml.slice(0, 8000)}`);

  const isConfident = cleanName.length >= 2 && cleanDesc.length >= 35;

  return {
    outcome: isConfident ? 'publish' : 'pending',
    domain: finalDomain,
    officialUrl: finalOrigin,
    name: cleanName,
    description: cleanDesc || `${cleanName} AI tool discovered via ${candidate.source}.`,
    logoUrl,
    categorySlug,
    pricing,
  };
}

function makeSlug(name: string, domain: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const suffix = domain.split('.')[0]?.replace(/[^a-z0-9]/g, '') || 'ai';
  return `${base || suffix}-${Date.now().toString(36).slice(-4)}`;
}

async function executeSingleDiscoveryRun(triggerType: 'scheduled' | 'manual' | 'retry'): Promise<DiscoveryRun> {
  const db = getDb();
  const startedAt = new Date().toISOString();

  const run: DiscoveryRun = {
    id: `run-${Date.now()}`,
    startedAt,
    finishedAt: null,
    triggerType,
    provider: db.settings.activeProvider,
    status: 'running',
    candidatesFound: 0,
    verifiedPublished: 0,
    pendingReview: 0,
    updatedExisting: 0,
    rejectedCount: 0,
    errorMessage: null,
  };

  db.runs = [run, ...db.runs].slice(0, 50);
  db.settings.lastRunAt = startedAt;
  saveDb();

  try {
    if (isGeminiDiscoveryConfigured()) {
      const batch = await runGeminiAiDiscovery(db.tools, { limit: 10, verifyLiveSite: true });
      run.provider = batch.provider;
      run.candidatesFound = batch.candidatesFound;
      run.updatedExisting = batch.updatedTools.length;
      run.rejectedCount = batch.rejectedCount;

      for (const updated of batch.updatedTools) {
        void upsertToolToSupabase(updated);
      }

      for (const added of batch.newTools) {
        if (findDuplicateTool({ url: added.websiteUrl, domain: added.domain, name: added.name }, db.tools)) {
          continue;
        }
        db.tools = [added, ...db.tools];
        void upsertToolToSupabase(added);
        if (added.status === 'approved') {
          run.verifiedPublished += 1;
        } else {
          run.pendingReview += 1;
        }
      }

      const finishedAt = new Date().toISOString();
      run.status = 'completed';
      run.finishedAt = finishedAt;
      db.settings.lastSuccessAt = finishedAt;
      db.settings.nextRunAt = new Date(
        Date.now() + db.settings.intervalHours * 60 * 60 * 1000,
      ).toISOString();
      saveDb();
      void syncDiscoveryRunToSupabase(run, db.settings);
      return run;
    }

    const { provider, candidates } = await fetchCandidatesFromProvider();
    run.provider = provider;
    run.candidatesFound = candidates.length;

    const seenDomains = new Set<string>();
    const maxToVerify = Math.min(candidates.length, 10);

    for (let i = 0; i < maxToVerify; i += 1) {
      const candidate = candidates[i];
      const preDomain = normalizeDomain(candidate.url);
      if (!preDomain || seenDomains.has(preDomain)) {
        continue;
      }
      seenDomains.add(preDomain);

      try {
        const verified = await verifyCandidate(candidate);
        if (verified.outcome === 'reject' || !verified.domain) {
          run.rejectedCount += 1;
          continue;
        }

        const nowIso = new Date().toISOString();
        const existing = db.tools.find((t) => t.domain === verified.domain);

        if (existing) {
          // Update existing record only with reliable non-empty improvements; never overwrite good data with empty data
          existing.lastVerifiedAt = nowIso;
          if (!existing.logoUrl && verified.logoUrl) {
            existing.logoUrl = verified.logoUrl;
          }
          if (existing.pricing === 'Unknown' && verified.pricing !== 'Unknown') {
            existing.pricing = verified.pricing;
          }
          if (
            (!existing.shortDescription || existing.shortDescription.length < 30) &&
            verified.description.length >= 35
          ) {
            existing.shortDescription = verified.description;
            existing.fullDescription = verified.description;
          }
          run.updatedExisting += 1;
          void upsertToolToSupabase(existing);
          continue;
        }

        const newTool: AITool = {
          id: `tool-${Date.now()}-${i}`,
          slug: makeSlug(verified.name, verified.domain),
          name: verified.name,
          websiteUrl: verified.officialUrl,
          domain: verified.domain,
          logoUrl: verified.logoUrl,
          categorySlug: verified.categorySlug,
          pricing: verified.pricing,
          shortDescription: verified.description,
          fullDescription: verified.description,
          highlights: [
            `Verified official domain (${verified.domain})`,
            `Discovered via ${candidate.source}`,
          ],
          isFeatured: false,
          isPopular: false,
          popularityScore: 72,
          createdAt: nowIso.slice(0, 10),
          discoveredAt: nowIso,
          lastVerifiedAt: nowIso,
          discoverySource: candidate.source,
          status: verified.outcome === 'publish' ? 'approved' : 'pending',
        };

        db.tools = [newTool, ...db.tools];
        void upsertToolToSupabase(newTool);

        if (newTool.status === 'approved') {
          run.verifiedPublished += 1;
        } else {
          run.pendingReview += 1;
        }
      } catch {
        run.rejectedCount += 1;
      }
    }

    const finishedAt = new Date().toISOString();
    run.status = 'completed';
    run.finishedAt = finishedAt;
    db.settings.lastSuccessAt = finishedAt;
    db.settings.nextRunAt = new Date(
      Date.now() + db.settings.intervalHours * 60 * 60 * 1000,
    ).toISOString();
    saveDb();
    void syncDiscoveryRunToSupabase(run, db.settings);
    return run;
  } catch (err) {
    run.status = 'failed';
    run.finishedAt = new Date().toISOString();
    // Sanitize error message so credentials never leak
    run.errorMessage = err instanceof Error ? err.message.slice(0, 200) : 'Discovery run failed.';
    db.settings.nextRunAt = new Date(
      Date.now() + db.settings.intervalHours * 60 * 60 * 1000,
    ).toISOString();
    saveDb();
    void syncDiscoveryRunToSupabase(run, db.settings);
    throw err;
  }
}

export async function runDiscoveryJob(
  triggerType: 'scheduled' | 'manual' = 'manual',
): Promise<DiscoveryRun> {
  const db = getDb();
  if (db.settings.isRunning) {
    throw new Error('A discovery job is already running.');
  }

  db.settings.isRunning = true;
  saveDb();

  try {
    try {
      return await executeSingleDiscoveryRun(triggerType);
    } catch {
      // Safe single automatic retry after brief delay
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return await executeSingleDiscoveryRun('retry');
    }
  } finally {
    db.settings.isRunning = false;
    saveDb();
  }
}

let schedulerStarted = false;

export function startDiscoveryScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;

  setInterval(() => {
    const db = getDb();
    if (db.settings.isPaused || db.settings.isRunning || !db.settings.nextRunAt) {
      return;
    }
    const dueTime = new Date(db.settings.nextRunAt).getTime();
    if (Date.now() >= dueTime) {
      void runDiscoveryJob('scheduled').catch(() => {
        // Error already recorded safely in discovery runs history
      });
    }
  }, 60_000);
}
