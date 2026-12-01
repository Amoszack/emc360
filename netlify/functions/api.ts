import serverless from 'serverless-http';
import { createExpressApp, ensureAppInitialized } from '../../server/app';

// Lazily create & cache Express app across warm Netlify Function invocations
let cachedHandler: ReturnType<typeof serverless> | null = null;

function getHandler() {
  if (!cachedHandler) {
    ensureAppInitialized();
    const app = createExpressApp();
    cachedHandler = serverless(app);
  }
  return cachedHandler;
}

function normalizePath(rawPath: string | undefined): string {
  if (!rawPath || rawPath === '/') return '/api';
  if (rawPath.startsWith('/.netlify/functions/api')) {
    const rest = rawPath.slice('/.netlify/functions/api'.length);
    return `/api${rest || ''}`;
  }
  if (rawPath.startsWith('/api')) {
    return rawPath;
  }
  return `/api${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`;
}

export const handler = async (event: any, context: any) => {
  if (context && typeof context === 'object') {
    context.callbackWaitsForEmptyEventLoop = false;
  }

  // Normalize path across Netlify Redirects, Netlify Dev, and direct function invocations
  const normalizedEvent = {
    ...event,
    path: normalizePath(event?.path ?? event?.rawPath),
    ...(event?.rawPath ? { rawPath: normalizePath(event.rawPath) } : {}),
  };

  const fnHandler = getHandler();
  return fnHandler(normalizedEvent, context);
};
