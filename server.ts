import express from 'express';
import http from 'node:http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createExpressApp, ensureAppInitialized } from './server/app';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite Persistent Database & seed schemas
ensureAppInitialized();

function getPort(): number {
  const portIdx = process.argv.indexOf('--port');
  if (portIdx !== -1 && process.argv[portIdx + 1]) {
    const parsed = parseInt(process.argv[portIdx + 1], 10);
    if (!isNaN(parsed)) return parsed;
  }
  const portEqArg = process.argv.find(arg => arg.startsWith('--port='));
  if (portEqArg) {
    const parsed = parseInt(portEqArg.split('=')[1], 10);
    if (!isNaN(parsed)) return parsed;
  }
  if (process.env.DEFAULT_APP_PORT) {
    const parsed = parseInt(process.env.DEFAULT_APP_PORT, 10);
    if (!isNaN(parsed)) return parsed;
  }
  if (process.env.PORT && process.env.PORT !== process.env.NGINX_PORT) {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return 3000;
}

const app = createExpressApp();
const PORT = getPort();

process.on('uncaughtException', (err) => {
  console.error('[EMC 360 UncaughtException]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[EMC 360 UnhandledRejection]', reason);
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);
  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  await new Promise<void>(resolve => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`EMC 360 server running on http://localhost:${PORT} and http://0.0.0.0:${PORT}`);
      resolve();
    });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
