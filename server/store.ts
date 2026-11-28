import fs from 'fs';
import path from 'path';
import type { AITool, DiscoveryRun, DiscoverySettings } from '../src/types/tool';
import { VERIFIED_TOOLS } from '../src/data/tools';

import { isGeminiGroundingConfigured } from './geminiSearch';

export interface StoredUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  provider?: 'google';
  favorites: string[];
  createdAt: string;
  lastLoginAt?: string;
}

export interface DatabaseState {
  tools: AITool[];
  settings: DiscoverySettings;
  runs: DiscoveryRun[];
  users: StoredUser[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'khojum-db.json');

function getActiveProviderName(): string {
  if (isGeminiGroundingConfigured()) {
    return 'Gemini Google Search Grounding';
  }
  if (process.env.GOOGLE_SEARCH_API_KEY && process.env.GOOGLE_SEARCH_CX) {
    return 'Google Custom Search API';
  }
  if (process.env.TAVILY_API_KEY) {
    return 'Tavily Search API';
  }
  if (process.env.SERPER_API_KEY) {
    return 'Serper Search API';
  }
  return 'Public AI Indexes (Hacker News & GitHub API)';
}

function createInitialState(): DatabaseState {
  const now = Date.now();
  const nextRun = new Date(now + 24 * 60 * 60 * 1000).toISOString();

  return {
    tools: [...VERIFIED_TOOLS],
    settings: {
      intervalHours: 24,
      isPaused: false,
      isRunning: false,
      lastRunAt: null,
      lastSuccessAt: null,
      nextRunAt: nextRun,
      activeProvider: getActiveProviderName(),
    },
    runs: [],
    users: [],
  };
}

let cachedState: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (cachedState) {
    cachedState.settings.activeProvider = getActiveProviderName();
    return cachedState;
  }

  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.tools)) {
        // Ensure any stale lock from an unexpected restart is cleared
        parsed.settings.isRunning = false;
        parsed.settings.activeProvider = getActiveProviderName();
        cachedState = parsed;
        return cachedState;
      }
    }
  } catch {
    // Fall back to fresh initial state if JSON file is corrupted
  }

  cachedState = createInitialState();
  saveDb();
  return cachedState;
}

export function saveDb(): void {
  if (!cachedState) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(cachedState, null, 2), 'utf-8');
}
