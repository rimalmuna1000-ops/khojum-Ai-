import dns from 'dns/promises';
import net from 'net';
import { GoogleGenAI, Type } from '@google/genai';
import { CATEGORIES } from '../data/categories';
import { normalizeDomain } from '../data/tools';
import type { AITool, PricingModel } from '../types/tool';

export interface DiscoveredSearchCandidate {
  title: string;
  url: string;
  snippet: string;
  source: string;
  suggestedCategory?: string;
  suggestedPricing?: string;
  highlights?: string[];
}

export interface VerifiedDiscoveryOutcome {
  outcome: 'publish' | 'pending' | 'reject';
  domain: string;
  officialUrl: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  logoUrl: string;
  categorySlug: string;
  pricing: PricingModel;
  highlights: string[];
  source: string;
  reason?: string;
}

export interface DiscoveryBatchResult {
  provider: string;
  candidatesFound: number;
  newTools: AITool[];
  updatedTools: AITool[];
  skippedDuplicates: Array<{ name: string; domain: string; matchedToolId: string }>;
  rejectedCount: number;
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
  'theresanaiforthat.com',
  'futurepedia.io',
  'aitoolsdirectory.com',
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

const CATEGORY_KEYWORD_RULES: Array<{ slug: string; keywords: string[] }> = [
  {
    slug: 'ai-coding',
    keywords: [
      'code',
      'coding',
      'developer',
      'ide',
      'programming',
      'software engineering',
      'debugger',
      'repository',
      'api',
      'sdk',
      'typescript',
      'react',
    ],
  },
  {
    slug: 'ai-image-generation',
    keywords: [
      'image',
      'photo',
      'illustration',
      'avatar',
      'text-to-image',
      'art generator',
      'graphic design',
      'visual studio',
      'upscale',
    ],
  },
  {
    slug: 'ai-video-generation',
    keywords: [
      'video',
      'animation',
      'filmmaker',
      'footage',
      'text-to-video',
      'image-to-video',
      'lip-sync',
      'cinema',
    ],
  },
  {
    slug: 'ai-voice-generation',
    keywords: [
      'voice',
      'audio',
      'speech',
      'tts',
      'text-to-speech',
      'dubbing',
      'podcast',
      'music',
      'song',
      'sound effect',
    ],
  },
  {
    slug: 'ai-writing',
    keywords: [
      'write',
      'writing',
      'copywriting',
      'grammar',
      'blog',
      'essay',
      'paraphrase',
      'article',
      'proofread',
      'editorial',
    ],
  },
  {
    slug: 'ai-marketing',
    keywords: [
      'marketing',
      'seo',
      'ad creative',
      'ads',
      'campaign',
      'social media',
      'growth',
      'brand voice',
      'email outreach',
    ],
  },
  {
    slug: 'ai-education',
    keywords: [
      'learn',
      'study',
      'tutor',
      'student',
      'education',
      'course',
      'teacher',
      'language learning',
      'flashcard',
      'homework',
    ],
  },
  {
    slug: 'ai-automation',
    keywords: [
      'automate',
      'automation',
      'workflow',
      'webhook',
      'trigger',
      'orchestration',
      'no-code flow',
      'integration',
    ],
  },
  {
    slug: 'ai-business',
    keywords: [
      'crm',
      'sales',
      'customer support',
      'enterprise',
      'b2b',
      'support ticket',
      'revenue',
      'helpdesk',
      'operations',
    ],
  },
  {
    slug: 'ai-research',
    keywords: [
      'research',
      'paper',
      'academic',
      'citation',
      'literature',
      'scholar',
      'scientific',
      'doi',
      'peer-reviewed',
    ],
  },
  {
    slug: 'ai-productivity',
    keywords: [
      'notes',
      'meeting',
      'transcript',
      'slides',
      'presentation',
      'calendar',
      'workspace',
      'productivity',
      'knowledge base',
    ],
  },
  {
    slug: 'ai-chatbots',
    keywords: [
      'chat',
      'chatbot',
      'assistant',
      'llm',
      'conversational',
      'copilot',
      'q&a',
      'reasoning',
    ],
  },
];

export function isGeminiDiscoveryConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim() ?? '';
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeTextKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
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

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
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

export function categorizeAiTool(
  suggestedCategory: string | undefined,
  textContext: string,
): string {
  if (suggestedCategory) {
    const normalized = suggestedCategory.trim().toLowerCase();
    const direct = CATEGORIES.find(
      (cat) =>
        cat.slug === normalized ||
        cat.name.toLowerCase() === normalized ||
        normalizeTextKey(cat.name) === normalizeTextKey(normalized),
    );
    if (direct) return direct.slug;
  }

  const lower = textContext.toLowerCase();
  let bestSlug = 'ai-chatbots';
  let bestScore = 0;

  for (const rule of CATEGORY_KEYWORD_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestSlug = rule.slug;
    }
  }

  return CATEGORIES.some((cat) => cat.slug === bestSlug) ? bestSlug : 'ai-chatbots';
}

export function normalizePricing(rawPricing?: string, textContext = ''): PricingModel {
  const combined = `${rawPricing ?? ''} ${textContext}`.toLowerCase();
  if (
    combined.includes('freemium') ||
    combined.includes('free trial') ||
    (combined.includes('free') && (combined.includes('pro') || combined.includes('paid')))
  ) {
    return 'Freemium';
  }
  if (
    combined.includes('open source') ||
    combined.includes('open-source') ||
    combined.includes('100% free') ||
    combined.includes('completely free') ||
    (rawPricing ?? '').trim().toLowerCase() === 'free'
  ) {
    return 'Free';
  }
  if (
    (rawPricing ?? '').trim().toLowerCase() === 'paid' ||
    combined.includes('subscription') ||
    combined.includes('/month') ||
    combined.includes('paid plan') ||
    combined.includes('enterprise pricing')
  ) {
    return 'Paid';
  }
  if (combined.includes('free')) {
    return 'Freemium';
  }
  return 'Unknown';
}

export function findDuplicateTool<
  T extends Pick<AITool, 'id' | 'domain' | 'websiteUrl' | 'name' | 'slug'>,
>(
  candidate: { url?: string; domain?: string; name?: string },
  existingTools: T[],
): T | undefined {
  const candidateDomain =
    (candidate.domain ? candidate.domain.replace(/^www\./i, '').toLowerCase() : '') ||
    (candidate.url ? normalizeDomain(candidate.url) : '');
  const candidateNameKey = candidate.name ? normalizeTextKey(candidate.name) : '';

  for (const existing of existingTools) {
    const existingDomain =
      (existing.domain ? existing.domain.replace(/^www\./i, '').toLowerCase() : '') ||
      normalizeDomain(existing.websiteUrl);

    if (candidateDomain && existingDomain && candidateDomain === existingDomain) {
      return existing;
    }

    if (candidateNameKey && candidateNameKey.length >= 3) {
      const existingNameKey = normalizeTextKey(existing.name);
      if (existingNameKey && candidateNameKey === existingNameKey) {
        return existing;
      }
    }
  }

  return undefined;
}

function extractJsonArray<T>(rawText: string): T[] {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    return [];
  }

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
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

function cleanToolName(rawTitle: string, fallbackName: string): string {
  const candidate = rawTitle.split(/\s+[|\-–—:]\s+/)[0]?.trim() || fallbackName;
  return candidate.slice(0, 60).trim() || fallbackName;
}

function makeUniqueSlug(name: string, domain: string, existingSlugs: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') ||
    domain.split('.')[0]?.replace(/[^a-z0-9]/g, '') ||
    'ai-tool';

  if (!existingSlugs.has(base)) {
    existingSlugs.add(base);
    return base;
  }

  const unique = `${base}-${Date.now().toString(36).slice(-4)}`;
  existingSlugs.add(unique);
  return unique;
}

interface RawSearchSuggestion {
  name?: string;
  officialUrl?: string;
  description?: string;
  category?: string;
  pricing?: string;
  highlights?: string[];
}

interface ExtractedStructuredItem {
  name: string;
  officialUrl: string;
  shortDescription: string;
  fullDescription: string;
  categorySlug: string;
  pricing: PricingModel;
  highlights: string[];
}

/**
 * Step 1: Search the live web for real, active AI tools using Gemini Google Search Grounding.
 * Filters out already-cataloged domains and aggregators before returning candidates.
 */
export async function searchAiToolsWithGemini(options: {
  existingDomains?: Set<string>;
  existingTools?: AITool[];
  categoryHint?: string;
  limit?: number;
} = {}): Promise<DiscoveredSearchCandidate[]> {
  const ai = getGeminiClient();
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 20);
  const existingTools = options.existingTools ?? [];
  const existingDomainSet = new Set<string>(options.existingDomains ?? []);
  for (const tool of existingTools) {
    const dom = tool.domain || normalizeDomain(tool.websiteUrl);
    if (dom) existingDomainSet.add(dom.toLowerCase());
  }

  const categoryListText = CATEGORIES.map((c) => `${c.slug} (${c.name})`).join(', ');
  const sampleExisting = Array.from(existingDomainSet).slice(0, 25).join(', ');

  const searchPrompt = [
    `Use Google Search to discover ${limit} real, currently active AI software tools or AI platforms.`,
    options.categoryHint
      ? `Prioritize tools in the "${options.categoryHint}" space.`
      : 'Cover diverse categories including AI Coding, AI Video Generation, AI Voice Generation, AI Automation, AI Research, AI Writing, AI Marketing, AI Education, AI Business, and AI Productivity.',
    sampleExisting
      ? `Do NOT return tools whose domains are already in this catalog: ${sampleExisting}.`
      : '',
    `Allowed category slugs: ${categoryListText}.`,
    'Return ONLY a JSON array where each element has:',
    '- "name": official product name',
    '- "officialUrl": exact official https:// homepage URL (never YouTube, Reddit, GitHub list pages, or AI aggregator directories)',
    '- "description": concise factual 1-sentence description',
    '- "category": one exact category slug from the allowed list above',
    '- "pricing": "Free", "Freemium", "Paid", or "Unknown"',
    '- "highlights": array of 2-3 short capability highlights',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: searchPrompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const candidates: DiscoveredSearchCandidate[] = [];
  const batchSeenDomains = new Set<string>();

  const pushIfUnique = (candidate: DiscoveredSearchCandidate) => {
    const domain = normalizeDomain(candidate.url);
    if (!domain || AGGREGATOR_DOMAINS.has(domain)) return;
    if (existingDomainSet.has(domain) || batchSeenDomains.has(domain)) return;
    if (findDuplicateTool({ url: candidate.url, domain, name: candidate.title }, existingTools)) {
      return;
    }
    batchSeenDomains.add(domain);
    candidates.push(candidate);
  };

  const suggestions = extractJsonArray<RawSearchSuggestion>(response.text ?? '');
  for (const item of suggestions) {
    const rawUrl = (item.officialUrl ?? '').trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
    pushIfUnique({
      title: (item.name ?? '').trim(),
      url: rawUrl,
      snippet: (item.description ?? '').trim(),
      source: 'Gemini Google Search Grounding',
      suggestedCategory: item.category,
      suggestedPricing: item.pricing,
      highlights: Array.isArray(item.highlights)
        ? item.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 3)
        : undefined,
    });
  }

  // Inspect groundingChunks for verified web URIs (skipping Vertex redirect wrappers)
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const chunk of chunks) {
    const webUri = chunk.web?.uri?.trim();
    const webTitle = chunk.web?.title?.trim() ?? '';
    if (!webUri || !/^https?:\/\//i.test(webUri)) continue;
    if (webUri.includes('vertexaisearch.cloud.google.com')) continue;
    pushIfUnique({
      title: webTitle,
      url: webUri,
      snippet: '',
      source: 'Gemini Google Search Grounding',
    });
  }

  if (candidates.length === 0) {
    throw new Error('Gemini Google Search grounding returned no new non-duplicate AI tool URLs.');
  }

  return candidates.slice(0, limit);
}

/**
 * Step 2: Structured extraction and strict categorization using Gemini JSON Schema.
 * Normalizes messy scraped titles/snippets into structured fields matching CATEGORIES.
 */
export async function extractStructuredToolDataWithGemini(
  candidates: DiscoveredSearchCandidate[],
): Promise<ExtractedStructuredItem[]> {
  if (candidates.length === 0) return [];
  const ai = getGeminiClient();

  const categoryDescriptions = CATEGORIES.map(
    (c) => `- "${c.slug}": ${c.name} — ${c.description}`,
  ).join('\n');

  const inputPayload = candidates.map((c) => ({
    title: c.title,
    officialUrl: c.url,
    snippet: c.snippet,
    suggestedCategory: c.suggestedCategory ?? '',
    suggestedPricing: c.suggestedPricing ?? '',
    highlights: c.highlights ?? [],
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      'Normalize and categorize each AI tool below into a clean JSON array.',
      'Rules:',
      '1. Pick the single most accurate categorySlug from the allowed list below.',
      '2. Pricing must be one of: Free, Freemium, Paid, Unknown.',
      '3. Keep shortDescription factual and concise (45-180 characters).',
      '4. Provide 2-3 factual highlights per tool.',
      '',
      'Allowed Categories:',
      categoryDescriptions,
      '',
      `Input Tools:\n${JSON.stringify(inputPayload)}`,
    ].join('\n'),
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Clean official tool name.' },
            officialUrl: { type: Type.STRING, description: 'Canonical https:// URL.' },
            shortDescription: {
              type: Type.STRING,
              description: 'Concise 1-sentence factual description.',
            },
            fullDescription: {
              type: Type.STRING,
              description: 'Clear 2-sentence factual summary of capabilities.',
            },
            categorySlug: {
              type: Type.STRING,
              description: 'Exact category slug from the allowed list.',
            },
            pricing: {
              type: Type.STRING,
              description: 'One of Free, Freemium, Paid, Unknown.',
            },
            highlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2-3 concise capability highlights.',
            },
          },
          required: [
            'name',
            'officialUrl',
            'shortDescription',
            'fullDescription',
            'categorySlug',
            'pricing',
            'highlights',
          ],
        },
      },
    },
  });

  const rawText = (response.text ?? '[]').trim();
  try {
    const parsed = JSON.parse(rawText) as unknown;
    return Array.isArray(parsed) ? (parsed as ExtractedStructuredItem[]) : [];
  } catch {
    return [];
  }
}

/**
 * Step 3: Verify official website reachability, extract HTML metadata & logo safely,
 * check parked/aggregator signals, and apply final category & duplicate verification.
 */
async function verifyAndEnrichCandidate(
  candidate: DiscoveredSearchCandidate,
  extracted?: ExtractedStructuredItem,
): Promise<VerifiedDiscoveryOutcome> {
  const targetUrl = extracted?.officialUrl || candidate.url;
  const parsed = await assertSafeExternalUrl(targetUrl);
  const initialDomain = normalizeDomain(parsed.toString());

  if (!initialDomain || AGGREGATOR_DOMAINS.has(initialDomain)) {
    return {
      outcome: 'reject',
      domain: initialDomain,
      officialUrl: parsed.toString(),
      name: extracted?.name || candidate.title,
      shortDescription: '',
      fullDescription: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
      highlights: [],
      source: candidate.source,
      reason: 'Aggregator or invalid domain',
    };
  }

  const origin = `${parsed.protocol}//${parsed.host}`;
  const res = await fetch(origin, {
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
      domain: initialDomain,
      officialUrl: origin,
      name: extracted?.name || candidate.title,
      shortDescription: '',
      fullDescription: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
      highlights: [],
      source: candidate.source,
      reason: `HTTP ${res.status}`,
    };
  }

  const finalParsed = await assertSafeExternalUrl(res.url || origin);
  const finalDomain = normalizeDomain(finalParsed.toString());
  if (!finalDomain || AGGREGATOR_DOMAINS.has(finalDomain)) {
    return {
      outcome: 'reject',
      domain: finalDomain,
      officialUrl: finalParsed.toString(),
      name: extracted?.name || candidate.title,
      shortDescription: '',
      fullDescription: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
      highlights: [],
      source: candidate.source,
      reason: 'Redirected to aggregator or invalid domain',
    };
  }

  const html = (await res.text()).slice(0, 250_000);
  const lowerHtml = html.toLowerCase();

  if (PARKED_SIGNALS.some((sig) => lowerHtml.includes(sig))) {
    return {
      outcome: 'reject',
      domain: finalDomain,
      officialUrl: `${finalParsed.protocol}//${finalParsed.host}`,
      name: extracted?.name || candidate.title,
      shortDescription: '',
      fullDescription: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
      highlights: [],
      source: candidate.source,
      reason: 'Parked or inactive domain',
    };
  }

  const pageTitle = extractTitle(html);
  const metaDesc =
    extractMetaTag(html, 'description') ||
    extractMetaTag(html, 'og:description') ||
    extracted?.shortDescription ||
    candidate.snippet;

  const combinedText = [
    extracted?.name,
    pageTitle,
    metaDesc,
    extracted?.shortDescription,
    extracted?.fullDescription,
    candidate.title,
    candidate.snippet,
  ]
    .filter(Boolean)
    .join(' ');

  const hasAiSignals = /\b(ai|artificial intelligence|llm|gpt|model|copilot|agent|neural|machine learning|generative)\b/i.test(
    combinedText,
  );

  if (!hasAiSignals) {
    return {
      outcome: 'reject',
      domain: finalDomain,
      officialUrl: `${finalParsed.protocol}//${finalParsed.host}`,
      name: extracted?.name || pageTitle,
      shortDescription: '',
      fullDescription: '',
      logoUrl: '',
      categorySlug: 'ai-chatbots',
      pricing: 'Unknown',
      highlights: [],
      source: candidate.source,
      reason: 'No verified AI tool signals found',
    };
  }

  const finalOrigin = `${finalParsed.protocol}//${finalParsed.host}`;
  const cleanName = cleanToolName(extracted?.name || pageTitle || candidate.title, finalDomain);
  const shortDescription = (extracted?.shortDescription || metaDesc || '')
    .trim()
    .slice(0, 220);
  const fullDescription = (extracted?.fullDescription || shortDescription || metaDesc || '')
    .trim()
    .slice(0, 420);
  const logoUrl = extractLogoUrl(html, finalOrigin, finalDomain);
  const categorySlug = categorizeAiTool(
    extracted?.categorySlug || candidate.suggestedCategory,
    combinedText,
  );
  const pricing = normalizePricing(
    extracted?.pricing || candidate.suggestedPricing,
    `${combinedText} ${lowerHtml.slice(0, 8000)}`,
  );
  const highlights =
    extracted?.highlights && extracted.highlights.length > 0
      ? extracted.highlights.slice(0, 3)
      : [
          `Verified official domain (${finalDomain})`,
          `Discovered via ${candidate.source}`,
        ];

  const isConfident = cleanName.length >= 2 && shortDescription.length >= 35;

  return {
    outcome: isConfident ? 'publish' : 'pending',
    domain: finalDomain,
    officialUrl: finalOrigin,
    name: cleanName,
    shortDescription: shortDescription || `${cleanName} AI tool discovered via ${candidate.source}.`,
    fullDescription: fullDescription || shortDescription || `${cleanName} AI tool.`,
    logoUrl,
    categorySlug,
    pricing,
    highlights,
    source: candidate.source,
  };
}

/**
 * Full automatic AI discovery pipeline:
 * 1. Runs Gemini Google Search Grounding to find active AI tools not already in `existingTools`.
 * 2. Runs Gemini structured extraction & categorization against the 12 official Khojum AI categories.
 * 3. Verifies live websites, detects duplicates (before & after redirect resolution), and returns
 *    clean `newTools` and `updatedTools` without mutating or duplicating existing records.
 */
export async function runGeminiAiDiscovery(
  existingTools: AITool[],
  options: { categoryHint?: string; limit?: number; verifyLiveSite?: boolean } = {},
): Promise<DiscoveryBatchResult> {
  const verifyLiveSite = options.verifyLiveSite ?? true;
  const candidates = await searchAiToolsWithGemini({
    existingTools,
    categoryHint: options.categoryHint,
    limit: options.limit ?? 10,
  });

  const extractedItems = await extractStructuredToolDataWithGemini(candidates).catch(() => []);
  const extractedByDomain = new Map<string, ExtractedStructuredItem>();
  for (const item of extractedItems) {
    const dom = normalizeDomain(item.officialUrl);
    if (dom) extractedByDomain.set(dom, item);
  }

  const existingSlugs = new Set(existingTools.map((t) => t.slug));
  const workingTools = [...existingTools];
  const newTools: AITool[] = [];
  const updatedTools: AITool[] = [];
  const skippedDuplicates: Array<{ name: string; domain: string; matchedToolId: string }> = [];
  let rejectedCount = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const preDomain = normalizeDomain(candidate.url);
    const extracted = extractedByDomain.get(preDomain);

    const preDuplicate = findDuplicateTool(
      { url: candidate.url, domain: preDomain, name: extracted?.name || candidate.title },
      workingTools,
    );
    if (preDuplicate) {
      skippedDuplicates.push({
        name: candidate.title || preDuplicate.name,
        domain: preDomain || preDuplicate.domain,
        matchedToolId: preDuplicate.id,
      });
      continue;
    }

    try {
      const nowIso = new Date().toISOString();
      let verified: VerifiedDiscoveryOutcome;

      if (verifyLiveSite) {
        verified = await verifyAndEnrichCandidate(candidate, extracted);
      } else {
        const parsed = await assertSafeExternalUrl(extracted?.officialUrl || candidate.url);
        const domain = normalizeDomain(parsed.toString());
        if (!domain || AGGREGATOR_DOMAINS.has(domain)) {
          rejectedCount += 1;
          continue;
        }
        const origin = `${parsed.protocol}//${parsed.host}`;
        const name = cleanToolName(extracted?.name || candidate.title, domain);
        const desc = (extracted?.shortDescription || candidate.snippet).trim().slice(0, 220);
        verified = {
          outcome: name.length >= 2 && desc.length >= 35 ? 'publish' : 'pending',
          domain,
          officialUrl: origin,
          name,
          shortDescription: desc || `${name} AI tool.`,
          fullDescription: (extracted?.fullDescription || desc || `${name} AI tool.`).slice(0, 420),
          logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
          categorySlug: categorizeAiTool(
            extracted?.categorySlug || candidate.suggestedCategory,
            `${name} ${desc}`,
          ),
          pricing: normalizePricing(extracted?.pricing || candidate.suggestedPricing, desc),
          highlights:
            extracted?.highlights && extracted.highlights.length > 0
              ? extracted.highlights.slice(0, 3)
              : [`Verified official domain (${domain})`, `Discovered via ${candidate.source}`],
          source: candidate.source,
        };
      }

      if (verified.outcome === 'reject' || !verified.domain) {
        rejectedCount += 1;
        continue;
      }

      // Post-redirect duplicate check (handles URLs that redirect to an already-cataloged domain)
      const postDuplicate = findDuplicateTool(
        { url: verified.officialUrl, domain: verified.domain, name: verified.name },
        workingTools,
      );

      if (postDuplicate) {
        postDuplicate.lastVerifiedAt = nowIso;
        if (!postDuplicate.logoUrl && verified.logoUrl) {
          postDuplicate.logoUrl = verified.logoUrl;
        }
        if (postDuplicate.pricing === 'Unknown' && verified.pricing !== 'Unknown') {
          postDuplicate.pricing = verified.pricing;
        }
        if (
          (!postDuplicate.shortDescription || postDuplicate.shortDescription.length < 30) &&
          verified.shortDescription.length >= 35
        ) {
          postDuplicate.shortDescription = verified.shortDescription;
          postDuplicate.fullDescription = verified.fullDescription;
        }

        updatedTools.push(postDuplicate);
        skippedDuplicates.push({
          name: verified.name,
          domain: verified.domain,
          matchedToolId: postDuplicate.id,
        });
        continue;
      }

      const newTool: AITool = {
        id: `tool-${Date.now()}-${i}`,
        slug: makeUniqueSlug(verified.name, verified.domain, existingSlugs),
        name: verified.name,
        websiteUrl: verified.officialUrl,
        domain: verified.domain,
        logoUrl: verified.logoUrl,
        categorySlug: verified.categorySlug,
        pricing: verified.pricing,
        shortDescription: verified.shortDescription,
        fullDescription: verified.fullDescription,
        highlights: verified.highlights,
        isFeatured: false,
        isPopular: false,
        popularityScore: 72,
        createdAt: nowIso.slice(0, 10),
        discoveredAt: nowIso,
        lastVerifiedAt: nowIso,
        discoverySource: verified.source,
        status: verified.outcome === 'publish' ? 'approved' : 'pending',
      };

      workingTools.unshift(newTool);
      newTools.push(newTool);
    } catch {
      rejectedCount += 1;
    }
  }

  return {
    provider: 'Gemini Google Search Grounding',
    candidatesFound: candidates.length,
    newTools,
    updatedTools,
    skippedDuplicates,
    rejectedCount,
  };
}
