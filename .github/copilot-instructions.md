# Copilot Instructions for Webboard Gemini

## Project Overview
- **Architecture:**
  - **Backend:** Node.js (Express), SQLite, JWT authentication, REST API in `backend/server.js`.
  - **Frontend:** Vanilla JS SPA, main logic in `frontend/app.js`, HTML files for each page.
  - **Data Flow:**
    - Frontend calls backend REST endpoints (e.g., `/api/posts`, `/api/login`).
    - JWT tokens stored in `localStorage` for auth; sent as `Authorization: Bearer ...`.
    - SQLite DB (`backend/database.db`) stores users, posts, comments.

## Key Patterns & Conventions
- **User Roles:** `admin` and `user`. Admins can manage users and all content.
- **Auth:**
  - Register/login via `/api/register` and `/api/login`.
  - JWT payload includes `id`, `username`, `role`.
  - Use `authenticateToken` and `authenticateAdmin` middleware for protected/admin routes.
- **Frontend Routing:**
  - Page logic is selected by inspecting `window.location.pathname`.
  - Each HTML page (`index.html`, `login.html`, `post.html`, `profile.html`) is paired with logic in `frontend/app.js`.
- **API Endpoints:**
  - Posts: CRUD at `/api/posts`, `/api/posts/:id`
  - Comments: CRUD at `/api/posts/:id/comments`, `/api/comments/:id`
  - Profiles: `/api/profile/:username`, update bio at `/api/profile/me`
  - Admin: `/api/admin/users`, `/api/admin/users/:id`
  - Search: `/api/search?q=...`
- **Frontend Auth:**
  - JWT is parsed client-side to determine user role and id.
  - Role-based UI (admin panel, edit/delete buttons) is shown/hidden based on token.

## Developer Workflows
- **Start Backend:**
  - `node backend/server.js` (runs on port 3000)
- **Frontend:**
  - Open HTML files directly in browser (no build step).
- **Database:**
  - SQLite DB auto-initialized on server start; schema in `server.js`.
- **Testing:**
  - No automated tests; manual testing via browser and API calls.

## Project-Specific Notes
- **No build tools or frameworks** (no React, no Webpack, etc.).
- **CORS enabled** for local frontend-backend communication.
- **Sensitive values** (JWT secret) are hardcoded for local/dev use.
- **Admin user** is created by registering with username `admin`.

## Examples
- To add a new API route, follow the pattern in `backend/server.js` (middleware, SQL, response).
- To add a new page, create an HTML file and add logic in `frontend/app.js` using the `window.location.pathname` check.

---

If you update backend routes or DB schema, update both backend and frontend logic accordingly.
