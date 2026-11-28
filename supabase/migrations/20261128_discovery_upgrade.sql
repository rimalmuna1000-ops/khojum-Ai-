-- ============================================================================
-- Khojum AI - Automatic Discovery & Verification Migration (for public.ai_tools)
-- Preserves all existing tools, categories, and favorites records.
-- ============================================================================

-- 1. Extend public.ai_tools with discovery, pricing, and metadata columns
ALTER TABLE public.ai_tools
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS domain TEXT,
  ADD COLUMN IF NOT EXISTS highlights TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_popular BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS popularity_score INTEGER DEFAULT 75,
  ADD COLUMN IF NOT EXISTS discovery_source TEXT DEFAULT 'Official Catalog',
  ADD COLUMN IF NOT EXISTS discovered_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.ai_tools
  DROP CONSTRAINT IF EXISTS ai_tools_pricing_type_check;

ALTER TABLE public.ai_tools
  ADD CONSTRAINT ai_tools_pricing_type_check
  CHECK (pricing_type IN ('Free', 'Freemium', 'Paid', 'Unknown', 'free', 'freemium', 'paid', 'unknown'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_tools_domain_unique
  ON public.ai_tools (domain)
  WHERE domain IS NOT NULL;

-- 2. Enforce strict Row Level Security on public.ai_tools (public read for published tools only; service role handles writes)
DROP POLICY IF EXISTS "Users can submit tools" ON public.ai_tools;
DROP POLICY IF EXISTS "Admins can insert tools" ON public.ai_tools;
DROP POLICY IF EXISTS "Admins can update tools" ON public.ai_tools;
DROP POLICY IF EXISTS "Admins can delete tools" ON public.ai_tools;
DROP POLICY IF EXISTS "Public can view published tools" ON public.ai_tools;

CREATE POLICY "Public can view published tools"
ON public.ai_tools FOR SELECT
USING (status = 'published');

-- 3. Discovery Settings table (single configuration row; locked via RLS to server service role)
CREATE TABLE IF NOT EXISTS public.discovery_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  interval_hours INTEGER NOT NULL DEFAULT 24 CHECK (interval_hours BETWEEN 1 AND 168),
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  is_running BOOLEAN NOT NULL DEFAULT FALSE,
  last_run_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '24 hours'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.discovery_settings (id, interval_hours, is_paused, is_running)
VALUES (1, 24, FALSE, FALSE)
ON CONFLICT (id) DO NOTHING;

-- 4. Discovery Runs log table (locked via RLS to server service role)
CREATE TABLE IF NOT EXISTS public.discovery_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  trigger_type TEXT NOT NULL DEFAULT 'scheduled' CHECK (trigger_type IN ('scheduled', 'manual', 'retry')),
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  candidates_found INTEGER NOT NULL DEFAULT 0,
  verified_published INTEGER NOT NULL DEFAULT 0,
  pending_review INTEGER NOT NULL DEFAULT 0,
  updated_existing INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT
);

ALTER TABLE public.discovery_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discovery_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage discovery settings" ON public.discovery_settings;
DROP POLICY IF EXISTS "Admins view discovery runs" ON public.discovery_runs;

-- 5. Clean up deprecated admin-only policies, helper function, and role table if present
DROP FUNCTION IF EXISTS public.is_admin();
DROP TABLE IF EXISTS public.user_roles;

-- 6. Schedule Automatic Discovery every 24 hours via pg_cron + pg_net
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'khojum-ai-daily-discovery';

-- Replace <CRON_SHARED_SECRET> with the value set via `supabase secrets set DISCOVERY_CRON_SECRET=...`
SELECT cron.schedule(
  'khojum-ai-daily-discovery',
  '0 0 * * *',
  $$
  SELECT net.http_post(
    url := 'https://edofhpwtkscomhqsnxwq.supabase.co/functions/v1/discover-ai-tools',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-discovery-secret', '<CRON_SHARED_SECRET>'
    ),
    body := jsonb_build_object('trigger', 'scheduled')
  );
  $$
);
