import React, { useEffect, useState } from "react";
import {
  ShieldCheck, Search, History, LayoutDashboard, LogOut, Newspaper,
  Sparkles, AlertTriangle, CheckCircle2, Loader2, BarChart3,
  HelpCircle, XCircle
} from "lucide-react";
import api from "./api";

function Auth({ onAuth }) {
  const [login, setLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const { data } = await api.post(login ? "/api/auth/login" : "/api/auth/register", {
        email: email.trim(),
        password,
      });
      localStorage.setItem("truthlens_token", data.access_token);
      onAuth();
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        setError(detail.map(item => item.msg).join(", "));
      } else if (typeof detail === "object" && detail !== null) {
        setError(detail.msg || "Invalid request");
      } else if (detail) {
        setError(detail);
      } else {
        setError("Cannot reach the server. Please check your connection.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid-bg flex items-center justify-center p-6">
      <div className="w-full max-w-md glass rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-8">
          <div className="p-3 rounded-2xl bg-indigo-500/15">
            <ShieldCheck className="text-indigo-300" size={28} />
          </div>
          <div>
            <h1 className="text-2xl font-bold">TruthLens</h1>
            <p className="text-slate-400 text-sm">Google AI-Powered News Verification</p>
          </div>
        </div>
        <h2 className="text-xl font-semibold mb-2">{login ? "Welcome back" : "Create account"}</h2>
        <p className="text-slate-400 text-sm mb-6">
          {login ? "Sign in to continue analyzing and verifying claims." : "Create your account to start analyzing news."}
        </p>
        <form onSubmit={submit} className="space-y-4">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            autoComplete="email"
            maxLength={255}
            required
            placeholder="Email address"
            className="w-full rounded-xl bg-slate-950/70 border border-slate-700 p-3 outline-none focus:border-indigo-400"
          />
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete={login ? "current-password" : "new-password"}
            minLength={login ? undefined : 6}
            maxLength={128}
            required
            placeholder={login ? "Password" : "Password (at least 6 characters)"}
            className="w-full rounded-xl bg-slate-950/70 border border-slate-700 p-3 outline-none focus:border-indigo-400"
          />
          {error && <p className="text-red-300 text-sm">{error}</p>}
          <button
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 py-3 font-semibold transition"
          >
            {submitting ? "Please wait..." : login ? "Sign in" : "Create account"}
          </button>
        </form>
        <button
          type="button"
          onClick={() => { setLogin(!login); setError(""); }}
          className="w-full mt-4 text-sm text-indigo-300 hover:text-indigo-200"
        >
          {login ? "Need an account? Register" : "Already have an account? Sign in"}
        </button>

        <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
          <span className="text-slate-500">Quick Demo:</span>
          <button
            type="button"
            onClick={() => {
              setLogin(true);
              setEmail("demo@truthlens.com");
              setPassword("Demo@123");
              setError("");
            }}
            className="text-indigo-400 hover:text-indigo-300 font-medium underline"
          >
            Use Demo Login (demo@truthlens.com)
          </button>
        </div>

        <p className="mt-4 text-xs text-slate-500 text-center">
          Analysis history and saved reports are private to your account.
        </p>
      </div>
    </div>
  );
}

function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem("truthlens_token"));
  const [page, setPage] = useState("analyze");

  if (!authed) return <Auth onAuth={() => setAuthed(true)} />;
  return (
    <Shell
      page={page}
      setPage={setPage}
      logout={() => {
        localStorage.removeItem("truthlens_token");
        setAuthed(false);
      }}
    />
  );
}

function Shell({ page, setPage, logout }) {
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState(false);
  const nav = [
    ["analyze", "Analyze", Search],
    ["dashboard", "Dashboard", LayoutDashboard],
    ["history", "History", History],
  ];

  useEffect(() => {
    let active = true;
    api.get("/api/auth/me")
      .then(({ data }) => {
        if (active) setAccount(data);
      })
      .catch(() => {
        if (active) setAccountError(true);
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="min-h-screen bg-[#070b16] grid-bg text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/70 bg-[#070b16]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 py-4 flex items-center justify-between">
          <button onClick={() => setPage("analyze")} className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/15">
              <ShieldCheck className="text-indigo-300" size={21} />
            </div>
            <span className="font-bold text-lg">
              Truth<span className="text-indigo-300">Lens</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-400/20 text-indigo-300 text-xs">
              <Sparkles size={11} /> Google Gemini AI
            </span>
          </button>
          <div className="flex items-center gap-2">
            {nav.map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setPage(id)}
                className={`hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl text-sm ${
                  page === id ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
            <span title={account?.email} className="hidden max-w-48 truncate text-sm text-slate-400 md:block">
              {account?.email || (accountError ? "Account unavailable" : "Loading account…")}
            </span>
            <button
              onClick={logout}
              title="Sign out"
              className="p-2 text-slate-400 hover:text-red-300 transition"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-5 py-8">
        {page === "analyze" && <Analyzer />}
        {page === "dashboard" && <Dashboard />}
        {page === "history" && <HistoryPage />}
      </main>
    </div>
  );
}

const SAMPLE_CLAIMS = [
  {
    title: "NASA's James Webb Space Telescope discovers oldest known galaxy in universe",
    text: "Astronomers using NASA's James Webb Space Telescope have identified the earliest galaxy ever observed, dating back to just 290 million years after the Big Bang with confirmed spectroscopic data.",
  },
  {
    title: "Miracle lemon and baking soda mixture cures all cancers 10,000 times better than chemotherapy",
    text: "A viral blog post claims that drinking warm water with lemon juice and baking soda destroys cancer cells without any side effects and doctors are hiding it from the public.",
  },
  {
    title: "Scientists confirm massive underground freshwater ocean inside the Earth's mantle",
    text: "Geologists analyzing seismic waves published a study showing vast amounts of water trapped in the crystalline structure of the mineral ringwoodite hundreds of miles beneath the surface.",
  },
];

function Analyzer() {
  const [title, setTitle] = useState("");
  const [article, setArticle] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const canAnalyze = title.trim().length >= 10 || article.trim().length >= 20;

  const analyze = async () => {
    if (!canAnalyze) return;
    setLoading(true);
    setResult(null);
    try {
      const { data } = await api.post("/api/analyze", {
        title,
        article_text: article,
        verify_online: true,
      });
      setResult(data);
    } catch (e) {
      const d = e.response?.data?.detail;
      setResult({
        error: Array.isArray(d)
          ? d.map((x) => x.msg).join(", ")
          : d || (e.code === "ERR_NETWORK" ? "Cannot reach the backend. Please ensure the server is running." : "Analysis failed"),
      });
    } finally {
      setLoading(false);
    }
  };

  const applySample = (s) => {
    setTitle(s.title);
    setArticle(s.text);
    setResult(null);
  };

  return (
    <div>
      <section className="max-w-4xl mx-auto text-center pt-4 pb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/20 text-indigo-200 text-xs mb-4">
          <Sparkles size={14} /> Google Gemini AI + Fact Check Grounding
        </div>
        <h1 className="text-4xl md:text-5xl font-black tracking-tight leading-tight">
          Verify Truth with <span className="text-indigo-400">Google AI.</span>
        </h1>
        <p className="mt-4 text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
          Analyze news articles and viral headlines using Google Gemini LLM reasoning, accredited IFCN fact-check
          databases, and live Google News cross-verification.
        </p>

        {/* Quick sample pills */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="text-slate-500 font-medium mr-1">Try a sample:</span>
          {SAMPLE_CLAIMS.map((s, idx) => (
            <button
              key={idx}
              onClick={() => applySample(s)}
              className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700/60 text-slate-300 hover:text-white hover:border-indigo-400/50 transition"
            >
              Sample {idx + 1}: {s.title.slice(0, 32)}…
            </button>
          ))}
        </div>
      </section>

      <div className="max-w-4xl mx-auto glass rounded-3xl p-5 md:p-7 shadow-xl">
        <label className="text-sm font-semibold text-slate-300">News Headline / Claim</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter the news headline or claim you want to verify..."
          className="w-full mt-2 mb-4 rounded-2xl bg-slate-950/70 border border-slate-700 p-4 outline-none focus:border-indigo-400 transition"
        />

        <label className="text-sm font-semibold text-slate-300">
          Article / Post Content <span className="text-slate-500 font-normal">(optional if you entered a headline)</span>
        </label>
        <textarea
          value={article}
          onChange={(e) => setArticle(e.target.value)}
          rows="7"
          placeholder="Paste full article text, social media post, or summary here..."
          className="w-full mt-2 rounded-2xl bg-slate-950/70 border border-slate-700 p-4 outline-none focus:border-indigo-400 resize-y transition"
        />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-5 pt-3 border-t border-slate-800/60">
          <span className="text-xs text-slate-400">
            {article.trim().split(/\s+/).filter(Boolean).length} words
          </span>
          <button
            disabled={loading || !canAnalyze}
            onClick={analyze}
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-2xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed px-8 py-3.5 font-semibold text-white shadow-lg shadow-indigo-500/20 transition"
          >
            {loading ? (
              <>
                <Loader2 className="animate-spin" size={18} />
                <span>Checking news sources & analyzing…</span>
              </>
            ) : (
              <>
                <Search size={18} />
                <span>Analyze & Fact-Check</span>
              </>
            )}
          </button>
        </div>
      </div>

      {result && <ResultCard result={result} />}
    </div>
  );
}

function ResultCard({ result }) {
  if (result.error) {
    return (
      <div className="max-w-4xl mx-auto mt-6 p-5 rounded-2xl border border-red-500/20 bg-red-500/10 text-red-200">
        {result.error}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto mt-8 animate-fade-in">
      {result.cached && (
        <p className="mb-4 rounded-xl border border-indigo-400/20 bg-indigo-500/10 p-3 text-sm text-indigo-200">
          Already checked: showing your saved result. No new news search was performed.
        </p>
      )}
      {result.verification && <SourceAssessmentCard verification={result.verification} />}
      <ModelAssessmentCard
        prediction={result.model_prediction}
        confidence={result.model_confidence}
        wordCount={result.word_count}
        notes={result.model_explanation}
      />
    </div>
  );
}

function SourceAssessmentCard({ verification }) {
  const isMatch = ["verified", "partial"].includes(verification.status);
  const isChecked = verification.status !== "unavailable";
  const verdict = !isChecked
    ? "UNVERIFIED — Source search unavailable"
    : isMatch
    ? "TRUE — Similar coverage found"
    : "FALSE — No similar coverage found";
  const accent = !isChecked
    ? "border-slate-600/40 bg-slate-800/30 text-slate-300"
    : isMatch
    ? "border-emerald-500/30 bg-emerald-950/10 text-emerald-300"
    : "border-red-500/30 bg-red-950/10 text-red-300";
  const Icon = !isChecked ? HelpCircle : isMatch ? CheckCircle2 : XCircle;

  return (
    <section className={`mb-6 rounded-3xl border p-7 ${accent}`}>
      <div className="flex items-start gap-4">
        <div className="rounded-2xl bg-slate-950/40 p-4">
          <Icon size={34} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-widest text-slate-400">Source check</p>
          <h2 className="mt-1 text-2xl font-black">{verdict}</h2>
          <p className="mt-2 text-sm text-slate-300">{verification.message}</p>
          {isChecked && (
            <p className="mt-2 text-xs text-slate-400">
              Best article match: <strong className="text-slate-200">{verification.best_score}%</strong>
            </p>
          )}
        </div>
      </div>

      {verification.sources?.length > 0 && (
        <div className="mt-6 space-y-2">
          <h3 className="text-sm font-semibold text-slate-200">Other news sources</h3>
          {verification.sources.map((source, index) => (
            <a
              key={`${source.link}-${index}`}
              href={source.link}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/40 p-4 transition hover:bg-slate-950/70"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-100">{source.title}</span>
                <span className="mt-1 block text-xs text-slate-400">
                  {source.source}{source.published ? ` · ${source.published}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-xs text-slate-400">{Math.round(source.score * 100)}% match</span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

function ModelAssessmentCard({ prediction, confidence, wordCount, notes = [] }) {
  const isGenuine = prediction === "Likely Genuine";
  const Icon = isGenuine ? CheckCircle2 : XCircle;
  const accent = isGenuine
    ? "border-emerald-500/30 bg-emerald-950/10 text-emerald-300"
    : "border-red-500/30 bg-red-950/10 text-red-300";

  return (
    <section className={`rounded-3xl p-7 border ${accent}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-5">
          <div className="p-5 rounded-2xl bg-slate-950/40">
            <Icon size={40} />
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-400">
              Writing-Style Classifier (ML)
            </p>
            <h2 className="text-3xl font-black mt-1">{prediction}</h2>
            <p className="text-slate-300 mt-1">
              Model confidence: <strong className="text-white">{confidence}%</strong>
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="text-xs uppercase tracking-widest text-slate-500">Text length</p>
          <p className="text-2xl font-bold text-slate-100">{wordCount} words</p>
        </div>
      </div>

      <div className="mt-7">
        <h3 className="font-semibold text-slate-100 mb-3">Analysis notes</h3>
        <div className="space-y-2">
          {notes.map((note, index) => (
            <p key={index} className="rounded-xl bg-slate-950/40 p-3 text-sm text-slate-300">
              {note}
            </p>
          ))}
          <p className="rounded-xl bg-slate-950/40 p-3 text-sm text-slate-300">
            A machine-learning prediction is not independent fact verification.
          </p>
        </div>
      </div>
    </section>
  );
}

function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    api.get("/api/stats")
      .then((r) => {
        if (active) setStats(r.data);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => { active = false; };
  }, [refreshKey]);

  return (
    <div>
      <h1 className="text-3xl font-bold">Dashboard</h1>
      <p className="text-slate-400 mt-1">Real-time misinformation analysis and fact-checking overview.</p>

      {error && (
        <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
          <span>Could not load dashboard statistics.</span>
          <button onClick={() => { setError(false); setRefreshKey((k) => k + 1); }} className="underline hover:text-white">
            Try again
          </button>
        </div>
      )}

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5 mt-7">
        <Stat icon={BarChart3} label="Total Analyses" value={stats?.total ?? "—"} />
        <Stat icon={AlertTriangle} label="Likely Fake / Debunked" value={stats?.fake ?? "—"} />
        <Stat icon={CheckCircle2} label="Likely Genuine" value={stats?.genuine ?? "—"} />
        <Stat icon={HelpCircle} label="Unverified" value={stats?.unverified ?? "—"} />
      </div>

      <div className="glass rounded-3xl p-7 mt-8">
        <h2 className="font-bold text-lg text-slate-100">Multi-Tiered Verification Pipeline</h2>
        <p className="text-sm text-slate-400 mt-1">
          TruthLens eliminates brittle offline model training by combining real-time Google AI with accredited fact databases.
        </p>
        <div className="grid md:grid-cols-4 gap-4 mt-6">
          {[
            { step: "01", name: "Text Ingestion", desc: "Claims extraction and linguistic pre-processing" },
            { step: "02", name: "Google Fact Check API", desc: "Checks accredited IFCN databases (Snopes, Reuters, etc.)" },
            { step: "03", name: "Google Gemini AI", desc: "Deep reasoning, manipulation detection & logic analysis" },
            { step: "04", name: "Live News Grounding", desc: "Corroboration with real-time Google News reporting" },
          ].map((item) => (
            <div key={item.step} className="rounded-2xl bg-slate-950/50 border border-slate-800/80 p-5">
              <span className="text-indigo-400 font-bold text-lg">{item.step}</span>
              <p className="mt-2 font-semibold text-slate-200">{item.name}</p>
              <p className="mt-1 text-xs text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }) {
  return (
    <div className="glass rounded-3xl p-6">
      <Icon className="text-indigo-300" size={22} />
      <p className="text-slate-500 text-sm mt-5">{label}</p>
      <p className="text-3xl font-black mt-1 text-slate-100">{value}</p>
    </div>
  );
}

function HistoryPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    api.get("/api/history")
      .then((r) => {
        if (active) setRows(r.data);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshKey]);

  return (
    <div>
      <h1 className="text-3xl font-bold">Analysis History</h1>
      <p className="text-slate-400 mt-1">Your previous news evaluations and verification logs.</p>
      <div className="glass rounded-3xl mt-7 overflow-hidden">
        {error ? (
          <div role="alert" className="p-10 text-center text-red-200">
            <p>Could not load analysis history.</p>
            <button onClick={() => setRefreshKey((k) => k + 1)} className="mt-3 text-indigo-300 underline hover:text-indigo-200">
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="p-10 text-center text-slate-500">Loading your history…</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-slate-500">
            <Newspaper className="mx-auto mb-3" size={28} />
            No analyses recorded yet. Try analyzing a headline above!
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {rows.map((r) => (
              <div key={r.id} className="p-5 flex flex-col md:flex-row md:items-center gap-3 justify-between">
                <div>
                  <p className="font-medium text-slate-200">{r.title || "Untitled article"}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {r.word_count} words {r.created_at ? `· ${new Date(r.created_at).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`font-semibold text-sm ${
                      r.prediction === "Likely Fake" || r.prediction === "Misleading"
                        ? "text-red-300"
                        : r.prediction === "Unverified"
                        ? "text-amber-300"
                        : "text-emerald-300"
                    }`}
                  >
                    {r.prediction}
                  </span>
                  <span className="text-slate-400 text-sm font-medium">{r.confidence}%</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
