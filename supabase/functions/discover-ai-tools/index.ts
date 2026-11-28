import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { GoogleGenAI } from 'https://esm.sh/@google/genai';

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
  'wikipedia.org',
  'github.com',
  'huggingface.co',
  'producthunt.com',
]);

function normalizeDomain(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function isSafeHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower.startsWith('10.') ||
    lower.startsWith('192.168.') ||
    lower.startsWith('169.254.')
  ) {
    return false;
  }
  return true;
}

function inferCategory(text: string): string {
  const lower = text.toLowerCase();
  if (/(code|coding|developer|ide|programming|sdk|api)/.test(lower)) return 'ai-coding';
  if (/(image|photo|illustration|text-to-image|avatar)/.test(lower)) return 'ai-image-generation';
  if (/(video|animation|text-to-video|footage)/.test(lower)) return 'ai-video-generation';
  if (/(voice|audio|speech|music|podcast|tts)/.test(lower)) return 'ai-voice-generation';
  if (/(write|writing|grammar|copywriting|article)/.test(lower)) return 'ai-writing';
  if (/(marketing|seo|campaign|ad creative)/.test(lower)) return 'ai-marketing';
  if (/(learn|tutor|student|education|study)/.test(lower)) return 'ai-education';
  if (/(automate|automation|workflow|webhook)/.test(lower)) return 'ai-automation';
  if (/(crm|sales|customer support|enterprise)/.test(lower)) return 'ai-business';
  if (/(research|paper|academic|citation|scholar)/.test(lower)) return 'ai-research';
  if (/(notes|meeting|transcript|slides|productivity)/.test(lower)) return 'ai-productivity';
  return 'ai-chatbots';
}

function inferPricing(text: string): 'Free' | 'Freemium' | 'Paid' | 'Unknown' {
  const lower = text.toLowerCase();
  if (lower.includes('freemium') || (lower.includes('free') && lower.includes('pro'))) return 'Freemium';
  if (lower.includes('open source') || lower.includes('100% free')) return 'Free';
  if (lower.includes('pricing') || lower.includes('/month') || lower.includes('subscription')) return 'Paid';
  if (lower.includes('free')) return 'Freemium';
  return 'Unknown';
}

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const cronSecret = Deno.env.get('DISCOVERY_CRON_SECRET');

  // Verify caller presents the scheduled pg_cron shared secret
  const providedSecret = req.headers.get('x-discovery-secret');
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const authorized = Boolean(cronSecret && providedSecret === cronSecret);

  if (!authorized) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { data: settings } = await supabase
    .from('discovery_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if (settings?.is_running) {
    return new Response(JSON.stringify({ error: 'Discovery already running' }), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json().catch(() => ({}));
  const triggerType = body?.trigger === 'manual' ? 'manual' : 'scheduled';

  if (triggerType === 'scheduled' && settings?.is_paused) {
    return new Response(JSON.stringify({ skipped: 'Paused' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await supabase
    .from('discovery_settings')
    .update({ is_running: true, last_run_at: new Date().toISOString() })
    .eq('id', 1);

  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  const googleKey = Deno.env.get('GOOGLE_SEARCH_API_KEY');
  const googleCx = Deno.env.get('GOOGLE_SEARCH_CX');
  const tavilyKey = Deno.env.get('TAVILY_API_KEY');
  const serperKey = Deno.env.get('SERPER_API_KEY');

  const provider =
    geminiKey
      ? 'Gemini Google Search Grounding'
      : googleKey && googleCx
        ? 'Google Custom Search API'
        : tavilyKey
          ? 'Tavily Search API'
          : serperKey
            ? 'Serper Search API'
            : 'Public AI Indexes';

  const { data: runRow } = await supabase
    .from('discovery_runs')
    .insert({ trigger_type: triggerType, provider, status: 'running' })
    .select()
    .single();

  try {
    const candidates: Array<{ title: string; url: string; snippet: string; source: string }> = [];

    if (geminiKey) {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          'Use Google Search to find 10 real active AI tools across coding, video, voice, automation, writing, and productivity. Return ONLY a JSON array of {"name", "officialUrl", "description"}.',
        config: { tools: [{ googleSearch: {} }] },
      });
      const rawText = (response.text ?? '')
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const start = rawText.indexOf('[');
      const end = rawText.lastIndexOf(']');
      if (start !== -1 && end > start) {
        const items = JSON.parse(rawText.slice(start, end + 1)) as Array<{
          name?: string;
          officialUrl?: string;
          description?: string;
        }>;
        for (const item of items) {
          if (item.officialUrl && /^https?:\/\//i.test(item.officialUrl)) {
            candidates.push({
              title: item.name ?? '',
              url: item.officialUrl,
              snippet: item.description ?? '',
              source: 'Gemini Google Search Grounding',
            });
          }
        }
      }
    } else if (googleKey && googleCx) {
      const searchUrl = new URL('https://www.googleapis.com/customsearch/v1');
      searchUrl.searchParams.set('key', googleKey);
      searchUrl.searchParams.set('cx', googleCx);
      searchUrl.searchParams.set('q', 'new AI tool official website');
      searchUrl.searchParams.set('num', '10');
      const res = await fetch(searchUrl.toString());
      const json = await res.json();
      for (const item of json.items ?? []) {
        if (item.link) {
          candidates.push({
            title: item.title ?? '',
            url: item.link,
            snippet: item.snippet ?? '',
            source: 'Google Custom Search API',
          });
        }
      }
    } else if (tavilyKey) {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: tavilyKey, query: 'new AI tool official website', max_results: 10 }),
      });
      const json = await res.json();
      for (const item of json.results ?? []) {
        if (item.url) {
          candidates.push({
            title: item.title ?? '',
            url: item.url,
            snippet: item.content ?? '',
            source: 'Tavily Search API',
          });
        }
      }
    } else if (serperKey) {
      const res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-KEY': serperKey },
        body: JSON.stringify({ q: 'new AI tool official website', num: 10 }),
      });
      const json = await res.json();
      for (const item of json.organic ?? []) {
        if (item.link) {
          candidates.push({
            title: item.title ?? '',
            url: item.link,
            snippet: item.snippet ?? '',
            source: 'Serper Search API',
          });
        }
      }
    } else {
      const hnRes = await fetch('https://hn.algolia.com/api/v1/search?query=Show%20HN%20AI&tags=story&hitsPerPage=10');
      const hnJson = await hnRes.json();
      for (const hit of hnJson.hits ?? []) {
        if (hit.url) {
          candidates.push({
            title: String(hit.title ?? '').replace(/^Show HN:\s*/i, ''),
            url: hit.url,
            snippet: hit.story_text ?? '',
            source: 'Hacker News Launch Feed',
          });
        }
      }
    }

    let published = 0;
    let pending = 0;
    let updated = 0;
    let rejected = 0;

    for (const c of candidates) {
      const domain = normalizeDomain(c.url);
      if (!domain || AGGREGATOR_DOMAINS.has(domain)) {
        rejected += 1;
        continue;
      }

      const parsed = new URL(c.url);
      if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !isSafeHostname(parsed.hostname)) {
        rejected += 1;
        continue;
      }

      const origin = `${parsed.protocol}//${parsed.host}`;
      try {
        const siteRes = await fetch(origin, { signal: AbortSignal.timeout(6000) });
        if (!siteRes.ok) {
          rejected += 1;
          continue;
        }
        const html = (await siteRes.text()).slice(0, 150000);
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
        const cleanName = (titleMatch?.[1] ?? c.title).split(/\s+[|\-–]\s+/)[0].trim().slice(0, 60);
        const cleanDesc = (descMatch?.[1] ?? c.snippet).trim().slice(0, 220);

        if (!/\b(ai|artificial intelligence|llm|gpt|agent|model|copilot)\b/i.test(`${cleanName} ${cleanDesc}`)) {
          rejected += 1;
          continue;
        }

        const nowIso = new Date().toISOString();
        const { data: existing } = await supabase
          .from('ai_tools')
          .select('id, description, pricing_type')
          .eq('domain', domain)
          .maybeSingle();

        if (existing) {
          await supabase
            .from('ai_tools')
            .update({
              last_verified_at: nowIso,
              ...(existing.pricing_type === 'Unknown' ? { pricing_type: inferPricing(`${cleanName} ${cleanDesc}`) } : {}),
            })
            .eq('id', existing.id);
          updated += 1;
          continue;
        }

        const isConfident = cleanName.length >= 2 && cleanDesc.length >= 35;
        const status = isConfident ? 'published' : 'pending';
        const slug = `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
        const categorySlug = inferCategory(`${cleanName} ${cleanDesc}`);
        const categoryMap: Record<string, string> = {
          'ai-chatbots': 'AI Chatbots',
          'ai-image-generation': 'AI Image Generation',
          'ai-video-generation': 'AI Video Generation',
          'ai-voice-generation': 'AI Voice Generation',
          'ai-coding': 'AI Coding',
          'ai-writing': 'AI Writing',
          'ai-marketing': 'AI Marketing',
          'ai-education': 'AI Education',
          'ai-productivity': 'AI Productivity',
          'ai-automation': 'AI Automation',
          'ai-business': 'AI Business',
          'ai-research': 'AI Research',
        };

        await supabase.from('ai_tools').insert({
          slug,
          name: cleanName || domain,
          website_url: origin,
          domain,
          logo_url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
          category: categoryMap[categorySlug] ?? 'AI Chatbots',
          pricing_type: inferPricing(`${cleanName} ${cleanDesc}`),
          description: cleanDesc || `${cleanName} AI tool.`,
          status,
          discovery_source: c.source,
          discovered_at: nowIso,
          last_verified_at: nowIso,
        });

        if (status === 'published') published += 1;
        else pending += 1;
      } catch {
        rejected += 1;
      }
    }

    const finishedAt = new Date().toISOString();
    const intervalHours = settings?.interval_hours ?? 24;
    await supabase
      .from('discovery_settings')
      .update({
        is_running: false,
        last_success_at: finishedAt,
        next_run_at: new Date(Date.now() + intervalHours * 3600_000).toISOString(),
      })
      .eq('id', 1);

    if (runRow) {
      await supabase
        .from('discovery_runs')
        .update({
          status: 'completed',
          finished_at: finishedAt,
          candidates_found: candidates.length,
          verified_published: published,
          pending_review: pending,
          updated_existing: updated,
          rejected_count: rejected,
        })
        .eq('id', runRow.id);
    }

    return new Response(JSON.stringify({ ok: true, published, pending, updated, rejected }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 200) : 'Discovery failed';
    await supabase.from('discovery_settings').update({ is_running: false }).eq('id', 1);
    if (runRow) {
      await supabase
        .from('discovery_runs')
        .update({ status: 'failed', finished_at: new Date().toISOString(), error_message: message })
        .eq('id', runRow.id);
    }
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
