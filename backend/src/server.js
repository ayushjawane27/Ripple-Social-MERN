import 'dotenv/config';
import { connectStore } from './store.js';
import { createApp } from './app.js';

const { MONGODB_URI, MONGODB_DB = 'ripple_social', JWT_SECRET, CLIENT_ORIGIN = 'http://localhost:5173,http://127.0.0.1:5173', PORT = 5000 } = process.env;
if (!MONGODB_URI || !JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('Configure MONGODB_URI and JWT_SECRET (32+ characters) in backend/.env first.');
  process.exit(1);
}
const { store, close } = await connectStore(MONGODB_URI, MONGODB_DB);
const app = createApp(store, { jwtSecret: JWT_SECRET, origins: CLIENT_ORIGIN.split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean), proxy: process.env.TRUST_PROXY === 'true' });
const server = app.listen(PORT, '0.0.0.0', () => console.log('Ripple API listening on port ' + PORT));
function shutdown() { server.close(async () => { await close(); process.exit(0); }); }
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
