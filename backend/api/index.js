import { connectStore } from '../src/store.js';
import { createApp } from '../src/app.js';

function parseOrigins(raw) {
  return (raw || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map(s => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

async function getApp() {
  if (!globalThis.__rippleAppPromise) {
    const { MONGODB_URI, MONGODB_DB = 'ripple_social', JWT_SECRET, CLIENT_ORIGIN } = process.env;
    if (!MONGODB_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
      throw Object.assign(new Error('Server environment variables are not configured.'), { status: 500 });
    }
    globalThis.__rippleAppPromise = connectStore(MONGODB_URI, MONGODB_DB)
      .then(({ store }) => createApp(store, {
        jwtSecret: JWT_SECRET,
        origins: parseOrigins(CLIENT_ORIGIN),
        proxy: true,
      }))
      .catch(error => {
        globalThis.__rippleAppPromise = null;
        throw error;
      });
  }
  return globalThis.__rippleAppPromise;
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (error) {
    console.error('Initialization failed:', error?.name || 'Error', error?.message || '');
    if (!res.headersSent) {
      res.statusCode = error?.status || 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Service temporarily unavailable. Please try again.' }));
    }
  }
}
