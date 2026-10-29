# TruthLens — Full-Stack Fake News Detection System

A 5th-semester B.Tech CSE project for detecting whether a news article is likely fake or genuine using NLP and machine learning.

## Tech stack

- Frontend: React + Vite + Tailwind CSS
- Backend: FastAPI
- ML: scikit-learn, TF-IDF, Logistic Regression
- Database: SQLite by default (PostgreSQL-ready)
- Authentication: JWT
- Charts: Recharts
- Deployment: Vercel + Render/any Docker host

## Quick start

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
python -m app.ml.train
uvicorn app.main:app --reload
```

Backend: http://127.0.0.1:8000  
Swagger API: http://127.0.0.1:8000/docs

### 2. Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend: http://localhost:5173

The Vite development server listens on all network interfaces and proxies
`/api` requests to the local backend at `http://127.0.0.1:8000`. To share the
app using VS Code port forwarding, start both services as above and forward
port `5173`; only the frontend port needs to be shared. Leave
`VITE_API_URL` unset (or empty) so browser requests use the same forwarded
origin and Vite sends them to the backend. Do not set it to `127.0.0.1` for a
forwarded browser: that address refers to the visitor's own device.

## Accounts

There is no shared demo account. Choose **Need an account? Register** on the
login screen to create an account with your email and a password of at least
six characters. Registration signs you in automatically. Your analyses and
history are associated with your account; sign in with the same email and
password to access them later.

## Google verification (new)

When you analyze a headline/article, the backend also searches Google and compares what it finds with your text:

| Result | Meaning |
|---|---|
| REPORTED ON GOOGLE | Matching articles were found on Google. This confirms the story is being reported, not that its claims are true. Links to read the articles are shown. |
| PARTLY CONFIRMED | Only loosely matching articles. Closest links are shown. |
| LIKELY FALSE | No sufficiently similar article was found. This strongly suggests the claim may be false or unverified, but search results are not exhaustive and this is not proof. Closest results are listed when available. |
| COULD NOT CHECK | The search failed (network/API); nothing is claimed. |

By default it uses **Google News search with no API key**. For real Google web results, set in `backend/.env`:

```
SEARCH_PROVIDER=serper
SERPER_API_KEY=your-key      # free tier at serper.dev
```

or `SEARCH_PROVIDER=google_cse` with `GOOGLE_CSE_KEY` and `GOOGLE_CSE_CX`. Copy `backend/.env.example` to `backend/.env` first. Match thresholds are `MATCH_STRONG` / `MATCH_PARTIAL`.

Endpoint: `POST /api/analyze` with `{"title": "...", "article_text": "...", "verify_online": true}`; the response has a `verification` object.

The overall result follows Google's verification: a strong match is **Likely Genuine**, a partial match or no similar results is **Likely Fake**, and a failed search is **Unverified**. The separate writing-style model prediction is shown for context; it is trained on a small demo dataset and is not a fact-check.

## ML dataset

Put a CSV at:

`backend/data/news.csv`

The trainer accepts common formats containing:

- `title`
- `text`
- `label`

Labels can be `fake/genuine`, `FAKE/REAL`, `0/1`, etc.

A small built-in training dataset is included so the project works immediately. For the college submission, replace it with a larger properly licensed dataset and retrain.

## Important project limitation

The prediction is a machine-learning classification result, not a guarantee that a claim is factually true. The UI intentionally says "Likely Fake" or "Likely Genuine".

## Production deployment overview

### Production Docker Compose

This runs a production-built React app behind Nginx, which forwards API requests
to FastAPI on the private Compose network. Only the frontend port is exposed.
SQLite data is stored in a named volume and survives container restarts.

1. Copy `production.env.example` to `.env`.
2. Replace `SECRET_KEY` with a unique random secret of at least 32 characters.
   Generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`.
   The backend refuses to start in production if the secret is too short.
3. Build and start the services:

   ```bash
   docker compose -f docker-compose.prod.yml up --build -d
   ```

4. Open `http://localhost:8080` (or the `FRONTEND_PORT` configured in `.env`).
   The frontend, login, signup, and API all use the same origin; the browser
   does not need direct access to the backend port.
5. Check service health with
   `docker compose -f docker-compose.prod.yml ps`.

The included SQLite volume is intended for a single backend instance. Back up
the volume and use a managed database before scaling to multiple instances.
For public internet access, put the site behind HTTPS and keep `.env` private.

### Backend
Build using the included Dockerfile. Set:

`SECRET_KEY=your-long-random-secret`

and optionally:

`DATABASE_URL=postgresql+psycopg://user:password@host/dbname`

### Frontend
Set:

`VITE_API_URL=https://YOUR-BACKEND-DOMAIN`

Then:

```bash
npm run build
```

Deploy the `frontend/dist` output to Vercel or another static host.

### Recommended Render + Vercel deployment

The root `docker-compose.yml` is for local development; the separate
`docker-compose.prod.yml` is the production Docker setup. For managed hosting,
deploy the API and frontend as separate services.

#### Backend on Render

1. Push the project to GitHub and create a Render **Web Service** from the repo.
2. Set **Root Directory** to `backend` and **Runtime** to **Docker**.
3. If using SQLite, attach a persistent disk mounted at `/var/data`, then set:

   | Environment variable | Value |
   |---|---|
   | `SECRET_KEY` | A unique, long random secret |
   | `DATABASE_URL` | `sqlite:////var/data/truthlens.db` |
   | `CORS_ORIGINS` | `https://YOUR-FRONTEND-DOMAIN.vercel.app` |
   | `SEARCH_PROVIDER` | `google_news` |

   Set the health check path to `/health`. Without a persistent disk, SQLite
   data such as accounts and analysis history can be lost when the container is
   replaced.
4. Verify `https://YOUR-BACKEND-DOMAIN/health` and
   `https://YOUR-BACKEND-DOMAIN/docs`.

Account registration is enabled through the app's sign-up screen. For a public
deployment, set a unique `SECRET_KEY`, configure `CORS_ORIGINS` for your
frontend's exact origin, and use persistent storage for the database so account
credentials and analysis history survive restarts.

#### Frontend on Vercel

1. Import the same GitHub repository and set **Root Directory** to `frontend`.
2. Set the build command to `npm run build` and output directory to `dist`.
3. Set `VITE_API_URL` to the deployed backend URL, such as
   `https://YOUR-BACKEND-DOMAIN`. This variable is embedded at build time, so
   redeploy the frontend if it changes.
4. Set the backend's `CORS_ORIGINS` to the exact Vercel site origin and redeploy
   the backend if you changed its environment variables.

For a persistent production database with multiple backend instances, use a
managed PostgreSQL database and add a compatible PostgreSQL driver to
`backend/requirements.txt` before setting `DATABASE_URL`. The current
requirements install SQLite support only.

## Suggested viva topics

1. NLP and text preprocessing
2. TF-IDF
3. Logistic Regression
4. Train/test split
5. Precision, recall and F1-score
6. REST API
7. JWT authentication
8. SQLAlchemy ORM
9. React component architecture
10. Client/server deployment
