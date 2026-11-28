import { GoogleGenAI } from '@google/genai';

export interface GroundedSearchCandidate {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

interface ParsedToolSuggestion {
  name?: string;
  officialUrl?: string;
  description?: string;
}

export function isGeminiGroundingConfigured(): boolean {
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

function extractJsonArrayFromText(rawText: string): ParsedToolSuggestion[] {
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
    return Array.isArray(parsed) ? (parsed as ParsedToolSuggestion[]) : [];
  } catch {
    return [];
  }
}

export async function searchAiToolsWithGeminiGrounding(
  existingDomains: Set<string>,
): Promise<GroundedSearchCandidate[]> {
  const ai = getGeminiClient();
  const sampleExisting = Array.from(existingDomains).slice(0, 20).join(', ');

  const prompt = [
    'Use Google Search to find 10 real, currently active AI tools or AI company products launched or updated recently across categories such as AI Coding, AI Video Generation, AI Voice Generation, AI Automation, AI Research, AI Writing, and AI Productivity.',
    sampleExisting
      ? `Avoid returning these already-cataloged domains: ${sampleExisting}.`
      : '',
    'Return ONLY a valid JSON array where each item has:',
    '- "name": official product or company name',
    '- "officialUrl": exact official https:// homepage URL (no aggregators, no social media links)',
    '- "description": concise 1-sentence factual description of what the AI tool does',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
    },
  });

  const candidates: GroundedSearchCandidate[] = [];
  const seenUrls = new Set<string>();

  const text = response.text ?? '';
  const suggestions = extractJsonArrayFromText(text);

  for (const item of suggestions) {
    const rawUrl = (item.officialUrl ?? '').trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
    if (seenUrls.has(rawUrl)) continue;
    seenUrls.add(rawUrl);

    candidates.push({
      title: (item.name ?? '').trim(),
      url: rawUrl,
      snippet: (item.description ?? '').trim(),
      source: 'Gemini Google Search Grounding',
    });
  }

  // Also inspect groundingChunks for verified web URIs (excluding internal search redirect wrappers)
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const chunk of chunks) {
    const webUri = chunk.web?.uri?.trim();
    const webTitle = chunk.web?.title?.trim() ?? '';
    if (!webUri || !/^https?:\/\//i.test(webUri)) continue;
    if (webUri.includes('vertexaisearch.cloud.google.com')) continue;
    if (seenUrls.has(webUri)) continue;
    seenUrls.add(webUri);

    candidates.push({
      title: webTitle,
      url: webUri,
      snippet: '',
      source: 'Gemini Google Search Grounding',
    });
  }

  if (candidates.length === 0) {
    throw new Error('Gemini Google Search grounding returned no verifiable tool URLs.');
  }

  return candidates;
}
