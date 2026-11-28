export type ThemeMode = 'light' | 'dark';

export type PricingModel = 'Free' | 'Freemium' | 'Paid' | 'Unknown';

export type ToolStatus = 'pending' | 'approved' | 'rejected';

export type SortOption = 'newest' | 'popular' | 'name';

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  iconName:
    | 'MessageSquare'
    | 'Image'
    | 'Video'
    | 'Mic'
    | 'Code2'
    | 'PenTool'
    | 'Megaphone'
    | 'GraduationCap'
    | 'Zap'
    | 'Workflow'
    | 'Briefcase'
    | 'FlaskConical';
}

export interface AITool {
  id: string;
  slug: string;
  name: string;
  websiteUrl: string;
  domain: string;
  logoUrl: string;
  categorySlug: string;
  pricing: PricingModel;
  shortDescription: string;
  fullDescription: string;
  highlights: string[];
  isFeatured: boolean;
  isPopular: boolean;
  popularityScore: number;
  createdAt: string;
  discoveredAt?: string;
  lastVerifiedAt?: string;
  discoverySource?: string;
  status: ToolStatus;
}

export interface DiscoverySettings {
  intervalHours: number;
  isPaused: boolean;
  isRunning: boolean;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  nextRunAt: string | null;
  activeProvider: string;
}

export interface DiscoveryRun {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  triggerType: 'scheduled' | 'manual' | 'retry';
  provider: string;
  status: 'running' | 'completed' | 'failed';
  candidatesFound: number;
  verifiedPublished: number;
  pendingReview: number;
  updatedExisting: number;
  rejectedCount: number;
  errorMessage: string | null;
}

export interface DiscoveryStats {
  totalDiscovered: number;
  totalVerified: number;
  totalAutoPublished: number;
  totalPending: number;
  totalRejected: number;
}
