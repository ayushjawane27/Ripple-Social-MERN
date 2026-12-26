// Test double only. The running application always requires MongoDB.
import { randomBytes } from 'node:crypto';
const id = () => randomBytes(12).toString('hex');
const copy = value => structuredClone(value);
export class MemoryStore {
  users = [];
  posts = [];
  async createUser(user) {
    if (this.users.some(u => u.email === user.email)) throw Object.assign(new Error('duplicate'), { code: 11000 });
    const doc = { ...user, _id: id() };
    this.users.push(doc);
    return copy(doc);
  }
  async findUserByEmail(email) { return copy(this.users.find(u => u.email === email)); }
  async findUserById(id) { return copy(this.users.find(u => u._id === id)); }
  async createPost({ author, text, image }) {
    const post = { id: id(), author: { id: author.id, username: author.username }, text, image, createdAt: new Date().toISOString(), likes: [], comments: [], likeCount: 0, commentCount: 0 };
    this.posts.push(post);
    return copy(post);
  }
  async listPosts({ sort, limit, search, authorId, cursor }) {
    const field = sort === 'liked' ? 'likeCount' : sort === 'discussed' ? 'commentCount' : 'createdAt';
    const filtered = this.posts.filter(p => (!search || (p.text + ' ' + p.author.username).toLowerCase().includes(search.toLowerCase())) && (!authorId || p.author.id === authorId));
    filtered.sort((a,b) => a[field] === b[field] ? b.id.localeCompare(a.id) : a[field] > b[field] ? -1 : 1);
    const index = cursor ? filtered.findIndex(p => p.id === cursor) + 1 : 0;
    const page = filtered.slice(index, index + limit);
    return { posts: copy(page), nextCursor: index + limit < filtered.length ? page.at(-1).id : null };
  }
  async toggleLike(postId, user) {
    const p = this.posts.find(p => p.id === postId); if (!p) return null;
    if (p.likes.some(l => l.id === user.id)) p.likes = p.likes.filter(l => l.id !== user.id);
    else p.likes.push({ id: user.id, username: user.username });
    p.likeCount = p.likes.length; return copy(p);
  }
  async addComment(postId, user, text) {
    const p = this.posts.find(p => p.id === postId); if (!p) return null;
    p.comments.push({ id: id(), user: { id: user.id, username: user.username }, text, createdAt: new Date().toISOString() });
    p.commentCount = p.comments.length; return copy(p);
  }
}
