import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { connectStore } from '../src/store.js';
import { MemoryStore } from './memory-store.js';
import { MongoClient } from 'mongodb';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9tQAAAAASUVORK5CYII=';
const uri = process.env.TEST_MONGODB_URI;
const dbName = 'ripple_test_' + Date.now();
let connection, server, base;
before(async () => {
  connection = uri ? await connectStore(uri, dbName) : { store: new MemoryStore(), close: async () => {} };
  server = createApp(connection.store, {jwtSecret: 'test-only-secret-with-at-least-32-characters'}).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = 'http://127.0.0.1:' + server.address().port + '/api';
});
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (connection) await connection.close();
  if (uri) {
    const client = new MongoClient(uri);
    await client.connect(); await client.db(dbName).dropDatabase(); await client.close();
  }
});
async function request(path, { body, token, method = body !== undefined ? 'POST' : 'GET' } = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? {Authorization:'Bearer '+token} : {}) }, ...(body !== undefined ? {body:JSON.stringify(body)} : {}) });
  return { status: res.status, data: await res.json() };
}
test('two accounts, public feed, text/image/both, likes, comments, search and pagination', async () => {
  const a = await request('/auth/signup', {body:{username:'Asha',email:'asha@example.test',password:'strong-pass-1'}});
  assert.equal(a.status,201); assert.equal(a.data.user.username,'Asha'); assert.ok(a.data.token); assert.equal(a.data.user.passwordHash,undefined);
  const b = await request('/auth/signup', {body:{username:'Vikram',email:'vikram@example.test',password:'strong-pass-2'}});
  assert.equal(b.status,201);
  assert.equal((await request('/auth/signup',{body:{username:'Another',email:'ASHA@example.test',password:'strong-pass-3'}})).status,409);
  assert.equal((await request('/auth/login',{body:{email:'asha@example.test',password:'wrongpass'}})).status,401);
  const login = await request('/auth/login',{body:{email:'ASHA@example.test',password:'strong-pass-1'}});
  assert.equal(login.status,200);
  const token = login.data.token;
  assert.equal((await request('/auth/me',{token})).data.user.username,'Asha');
  assert.equal((await request('/posts',{body:{text:'not authorized'}})).status,401);
  assert.equal((await request('/posts',{token,body:{text:'  '}})).status,400);
  assert.equal((await request('/posts',{token,body:{image:'data:image/svg+xml;base64,AAAA'}})).status,400);
  const text = await request('/posts',{token,body:{text:'Coffee and code'}});
  assert.equal(text.status,201); assert.equal(text.data.post.author.username,'Asha');
  assert.equal(text.data.post.author.email,undefined);
  const photo = await request('/posts',{token,body:{image}});
  assert.equal(photo.status,201); assert.equal(photo.data.post.image,image);
  const both = await request('/posts',{token:b.data.token,body:{text:'A little photo for today',image}});
  assert.equal(both.status,201);
  const postId = text.data.post.id;
  const liked = await request('/posts/'+postId+'/like',{token:b.data.token,body:{}});
  assert.equal(liked.status,200); assert.equal(liked.data.post.likeCount,1); assert.equal(liked.data.post.likes[0].username,'Vikram');
  const unliked = await request('/posts/'+postId+'/like',{token:b.data.token,body:{}});
  assert.equal(unliked.data.post.likeCount,0);
  await request('/posts/'+postId+'/like',{token:b.data.token,body:{}});
  const commented = await request('/posts/'+postId+'/comments',{token:b.data.token,body:{text:'Nice work!'}});
  assert.equal(commented.status,201); assert.equal(commented.data.post.comments[0].user.username,'Vikram');
  assert.equal(commented.data.post.commentCount,1);
  assert.equal((await request('/posts/'+postId+'/comments',{token:b.data.token,body:{text:'  '}})).status,400);
  const page1 = await request('/posts?limit=2');
  assert.equal(page1.data.posts.length,2); assert.ok(page1.data.nextCursor);
  const page2 = await request('/posts?limit=2&cursor='+encodeURIComponent(page1.data.nextCursor));
  assert.equal(page2.data.posts.length,1); assert.equal(page2.data.nextCursor,null); assert.notEqual(page2.data.posts[0].id,page1.data.posts[0].id);
  const match = await request('/posts?search=Coffee'); assert.equal(match.data.posts.length,1); assert.equal(match.data.posts[0].id,postId);
  assert.equal((await request('/posts?sort=liked')).data.posts[0].id,postId);
  assert.equal((await request('/posts?sort=discussed')).data.posts[0].id,postId);
  assert.equal((await request('/posts?author='+a.data.user.id)).data.posts.length,2);
  assert.equal((await request('/posts/not-an-id/like',{token,body:{}})).status,400);
  if (uri) {
    const client = new MongoClient(uri); await client.connect();
    const names = (await client.db(dbName).listCollections().toArray()).map(c => c.name).sort();
    assert.deepEqual(names,['posts','users']);
    const persisted = await client.db(dbName).collection('users').findOne({email:'asha@example.test'});
    assert.notEqual(persisted.passwordHash,'strong-pass-1');
    await client.close();
  }
});
