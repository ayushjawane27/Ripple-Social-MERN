import { MongoClient, ObjectId } from 'mongodb';

const sorts = {
  latest: { field: 'createdAt', order: { createdAt: -1, _id: -1 } },
  liked: { field: 'likeCount', order: { likeCount: -1, _id: -1 } },
  discussed: { field: 'commentCount', order: { commentCount: -1, _id: -1 } },
};
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const validId = id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);
const objectId = id => new ObjectId(id);

// Public API never receives password hashes or email addresses in posts.
export function publicPost(post) {
  return {
    id: String(post._id),
    author: { id: String(post.author.id), username: post.author.username },
    text: post.text,
    image: post.image,
    createdAt: post.createdAt,
    likes: post.likes.map(like => ({ id: String(like.id), username: like.username })),
    comments: post.comments.map(c => ({ id: String(c.id), user: { id: String(c.user.id), username: c.user.username }, text: c.text, createdAt: c.createdAt })),
    likeCount: post.likeCount,
    commentCount: post.commentCount,
  };
}

export function encodeCursor(post, sort) {
  const field = sorts[sort].field;
  return Buffer.from(JSON.stringify({ id: String(post._id), value: post[field], sort })).toString('base64url');
}

function decodeCursor(cursor, sort) {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    if (parsed.sort !== sort || !validId(parsed.id)) throw Error();
    if (sort === 'latest') {
      if (typeof parsed.value !== 'string' || isNaN(Date.parse(parsed.value))) throw Error();
      parsed.value = new Date(parsed.value);
    } else if (!Number.isSafeInteger(parsed.value) || parsed.value < 0) throw Error();
    return parsed;
  } catch {
    throw Object.assign(new Error('Invalid feed cursor. Refresh the feed.'), { status: 400 });
  }
}

export async function connectStore(uri, dbName = 'ripple_social') {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000, connectTimeoutMS: 10000, maxPoolSize: 5 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const store = new MongoStore(db);
    await store.init();
    return { store, close: () => client.close() };
  } catch (error) {
    await client.close();
    throw error;
  }
}

export class MongoStore {
  constructor(db) {
    // Exactly two collections. Likes and comments are embedded within posts.
    this.users = db.collection('users');
    this.posts = db.collection('posts');
  }
  async init() {
    await Promise.all([
      this.users.createIndex({ email: 1 }, { unique: true }),
      this.posts.createIndex({ createdAt: -1, _id: -1 }),
      this.posts.createIndex({ likeCount: -1, _id: -1 }),
      this.posts.createIndex({ commentCount: -1, _id: -1 }),
      this.posts.createIndex({ 'author.id': 1, createdAt: -1, _id: -1 }),
    ]);
  }
  async createUser(user) {
    const doc = { ...user, createdAt: new Date() };
    const result = await this.users.insertOne(doc);
    return { ...doc, _id: result.insertedId };
  }
  async findUserByEmail(email) { return this.users.findOne({ email }); }
  async findUserById(id) { return this.users.findOne({ _id: objectId(id) }); }
  async createPost({ author, text, image }) {
    const doc = {
      author: { id: objectId(author.id), username: author.username },
      text, image, createdAt: new Date(), likes: [], comments: [],
      likeCount: 0, commentCount: 0,
    };
    await this.posts.insertOne(doc);
    return publicPost(doc);
  }
  async listPosts({ sort = 'latest', cursor, limit, search, authorId }) {
    const { field, order } = sorts[sort];
    const filters = [];
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      filters.push({ $or: [{ text: pattern }, { 'author.username': pattern }] });
    }
    if (authorId) filters.push({ 'author.id': objectId(authorId) });
    const previous = decodeCursor(cursor, sort);
    if (previous) filters.push({ $or: [
      { [field]: { $lt: previous.value } },
      { [field]: previous.value, _id: { $lt: objectId(previous.id) } },
    ] });
    const documents = await this.posts.find(filters.length ? { $and: filters } : {})
      .sort(order).limit(limit + 1).toArray();
    const page = documents.slice(0, limit);
    return {
      posts: page.map(publicPost),
      nextCursor: documents.length > limit ? encodeCursor(page.at(-1), sort) : null,
    };
  }
  async toggleLike(postId, user) {
    const id = objectId(user.id);
    // The aggregation update is atomic, so one user cannot accidentally like twice.
    const doc = await this.posts.findOneAndUpdate({ _id: objectId(postId) }, [
      { $set: { likes: { $cond: [
        { $in: [id, '$likes.id'] },
        { $filter: { input: '$likes', as: 'like', cond: { $ne: ['$$like.id', id] } } },
        { $concatArrays: ['$likes', [{ id, username: { $literal: user.username } }]] },
      ] } } },
      { $set: { likeCount: { $size: '$likes' } } },
    ], { returnDocument: 'after' });
    return doc ? publicPost(doc) : null;
  }
  async addComment(postId, user, text) {
    const comment = { id: new ObjectId(), user: { id: objectId(user.id), username: user.username }, text, createdAt: new Date() };
    // Guard document size while keeping comments and their counter in sync.
    const doc = await this.posts.findOneAndUpdate(
      { _id: objectId(postId), commentCount: { $lt: 1000 } },
      { $push: { comments: comment }, $inc: { commentCount: 1 } },
      { returnDocument: 'after' },
    );
    if (!doc && await this.posts.findOne({ _id: objectId(postId) }, { projection: { _id: 1 } })) {
      throw Object.assign(new Error('This post has reached its comment limit.'), { status: 409 });
    }
    return doc ? publicPost(doc) : null;
  }
}
