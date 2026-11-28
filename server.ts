import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { CATEGORIES } from './src/data/categories';
import {
  type AuthenticatedRequest,
  getPublicSupabaseConfig,
  requireUser,
} from './server/auth';
import { startDiscoveryScheduler } from './server/discovery';
import { getDb, saveDb } from './server/store';
import { syncCatalogFromSupabase } from './server/supabaseSync';

const PORT = 3000;

function upsertGoogleUserFromAuth(auth: NonNullable<AuthenticatedRequest['auth']>) {
  const db = getDb();
  const now = new Date().toISOString();

  let user = db.users.find((u) => u.id === auth.sub || u.email === auth.email);
  if (!user) {
    user = {
      id: auth.sub,
      email: auth.email,
      fullName: auth.fullName,
      avatarUrl: auth.avatarUrl,
      provider: 'google',
      favorites: [],
      createdAt: now,
      lastLoginAt: now,
    };
    db.users.push(user);
  } else {
    user.id = auth.sub;
    user.email = auth.email;
    user.fullName = auth.fullName;
    user.avatarUrl = auth.avatarUrl;
    user.provider = 'google';
    user.lastLoginAt = now;
  }

  saveDb();
  return user;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Initialize persistent store, optional Supabase sync, and 24h discovery scheduler
  getDb();
  void syncCatalogFromSupabase();
  startDiscoveryScheduler();

  // =========================================================================
  // Public Catalog Routes (Strictly Approved Tools Only)
  // =========================================================================
  app.get('/api/categories', (_req, res) => {
    res.json({ categories: CATEGORIES });
  });

  app.get('/api/tools', (_req, res) => {
    const db = getDb();
    const approved = db.tools.filter((t) => t.status === 'approved');
    res.json({ tools: approved });
  });

  app.get('/api/tools/:slug', (req, res) => {
    const db = getDb();
    const tool = db.tools.find(
      (t) => t.slug === req.params.slug && t.status === 'approved',
    );
    if (!tool) {
      res.status(404).json({ error: 'Tool not found' });
      return;
    }
    res.json({ tool });
  });

  // =========================================================================
  // Supabase Google OAuth Configuration, Callback & Session Routes
  // =========================================================================
  app.get('/api/auth/config', (_req, res) => {
    res.json(getPublicSupabaseConfig());
  });

  app.get(['/auth/callback', '/auth/callback/'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/webp" href="/assets/aistudio/Khojum_AI_Logo_under_1MB__2__d532e532.webp" />
    <title>Completing Google Sign-In | Khojum AI</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: system-ui, -apple-system, sans-serif;
        background: #111019;
        color: #ffffff;
        padding: 24px;
        text-align: center;
      }
      .card {
        max-width: 380px;
        padding: 28px;
        border-radius: 16px;
        background: #1b1530;
        border: 1px solid #2e2550;
      }
      p { color: #cbd5e1; font-size: 14px; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1 style="margin: 0 0 8px; font-size: 18px;">Signing you in with Google...</h1>
      <p id="status">Completing your Khojum AI session. This window will close automatically.</p>
    </div>
    <script>
      (function () {
        var payload = {
          type: 'KHOJUM_GOOGLE_AUTH_CALLBACK',
          search: window.location.search || '',
          hash: window.location.hash || ''
        };

        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var channel = new BroadcastChannel('khojum_google_auth');
            channel.postMessage(payload);
            channel.close();
          }
        } catch (e) {}

        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(payload, '*');
            window.close();
            setTimeout(function () {
              document.getElementById('status').textContent =
                'Signed in successfully. You may close this window and return to Khojum AI.';
            }, 400);
            return;
          }
        } catch (e) {}

        var targetHash = payload.hash && payload.hash.indexOf('access_token=') !== -1
          ? payload.hash
          : '#/' + (payload.search || '');
        window.location.replace('/' + (payload.search || '') + targetHash);
      })();
    </script>
  </body>
</html>`);
  });

  app.post('/api/auth/session', requireUser, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const user = upsertGoogleUserFromAuth(auth);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl || '',
      },
      favorites: user.favorites,
    });
  });

  app.get('/api/auth/me', requireUser, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const user = upsertGoogleUserFromAuth(auth);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl || '',
      },
      favorites: user.favorites,
    });
  });

  app.post('/api/favorites/:toolId', requireUser, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = upsertGoogleUserFromAuth(req.auth!);

    const { toolId } = req.params;
    const exists = db.tools.some((t) => t.id === toolId && t.status === 'approved');
    if (!exists) {
      res.status(404).json({ error: 'Approved tool not found.' });
      return;
    }

    if (!user.favorites.includes(toolId)) {
      user.favorites.push(toolId);
      saveDb();
    }
    res.json({ favorites: user.favorites });
  });

  app.delete('/api/favorites/:toolId', requireUser, (req: AuthenticatedRequest, res) => {
    const user = upsertGoogleUserFromAuth(req.auth!);
    user.favorites = user.favorites.filter((id) => id !== req.params.toolId);
    saveDb();
    res.json({ favorites: user.favorites });
  });

  // =========================================================================
  // Frontend Serving (Vite Middleware in Dev, Static dist/ in Production)
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Khojum AI server listening on http://localhost:${PORT}`);
  });
}

void startServer();
