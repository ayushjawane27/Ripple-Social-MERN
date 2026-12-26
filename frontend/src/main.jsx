import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowRight, CircleHelp, Heart, House, ImagePlus, LogIn, LogOut, MessageCircle, Plus, Search, Send, UserRound, Waves, X, RefreshCw, Moon, Sun, CheckCircle2, Globe2 } from 'lucide-react';
import { api, feedPath } from './api.js';
import { prepareImage } from './image.js';
import './styles.css';

const SESSION_KEY = 'ripple-session';
const loadSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch { return null; } };
const initial = name => name?.split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('') || '?';
function Avatar({ name, size = '' }) {
  const colors = ['mint', 'peach', 'lavender', 'blue', 'gold'];
  const index = [...(name || '?')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % colors.length;
  return <span className={'avatar ' + colors[index] + ' ' + size} aria-hidden="true">{initial(name)}</span>;
}
function timeAgo(value) {
  const date = new Date(value), elapsed = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (elapsed < 60) return 'Just now';
  if (elapsed < 3600) return Math.floor(elapsed / 60) + 'm ago';
  if (elapsed < 86400) return Math.floor(elapsed / 3600) + 'h ago';
  if (elapsed < 604800) return Math.floor(elapsed / 86400) + 'd ago';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
    return () => ref.current?.close();
  }, []);
  return <dialog ref={ref} className="modal" onCancel={close} onClick={e => { if (e.target === ref.current) close(); }}>
    <div className="modal-inner">
      <div className="modal-top"><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={22}/></button></div>
      {children}
    </div>
  </dialog>;
}

function AuthModal({ mode, setMode, close, onSession }) {
  const [username, setUsername] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [pending, setPending] = useState(false), [error, setError] = useState('');
  const signup = mode === 'signup';
  async function submit(e) {
    e.preventDefault(); setError(''); setPending(true);
    try {
      const data = await api('/auth/' + mode, { method: 'POST', body: { username, email, password } });
      onSession(data);
    } catch (err) { setError(err.message); }
    finally { setPending(false); }
  }
  return <Modal title={signup ? 'Join Ripple' : 'Welcome back'} close={close}>
    <p className="muted auth-intro">{signup ? 'Create an account to share a moment and join the conversation.' : 'Log in to post, like and comment.'}</p>
    <form onSubmit={submit} className="auth-form">
      {signup && <label>Username<input autoComplete="nickname" value={username} onChange={e => setUsername(e.target.value)} minLength={2} maxLength={40} required placeholder="Your name"/></label>}
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com"/></label>
      <label>Password<input autoComplete={signup ? 'new-password' : 'current-password'} type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} maxLength={72} required placeholder="At least 8 characters"/></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary wide" disabled={pending}>{pending ? 'Please wait…' : signup ? 'Create account' : 'Log in'} <ArrowRight size={16}/></button>
    </form>
    <p className="muted auth-switch">{signup ? 'Already a member?' : 'New to Ripple?'} <button className="link-button" onClick={() => { setError(''); setMode(signup ? 'login' : 'signup'); }}>{signup ? 'Log in' : 'Create account'}</button></p>
  </Modal>;
}

function Composer({ user, token, onPost, onAuth, composerRef }) {
  const [text, setText] = useState(''), [image, setImage] = useState(null), [error, setError] = useState('');
  const [pending, setPending] = useState(false), [processing, setProcessing] = useState(false);
  const fileRef = useRef(null);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function chooseFile(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setError(''); setProcessing(true);
    try { const data = await prepareImage(file); if (active.current) setImage(data); }
    catch (err) { if (active.current) setError(err.message); }
    finally { if (active.current) setProcessing(false); }
  }
  async function post(e) {
    e.preventDefault();
    if (!user) return onAuth();
    if ((!text.trim() && !image) || pending || processing) return;
    setPending(true); setError('');
    try {
      const { post } = await api('/posts', { method: 'POST', token, body: { text, image } });
      setText(''); setImage(null); onPost(post);
    } catch (err) { setError(err.message); if (err.status === 401) onAuth(); }
    finally { setPending(false); }
  }
  return <section className="surface composer" ref={composerRef} aria-label="Create a post">
    <div className="section-heading"><h2>Share something</h2><span className="muted small"><Globe2 size={14}/> Public post</span></div>
    <form onSubmit={post}>
      <div className="composer-body"><Avatar name={user?.username || 'Guest'} /><textarea aria-label="Post text" placeholder={user ? 'What’s on your mind, ' + user.username.split(' ')[0] + '?' : 'What’s on your mind?'} rows={3} maxLength={1500} value={text} onChange={e => setText(e.target.value)}/></div>
      {image && <div className="image-preview"><img src={image} alt="Selected post"/><button type="button" className="remove-image" aria-label="Remove image" onClick={() => setImage(null)}><X size={18}/></button></div>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="composer-actions"><div className="composer-tools">
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden ref={fileRef} onChange={chooseFile}/>
        <button type="button" className="soft-button" disabled={processing || pending} onClick={() => user ? fileRef.current.click() : onAuth()}><ImagePlus size={19}/><span>{processing ? 'Preparing…' : 'Add photo'}</span></button>
        <span className="small muted counter">{text.length}/1500</span>
      </div><button className="primary" disabled={!!user && ((!text.trim() && !image) || pending || processing)}>{pending ? 'Posting…' : 'Publish'} <Send size={17}/></button></div>
    </form>
  </section>;
}

function PostCard({ post, user, token, onAuth, onUpdate }) {
  const [expanded, setExpanded] = useState(false), [showLikes, setShowLikes] = useState(false);
  const [comment, setComment] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const commentRef = useRef(null);
  const liked = post.likes.some(like => like.id === user?.id);
  async function reactToPost() {
    if (!user) return onAuth();
    if (busy) return;
    setBusy('like'); setError('');
    try { const result = await api('/posts/' + post.id + '/like', { method: 'POST', token }); onUpdate(result.post); }
    catch (err) { setError(err.message); if (err.status === 401) onAuth(); }
    finally { setBusy(''); }
  }
  async function addComment(e) {
    e.preventDefault();
    if (!user) return onAuth();
    if (!comment.trim() || busy) return;
    setBusy('comment'); setError('');
    try {
      const result = await api('/posts/' + post.id + '/comments', { method: 'POST', token, body: { text: comment } });
      onUpdate(result.post); setComment('');
    } catch (err) { setError(err.message); if (err.status === 401) onAuth(); }
    finally { setBusy(''); }
  }
  return <article className="surface post-card">
    <header className="post-header"><Avatar name={post.author.username}/><div className="byline"><strong>{post.author.username}{post.author.id === user?.id && <span className="self-tag">You</span>}</strong><time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>{timeAgo(post.createdAt)}</time></div><Globe2 className="post-globe" size={17} aria-label="Public post"/></header>
    {post.text && <p className="post-text">{post.text}</p>}
    {post.image && <img className="post-image" src={post.image} alt={'Photo shared by ' + post.author.username} loading="lazy"/>}
    <div className="post-stats">
      <button className="text-button likes-count" onClick={() => setShowLikes(true)} aria-label={'View ' + post.likeCount + ' likes'}><span className="mini-heart"><Heart size={12} fill="currentColor"/></span>{post.likeCount} {post.likeCount === 1 ? 'like' : 'likes'}</button>
      <button className="text-button" onClick={() => setExpanded(!expanded)}>{post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}</button>
    </div>
    <div className="post-actions">
      <button className={liked ? 'action active-like' : 'action'} disabled={!!busy} onClick={reactToPost} aria-pressed={liked}><Heart size={20} fill={liked ? 'currentColor' : 'none'}/>{liked ? 'Liked' : 'Like'}</button>
      <button className={'action ' + (expanded ? 'active-comment' : '')} onClick={() => { setExpanded(!expanded); if (!expanded) setTimeout(() => commentRef.current?.focus(), 100); }} aria-expanded={expanded}><MessageCircle size={20}/> Comment</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {expanded && <section className="comments" aria-label="Comments">
      <h3>Comments <span className="muted">({post.commentCount})</span></h3>
      {post.comments.length === 0 && <p className="muted small">No comments yet. Start the conversation.</p>}
      {post.comments.map(c => <div className="comment" key={c.id}><Avatar name={c.user.username} size="sm"/><div><div className="comment-bubble"><strong>{c.user.username}</strong><p>{c.text}</p></div><time>{timeAgo(c.createdAt)}</time></div></div>)}
      <form className="comment-form" onSubmit={addComment}><Avatar name={user?.username || 'Guest'} size="sm"/><input aria-label="Write a comment" ref={commentRef} placeholder="Write a comment…" value={comment} onChange={e => setComment(e.target.value)} maxLength={500}/><button className="primary send-comment" aria-label="Send comment" disabled={!!busy || (!!user && !comment.trim())}><Send size={17}/></button></form>
    </section>}
    {showLikes && <Modal title={'Likes · ' + post.likeCount} close={() => setShowLikes(false)}>{post.likes.length ? <div className="liked-list">{post.likes.map(l => <div className="liked-user" key={l.id}><Avatar name={l.username} size="sm"/><strong>{l.username}</strong></div>)}</div> : <p className="muted">No likes yet.</p>}</Modal>}
  </article>;
}

const filters = [{ value: 'latest', label: 'Latest' }, { value: 'liked', label: 'Most liked' }, { value: 'discussed', label: 'Most discussed' }];
function App() {
  const [session, setSession] = useState(loadSession), [auth, setAuth] = useState(null);
  const [view, setView] = useState('feed'), [sort, setSort] = useState('latest'), [query, setQuery] = useState(''), [search, setSearch] = useState('');
  const [posts, setPosts] = useState([]), [cursor, setCursor] = useState(null), [loading, setLoading] = useState(true), [loadingMore, setLoadingMore] = useState(false), [error, setError] = useState('');
  const [reload, setReload] = useState(0), [notice, setNotice] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('ripple-theme') || 'light');
  const composerRef = useRef(null), feedVersion = useRef(0);
  const user = session?.user, token = session?.token;
  const author = view === 'mine' ? user?.id : undefined;
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('ripple-theme', theme); }, [theme]);
  useEffect(() => { const id = setTimeout(() => setSearch(query.trim()), 250); return () => clearTimeout(id); }, [query]);
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(''), 3500); return () => clearTimeout(id); }, [notice]);
  useEffect(() => {
    if (!token) return;
    const abort = new AbortController();
    api('/auth/me', { token, signal: abort.signal }).then(result => {
      setSession(previous => previous?.token === token ? { ...previous, user: result.user } : previous);
    }).catch(err => { if (err.status === 401) { setSession(null); localStorage.removeItem(SESSION_KEY); setView('feed'); } });
    return () => abort.abort();
  }, [token]);
  useEffect(() => {
    const version = ++feedVersion.current, abort = new AbortController();
    setLoading(true); setLoadingMore(false); setError(''); setPosts([]); setCursor(null);
    api(feedPath({sort, search, author}), { signal: abort.signal }).then(data => {
      if (feedVersion.current === version) { setPosts(data.posts); setCursor(data.nextCursor); }
    }).catch(err => { if (err.name !== 'AbortError' && feedVersion.current === version) setError(err.message); }).finally(() => {if (feedVersion.current === version) setLoading(false);});
    return () => abort.abort();
  }, [sort, search, author, reload]);
  async function loadMore() {
    if (loadingMore || !cursor) return;
    const version = feedVersion.current;
    setLoadingMore(true); setError('');
    try {
      const data = await api(feedPath({ sort, search, author, cursor }));
      if (version !== feedVersion.current) return;
      setPosts(current => [...current, ...data.posts.filter(p => !current.some(old => old.id === p.id))]);
      setCursor(data.nextCursor);
    } catch (err) { if (version === feedVersion.current) setError(err.message); }
    finally { if (version === feedVersion.current) setLoadingMore(false); }
  }
  function login(value) { setSession(value); localStorage.setItem(SESSION_KEY, JSON.stringify(value)); setAuth(null); setNotice('You’re logged in. Welcome, ' + value.user.username + '!'); }
  function logout() { setSession(null); localStorage.removeItem(SESSION_KEY); setView('feed'); setNotice('You’re logged out.'); }
  function showAuth() { setAuth('login'); }
  function selectView(next) { if (next === 'mine' && !user) return showAuth(); setView(next); setQuery(''); setSort('latest'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function goCompose() { if (!user) return showAuth(); setView('feed'); composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); composerRef.current?.querySelector('textarea')?.focus({ preventScroll: true }); }
  function addPost(post) {
    setNotice('Your post is live!');
    setView('feed'); setSort('latest'); setQuery(''); setSearch('');
    // Reload from the server to ensure the pagination cursor matches the new first page.
    setReload(n => n + 1);
    setPosts(current => [post, ...current.filter(p => p.id !== post.id)]);
  }
  function updatePost(post) { setPosts(current => current.map(p => p.id === post.id ? post : p)); }
  return <div className="app-layout">
    <aside className="sidebar">
      <button className="brand plain" onClick={() => selectView('feed')}><span className="brand-icon"><Waves size={28} strokeWidth={2.5}/></span><span>ripple<span className="brand-dot">.</span><small>Social community</small></span></button>
      <nav className="desktop-nav" aria-label="Main navigation">
        <button className={'nav-item ' + (view === 'feed' ? 'selected' : '')} onClick={() => selectView('feed')}><House size={22}/> Feed</button>
        <button className={'nav-item ' + (view === 'mine' ? 'selected' : '')} onClick={() => selectView('mine')}><UserRound size={22}/> My posts</button>
        <button className="primary create-nav" onClick={goCompose}><Plus size={21}/> New post</button>
      </nav>
      <div className="sidebar-bottom">
        <button className="nav-item" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={20}/> : <Sun size={20}/>} {theme === 'light' ? 'Dark mode' : 'Light mode'}</button>
        <div className="sidebar-account">
          {user ? <><Avatar name={user.username}/><div className="account-copy"><strong>{user.username}</strong><span>{user.email}</span></div><button className="icon-button" title="Log out" aria-label="Log out" onClick={logout}><LogOut size={19}/></button></> : <><Avatar name="Guest"/><div className="account-copy"><strong>Guest</strong><span>Join the community</span></div><button className="icon-button" title="Log in" aria-label="Log in" onClick={showAuth}><LogIn size={20}/></button></>}
        </div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="top-brand"><span className="brand-icon small-brand"><Waves size={23}/></span><strong>ripple<span className="brand-dot">.</span></strong></div>
        <div className="header-title"><span>Community</span><span className="slash">/</span><strong>{view === 'mine' ? 'My posts' : 'Feed'}</strong></div>
        <div className="top-actions">{!user ? <><button className="link-button top-login" onClick={showAuth}>Log in</button><button className="primary small-primary" onClick={() => setAuth('signup')}>Join Ripple <ArrowRight size={16}/></button></> : <><button className="icon-button mobile-theme" aria-label="Toggle theme" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={20}/> : <Sun size={20}/>}</button><button className="account-button" title="Log out" onClick={logout}><Avatar name={user.username} size="sm"/><span>{user.username}</span><LogOut size={16}/></button></>}</div>
      </header>
      <main className="main">
        <div className="page-heading"><div><h1>{view === 'mine' ? 'My posts' : 'Your social feed'}</h1><p className="subtitle">{view === 'mine' ? 'Everything you’ve shared, in one place.' : 'Share moments, connect and keep the conversation going.'}</p></div><button className="icon-button mobile-theme guest-theme" aria-label="Toggle theme" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} style={{display: user ? 'none' : undefined}}>{theme === 'light' ? <Moon size={20}/> : <Sun size={20}/>}</button></div>
        <div className="content-grid">
          <div className="feed">
            <Composer key={user?.id || 'guest'} user={user} token={token} onPost={addPost} onAuth={showAuth} composerRef={composerRef}/>
            <section className="feed-controls" aria-label="Filter posts">
              <div className="feed-title"><h2>{view === 'mine' ? 'Your posts' : 'Explore posts'}</h2><button className="icon-button refresh" title="Refresh feed" aria-label="Refresh feed" onClick={() => setReload(n => n + 1)}><RefreshCw size={18}/></button></div>
              <label className="search-field"><Search size={19}/><input aria-label="Search posts" placeholder="Search posts or people…" value={query} maxLength={100} onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-button" aria-label="Clear search" onClick={() => setQuery('')}><X size={16}/></button>}</label>
              <div className="filter-row" role="group" aria-label="Sort posts">{filters.map(f => <button key={f.value} className={'filter ' + (sort === f.value ? 'chosen' : '')} aria-pressed={sort === f.value} onClick={() => setSort(f.value)}>{f.label}</button>)}</div>
            </section>
            {loading && <div className="surface skeleton" aria-label="Loading posts"><div className="skeleton-row"><span/><i/></div><div className="skeleton-line"/><div className="skeleton-line short"/></div>}
            {error && <div className="surface empty" role="alert"><CircleHelp size={28}/><h3>Couldn't load posts</h3><p>{error}</p><button className="secondary" onClick={() => setReload(n => n + 1)}>Try again</button></div>}
            {!loading && !error && !posts.length && <div className="surface empty"><div className="empty-icon"><MessageCircle size={31}/></div><h3>{search ? 'No matching posts' : view === 'mine' ? 'Your story starts here' : 'The feed is quiet for now'}</h3><p>{search ? 'Try a different name or keyword.' : 'Be the first to share a thought or photo.'}</p><button className="secondary" onClick={search ? () => setQuery('') : goCompose}>{search ? 'Clear search' : 'Create a post'}</button></div>}
            {posts.map(post => <PostCard key={post.id} post={post} user={user} token={token} onAuth={showAuth} onUpdate={updatePost}/>)}
            {cursor && !loading && <button className="secondary load-more" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more posts'} <ArrowDown size={17}/></button>}
            {!loading && !cursor && posts.length > 0 && <p className="end-feed">You're all caught up.</p>}
          </div>
          <aside className="right-panel">
            <section className="surface profile-panel"><div className="profile-cover"/><div className="profile-content"><Avatar name={user?.username || 'Guest'} size="lg"/><h3>{user?.username || 'Make an account'}</h3><p>{user ? user.email : 'Join Ripple to publish posts, leave a like and reply to people.'}</p>{user ? <button className="secondary wide" onClick={() => selectView('mine')}><UserRound size={17}/> View my posts</button> : <button className="primary wide" onClick={() => setAuth('signup')}>Create account <ArrowRight size={17}/></button>}</div></section>
            
          </aside>
        </div>
      </main>
    </div>
    <nav className="mobile-nav" aria-label="Mobile navigation">
      <button className={view === 'feed' ? 'selected' : ''} onClick={() => selectView('feed')}><House size={22}/><span>Feed</span></button>
      <button onClick={goCompose}><span className="mobile-create"><Plus size={25}/></span><span>Post</span></button>
      <button className={view === 'mine' ? 'selected' : ''} onClick={() => selectView('mine')}><UserRound size={22}/><span>My posts</span></button>
    </nav>
    {notice && <div className="toast" role="status"><CheckCircle2 size={19}/>{notice}<button className="icon-button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={17}/></button></div>}
    {auth && <AuthModal mode={auth} setMode={setAuth} close={() => setAuth(null)} onSession={login}/>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
