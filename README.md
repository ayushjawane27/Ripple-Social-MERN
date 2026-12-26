# Ripple — Mini Social Post Application

Ripple is an original, responsive social posting web app inspired by the features requested in the 3W Full Stack internship assignment. The interface is intentionally distinct from the reference app. It uses React, Node.js, Express, MongoDB and plain CSS (no Tailwind).

## Features

- Email/password account signup and login, with hashed passwords and seven-day JWT sessions.
- Create a text post, an image-only post, or a combined text and image post.
- Public feed with author, time, content, total likes and comments.
- Toggle likes and view the usernames of people who liked each post.
- Add and immediately display comments with usernames and timestamps.
- Search posts or authors, sort by recency/likes/comments, and view your own posts.
- Cursor pagination (eight posts per page in the frontend), mobile-friendly navigation, and light/dark themes.
- Exactly two application collections: `users` and `posts`.

## Project structure

```text
ripple-social/
  frontend/
    src/
      main.jsx          # React components and application state
      api.js            # API request helper
      image.js          # Browser image compression
      styles.css        # Responsive styling
    package.json
    package-lock.json
    .env.example
  backend/
    src/
      server.js         # Starts Express and connects to MongoDB
      app.js            # Routes, authentication, middleware and validation
      store.js          # MongoDB collections, indexes, and data operations
    test/
      flow.test.js      # HTTP integration test; real MongoDB optional
      memory-store.js   # Test double (never used by the running application)
    package.json
    package-lock.json
    .env.example
```

## Local setup

Requirements: Node.js 22 or later, npm, VS Code, and either MongoDB running locally or a MongoDB Atlas account. An Atlas connection string lets you run the project without installing MongoDB on your laptop.

1. Open the extracted `ripple-social` folder in VS Code.
2. Open the first terminal, install backend dependencies and copy the configuration file.

   ```powershell
   cd backend
   npm ci
   Copy-Item .env.example .env
   ```

   On Linux/macOS, use `cp .env.example .env` instead.

3. Open `backend/.env` and configure:
   - `MONGODB_URI`: your Atlas connection URI, or `mongodb://127.0.0.1:27017` if you installed MongoDB locally.
   - `MONGODB_DB=ripple_social`
   - `JWT_SECRET`: generate a random secret using this command and paste the output into **your local .env only**:

     ```sh
     node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
     ```

   - `CLIENT_ORIGIN=http://localhost:5173`

   Start the backend:

   ```sh
   npm run dev
   ```

   Check `http://localhost:5000/api/health` in your browser. It should return `{"status":"ok"}`.

4. Open a separate VS Code terminal at the project root:

   ```powershell
   cd frontend
   npm ci
   Copy-Item .env.example .env
   npm run dev
   ```

   Linux/macOS: use `cp .env.example .env` before the last command. The frontend uses `http://localhost:5000/api` by default. Open `http://localhost:5173`. If Vite chooses another port, update `CLIENT_ORIGIN` and restart the backend.

5. Click Join Ripple and create your first user. Publish a post. Log out, create another user and try liking/commenting. Refresh the browser to verify MongoDB persistence. The feed is intentionally empty until users create posts.

Do **not** commit any real `.env` files, tokens, passwords or MongoDB credentials to GitHub.

## Deployment and submission

Use your own service accounts. Deployment and form submission must be performed separately; the project archive does not include live URLs.

### 1. MongoDB Atlas

Create a cluster and a database user with a strong password and read/write access. Use the database connection settings to get a Node.js connection URI. Set the password securely (URL-encode special characters if needed). Configure network access for your local IP and the backend host's outbound networking. Avoid unrestricted access unless necessary for the required host; if testing requires a broad allowlist, use least-privilege credentials and narrow it afterward. The two collections and indexes are created automatically when the backend starts.

### 2. Public GitHub repository

Create an empty public repository named `ripple-social`. From the extracted project root:

```sh
git init
git add .
git commit -m "Build mini social posting application"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/ripple-social.git
git push -u origin main
```

Replace YOUR_USERNAME. Ensure `frontend/` and `backend/` are separate directories and that no secret files or node_modules are included.

### 3. Backend on Render

Create a Node Web Service connected to your GitHub repository.

| Setting | Value |
|---|---|
| Root directory | backend |
| Build command | npm ci |
| Start command | npm start |
| Health check path | /api/health |
| MONGODB_URI | Your Atlas URI (secret) |
| MONGODB_DB | ripple_social |
| JWT_SECRET | Your generated random secret |
| CLIENT_ORIGIN | http://localhost:5173 initially; replace or extend with the deployed frontend origin |
| TRUST_PROXY | true |

Use Render's assigned port rather than setting PORT manually. Once deployed, copy the HTTPS service URL. Check its `/api/health` endpoint.

### 4. Frontend on Vercel

Import the same repository as a Vite project. Set root directory to `frontend`. Build command: `npm run build`; output directory: `dist`. Set environment variable `VITE_API_URL` to your Render HTTPS service URL **including /api**, e.g. `https://YOUR-SERVICE.onrender.com/api`. Deploy.

Once you know your public frontend URL, change Render's `CLIENT_ORIGIN` to the exact origin (no trailing slash), or a comma-separated list of exact origins. Redeploy/restart backend. Rebuild the frontend if you change VITE_API_URL.

### 5. Confirm and submit

- Open the deployed frontend in a private/incognito browser.
- Signup, publish, like and comment using two test accounts.
- Check that data persists after refreshing.
- Confirm the site works on mobile.
- Paste the public GitHub repository URL and deployed frontend URL into your internship task form (include the backend URL if asked). The original PDF's deadline is 27 December 2026.

## API endpoints

| Method | Endpoint | Auth required |
|---|---|---|
| GET | /api/health | No |
| POST | /api/auth/signup | No |
| POST | /api/auth/login | No |
| GET | /api/auth/me | Yes |
| GET | /api/posts?sort=latest&limit=8&search=...&cursor=...&author=... | No |
| POST | /api/posts | Yes |
| POST | /api/posts/:id/like | Yes |
| POST | /api/posts/:id/comments | Yes |

Signup accepts `{username,email,password}`. The post endpoint accepts `{text,image}` (at least one). Comment accepts `{text}`. Private routes use `Authorization: Bearer TOKEN`. Password hashes are never returned to the client.

## Tests

```sh
cd backend
npm test
```

This runs API integration tests using an in-memory test store. To run the same test against a real MongoDB instance, set TEST_MONGODB_URI first (it creates and drops its own uniquely named database):

```powershell
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017"
npm test
```

For production compilation:

```sh
cd frontend
npm ci
npm run build
```

During development, the API test was also run successfully against MongoDB 7.0.14. A Chromium browser smoke test also passed against the actual local React frontend, Express API and MongoDB: signup, two users, public posts, likes and liker names, comments, search, sort, persistence, mobile width and image upload.

## Interview explanation (simple)

- **React** handles the user interface, component state and API requests.
- **Express** exposes REST API routes, checks input and validates logged-in requests.
- **MongoDB** stores data permanently. The users collection has usernames, normalized emails and password hashes; each post contains author details, content, an image if present, embedded likes/comments, and counts.
- **Authentication:** Signup hashes the password using bcrypt. Login checks the hash and returns a signed JWT. Protected API routes verify the token and load the user.
- **Posting:** The frontend sends text and/or a compressed image to the API. The server validates it and inserts the post into MongoDB. The public feed refreshes.
- **Likes/comments:** The API stores each user's ID and username in embedded arrays. MongoDB atomic updates keep the likes/comments counters consistent. React updates the affected post immediately after a successful response.
- **Pagination:** An indexed sort and a cursor consisting of the last field value and MongoDB ID fetch only the next page without skipping through all previous documents.
- **Security:** bcrypt hashing, server validation, rate-limited authentication, CORS allowlist, JWT expiration, and no secrets in committed files.

## Design decisions and limitations

- The reference app's rewards, promotions and leaderboard are not part of the assignment's required features and are omitted.
- Image data is resized and stored in the posts collection instead of using separate storage, keeping exactly two collections. The app limits image uploads and comments. For a large public product, object storage, separate interaction collections, and pagination of comments would scale better.
- This is a small internship project, not a production-hardened social network. It has no moderation, password reset, email verification or real-time WebSocket updates. Other users' changes appear on refresh; your own changes appear immediately.
- JWTs are stored in browser localStorage for simplicity. For a production app, consider secure HttpOnly cookies with appropriate CSRF protections.
- You should understand and be able to explain the code before submitting it. Follow the company's rules about AI-assisted work.
