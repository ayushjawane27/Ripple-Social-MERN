import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { validId } from './store.js';

const MAX_TEXT = 1500, MAX_COMMENT = 500, MAX_IMAGE_BYTES = 1_500_000;
const fail = (status, message) => Object.assign(new Error(message), { status });
const clean = (value, field, max, required = false) => {
  if (value == null && !required) return '';
  if (typeof value !== 'string') throw fail(400, field + ' must be text.');
  const str = value.trim();
  if ((required && !str) || str.length > max) throw fail(400, field + ' is required or too long (maximum ' + max + ' characters).');
  return str;
};
const getEmail = value => {
  const email = clean(value, 'Email', 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400, 'Enter a valid email address.');
  return email;
};
const getPassword = value => {
  if (typeof value !== 'string' || value.length < 8 || Buffer.byteLength(value) > 72)
    throw fail(400, 'Password must have at least 8 characters and at most 72 bytes.');
  return value;
};
export function validateImage(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw fail(400, 'Invalid image.');
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw fail(400, 'Upload a JPG, PNG or WebP image.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > MAX_IMAGE_BYTES) throw fail(400, 'Image must be under 1.5 MB after compression.');
  const mime = match[1];
  const supported =
    (mime === 'jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (mime === 'png' && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
    (mime === 'webp' && bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP');
  if (!supported) throw fail(400, 'The selected file is not a supported image.');
  return value;
}
const safeUser = user => ({ id: String(user._id), username: user.username, email: user.email });

export function createApp(store, { jwtSecret, origins = ['http://localhost:5173'], proxy = false } = {}) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters.');
  const app = express();
  if (proxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin(origin, cb) {
    if (!origin || origins.includes(origin)) return cb(null, true);
    cb(fail(403, 'This origin is not authorized.'));
  } }));
  app.use(express.json({ limit: '2.2mb' }));
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 35, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Try again later.' } });
  function session(user) {
    return { user: safeUser(user), token: jwt.sign({ sub: String(user._id) }, jwtSecret, { expiresIn: '7d', algorithm: 'HS256' }) };
  }
  async function requireAuth(req, res, next) {
    const token = /^Bearer (.+)$/.exec(req.get('Authorization') || '')?.[1];
    if (!token) throw fail(401, 'Please log in first.');
    let decoded;
    try { decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }); }
    catch { throw fail(401, 'Session expired. Please log in again.'); }
    if (!validId(decoded.sub)) throw fail(401, 'Invalid session.');
    const user = await store.findUserById(decoded.sub);
    if (!user) throw fail(401, 'Account not found.');
    req.user = safeUser(user);
    next();
  }
  app.get('/', (_req, res) => res.json({ status: 'ok', service: 'ripple-social-api', health: '/api/health' }));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.post('/api/auth/signup', authLimiter, async (req, res) => {
    const { username, email, password } = req.body || {};
    const name = clean(username, 'Username', 40, true);
    if (name.length < 2) throw fail(400, 'Username needs at least 2 characters.');
    const normalized = getEmail(email);
    const secret = getPassword(password);
    const passwordHash = await bcrypt.hash(secret, 12);
    let user;
    try { user = await store.createUser({ username: name, email: normalized, passwordHash }); }
    catch (error) { if (error.code === 11000) throw fail(409, 'An account with this email already exists.'); throw error; }
    res.status(201).json(session(user));
  });
  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const { email, password } = req.body || {};
    const user = await store.findUserByEmail(getEmail(email));
    if (!user || !await bcrypt.compare(getPassword(password), user.passwordHash))
      throw fail(401, 'Incorrect email or password.');
    res.json(session(user));
  });
  app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));

  app.get('/api/posts', async (req, res) => {
    const sort = req.query.sort || 'latest';
    if (!['latest', 'liked', 'discussed'].includes(sort)) throw fail(400, 'Invalid sort.');
    const limit = Number(req.query.limit || 8);
    if (!Number.isInteger(limit) || limit < 1 || limit > 15) throw fail(400, 'Limit must be between 1 and 15.');
    const search = clean(req.query.search, 'Search', 100);
    const cursor = clean(req.query.cursor, 'Cursor', 500);
    const authorId = clean(req.query.author, 'Author', 24);
    if (authorId && !validId(authorId)) throw fail(400, 'Invalid author.');
    res.json(await store.listPosts({ sort, limit, search, cursor, authorId }));
  });
  app.post('/api/posts', requireAuth, async (req, res) => {
    const text = clean(req.body?.text, 'Post', MAX_TEXT);
    const image = validateImage(req.body?.image);
    if (!text && !image) throw fail(400, 'Add text or an image before posting.');
    res.status(201).json({ post: await store.createPost({ author: req.user, text, image }) });
  });
  app.post('/api/posts/:id/like', requireAuth, async (req, res) => {
    if (!validId(req.params.id)) throw fail(400, 'Invalid post ID.');
    const post = await store.toggleLike(req.params.id, req.user);
    if (!post) throw fail(404, 'Post not found.');
    res.json({ post });
  });
  app.post('/api/posts/:id/comments', requireAuth, async (req, res) => {
    if (!validId(req.params.id)) throw fail(400, 'Invalid post ID.');
    const text = clean(req.body?.text, 'Comment', MAX_COMMENT, true);
    const post = await store.addComment(req.params.id, req.user, text);
    if (!post) throw fail(404, 'Post not found.');
    res.status(201).json({ post });
  });

  app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use((error, _req, res, _next) => {
    const status = error.status || error.statusCode || 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' :
      status === 413 ? 'Image or request is too large.' : error.message });
  });
  return app;
}
