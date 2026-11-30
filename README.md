# TruthLens — Google AI-Powered Fact-Checking & Misinformation Detection

TruthLens is a production-grade full-stack platform that analyzes news headlines and articles to detect misinformation, misleading rhetoric, and fabricated claims.

Instead of relying on brittle offline ML models that require constant retraining on static datasets, TruthLens integrates **directly with Google**:
- **Google Gemini Generative AI (`gemini-2.5-flash`)** for deep semantic comprehension, claim extraction, manipulation tactic detection, and logical fallacy analysis.
- **Google Fact Check Tools API** to query accredited international fact-checkers (Reuters, Snopes, PolitiFact, AP, AFP, Boom, etc.).
- **Live Google News Grounding** for real-time corroboration and live news citations.
- **Zero-Downtime Fallback**: Built-in heuristic and stylistic engine that functions seamlessly even offline or without an API key.

---

## Architecture Overview

```mermaid
flowchart TD
    User([User Ingests Headline or Article]) --> Frontend[React 19 + Vite + Tailwind CSS]
    Frontend --> |REST API / JWT| Backend[FastAPI Production Service]
    
    Backend --> Router{Verification Router}
    
    Router -->|1. IFCN Fact Check Query| GFC[Google Fact Check Tools API]
    Router -->|2. Semantic & Logic Analysis| Gemini[Google Gemini AI 2.5 Flash]
    Router -->|3. Live Grounding & Citations| GNews[Google News RSS / Search]
    Router -->|4. Offline Stylistic Baseline| TFIDF[TF-IDF Logistic Classifier & Heuristics]
    
    GFC --> Synthesizer[Evidence & Verdict Synthesis]
    Gemini --> Synthesizer
    GNews --> Synthesizer
    TFIDF --> Synthesizer
    
    Synthesizer --> DB[(SQLite / PostgreSQL)]
    Synthesizer --> FrontendResult[Interactive Verdict & Evidence Report]
```

---

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, Lucide Icons, Recharts, Axios.
- **Backend**: FastAPI, Pydantic v2, SQLAlchemy, Uvicorn / Gunicorn.
- **Google AI & Intelligence**: Google Gemini Generative Language API, Google Fact Check Tools API, Google News Engine.
- **Database**: SQLite with persistent volume (default) or PostgreSQL for cloud scaling.
- **Saved checks**: Analysis reports are stored per account; repeat submissions reuse the saved report instead of searching again.
- **Security**: JWT authentication, bcrypt password hashing, CORS protection, non-root Docker execution.
- **Deployment**: Render, Railway, Vercel, and Docker Compose with Nginx reverse proxy.

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 18+ and npm
- Python 3.11+
- (Optional) Free Google Gemini API Key from [Google AI Studio](https://aistudio.google.com/app/apikey)

### 1. Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv .venv

# On Windows:
.venv\Scripts\activate
# On macOS / Linux:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env and set GEMINI_API_KEY (optional but recommended)

# Start API server
uvicorn app.main:app --reload --port 8000
```

- API Base: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`
- Healthcheck: `http://127.0.0.1:8000/health`

### 2. Frontend Setup

Open a new terminal:

```bash
cd frontend

# Install packages
npm install

# Start development server
npm run dev
```

- Frontend App: `http://localhost:5173`
- The development server automatically proxies `/api` calls to `http://127.0.0.1:8000`.

---

## Google API Configuration

TruthLens searches Google News RSS by default, so headline and article checks work without a Google API key. The search compares the headline and the article's opening claim against matching coverage. A matching result means the story was reported, not that every detail is proven true; no result is not proof that a claim is false. To unlock Google Gemini AI and accredited fact checking:

1. Obtain a free API key at **[Google AI Studio](https://aistudio.google.com/app/apikey)**.
2. In `backend/.env` (or cloud environment settings), set:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
   *(Or set `GOOGLE_API_KEY` to share across Gemini and Google Fact Check Tools).*

### Verification Verdicts Explained

| Verdict | Meaning |
|---|---|
| **Likely Genuine** | Corroborated by accredited fact-checkers, reputable news coverage, and factual plausibility. |
| **Likely Fake** | Debunked by accredited fact-checkers or no sufficiently similar Google News coverage was found. A missing search result is not proof that a claim is false. |
| **Misleading** | Contains a kernel of truth but distorts facts, exaggerates statistics, or uses clickbait framing. |
| **Unverified** | Insufficient reporting or ambiguous claims requiring manual primary source inspection. |

---

## Production Deployment

### Option A: 1-Click Deploy on Render

This repository includes a native [`render.yaml`](file:///E:/project/truthlens/render.yaml) Blueprint:

1. Push this repository to GitHub.
2. Log in to [Render](https://render.com) and click **New > Blueprint**.
3. Select your repository. Render will automatically detect and configure:
   - **`truthlens-api`**: FastAPI Python Web Service with health check.
   - **`truthlens-frontend`**: React static site configured with rewrite rules and API proxying.
4. Add your `GEMINI_API_KEY` under the Environment Variables section in Render.

### Option B: Railway Deploy

This repository includes [`railway.json`](file:///E:/project/truthlens/railway.json) and [`Procfile`](file:///E:/project/truthlens/backend/Procfile):

1. Link your GitHub repository in [Railway](https://railway.app).
2. Set `GEMINI_API_KEY` and a random 32+ character `SECRET_KEY`.
3. Railway builds using `backend/Dockerfile` and provisions the backend automatically.

### Option C: Vercel (Frontend) + Render / Railway (Backend)

1. Deploy the backend to Render or Railway.
2. Import the `frontend` folder into [Vercel](https://vercel.com).
3. Set the environment variable in Vercel:
   ```env
   VITE_API_URL=https://your-backend-api.onrender.com
   ```
4. Deploy! [`frontend/vercel.json`](file:///E:/project/truthlens/frontend/vercel.json) handles SPA routing rewrites automatically.

### Option D: Production Docker Compose (VPS / Self-Hosted)

For running on any Linux server, AWS EC2, or DigitalOcean droplet:

```bash
# 1. Copy environment template
cp production.env.example .env

# 2. Generate a secure secret key and paste it into .env
python -c "import secrets; print(secrets.token_urlsafe(48))"

# 3. Add your GEMINI_API_KEY into .env
# 4. Build and run in detached mode
docker compose -f docker-compose.prod.yml up --build -d
```

- Open `http://localhost:8080` (or your server's public IP / domain).
- Nginx automatically serves the production React build and routes `/api/` requests securely to FastAPI on a private Docker network.

---

## Project Structure

```
truthlens/
├── backend/
│   ├── app/
│   │   ├── ml/
│   │   │   ├── predictor.py         # Offline heuristic & ML fallback
│   │   │   └── train.py             # Optional scikit-learn trainer
│   │   ├── routes/
│   │   │   ├── analysis.py          # Unified fact-checking endpoint
│   │   │   └── auth.py              # JWT authentication endpoints
│   │   ├── services/
│   │   │   ├── google_service.py    # Gemini AI & Fact Check Tools API
│   │   │   └── verifier.py          # Live Google News search scraper
│   │   ├── config.py                # Pydantic environment configuration
│   │   ├── database.py              # Database connection & session setup
│   │   ├── models.py                # SQLAlchemy database models
│   │   ├── schemas.py               # Pydantic request/response schemas
│   │   └── main.py                  # FastAPI application entrypoint
│   ├── data/                        # Sample data
│   ├── Dockerfile                   # Lean production Python container
│   ├── Procfile                     # Railway / Heroku process definition
│   └── requirements.txt             # Backend dependencies
├── frontend/
│   ├── src/
│   │   ├── App.jsx                  # Main application with Google AI UI
│   │   ├── api.js                   # Axios HTTP client with auth interceptors
│   │   ├── index.css                # Tailwind styling & dark theme
│   │   └── main.jsx                 # React root mount
│   ├── Dockerfile                   # Multi-stage build (Node -> Nginx)
│   ├── nginx.conf                   # Production Nginx reverse proxy
│   ├── vercel.json                  # Vercel SPA deployment configuration
│   └── package.json                 # Frontend dependencies
├── docker-compose.yml               # Local development Docker setup
├── docker-compose.prod.yml          # Production Docker setup with Nginx
├── render.yaml                      # Render 1-click Blueprint deployment
├── railway.json                     # Railway deployment configuration
├── production.env.example           # Production environment template
└── README.md                        # Project documentation
```

---

## License

This project is licensed under the MIT License.
