import React, { useEffect, useState } from "react";
import {
  ShieldCheck, Search, History, LayoutDashboard, LogOut, Newspaper,
  Sparkles, AlertTriangle, CheckCircle2, Loader2, BarChart3, ExternalLink,
  HelpCircle, XCircle, Award, Check, Info, ShieldAlert, Cpu, Flame, Target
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
        <p className="mt-6 text-xs text-slate-500 text-center">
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
                <span>Consulting Google AI & Sources…</span>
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

  const { prediction, confidence, gemini_analysis, fact_checks, verification, engine_used } = result;

  const isGenuine = prediction === "Likely Genuine";
  const isFake = prediction === "Likely Fake";
  const isMisleading = prediction === "Misleading";

  const cardStyle = isGenuine
    ? "border-emerald-500/30 bg-emerald-950/10"
    : isFake
    ? "border-red-500/30 bg-red-950/10"
    : isMisleading
    ? "border-amber-500/30 bg-amber-950/10"
    : "border-slate-700 bg-slate-900/30";

  const badgeColor = isGenuine
    ? "text-emerald-300 bg-emerald-500/15"
    : isFake
    ? "text-red-300 bg-red-500/15"
    : isMisleading
    ? "text-amber-300 bg-amber-500/15"
    : "text-slate-300 bg-slate-800";

  const IconVerdict = isGenuine
    ? CheckCircle2
    : isFake
    ? XCircle
    : isMisleading
    ? AlertTriangle
    : HelpCircle;

  return (
    <div className="max-w-4xl mx-auto mt-8 space-y-6 animate-fade-in">
      {/* 1. Official IFCN Fact-Checks (if found) */}
      {fact_checks && fact_checks.length > 0 && (
        <div className="rounded-3xl p-6 border border-indigo-400/30 bg-indigo-950/20">
          <div className="flex items-center gap-3 mb-4">
            <Award className="text-indigo-300" size={24} />
            <div>
              <h3 className="font-bold text-lg text-indigo-100">
                Official Google Fact-Check Database Match
              </h3>
              <p className="text-xs text-indigo-300">
                Verified through Google Fact Check Tools API (IFCN Accredited)
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {fact_checks.map((fc, i) => (
              <a
                key={i}
                href={fc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block p-4 rounded-2xl bg-slate-950/50 border border-slate-800 hover:border-indigo-400/40 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200">{fc.publisher}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-red-500/20 text-red-300">
                    Rating: {fc.rating}
                  </span>
                </div>
                <p className="text-sm text-slate-300 mt-2 font-medium">{fc.claim}</p>
                {fc.review_title && (
                  <p className="text-xs text-slate-400 mt-1 italic">Review: "{fc.review_title}"</p>
                )}
                <div className="mt-2 flex items-center gap-1.5 text-xs text-indigo-300">
                  <ExternalLink size={12} /> Read accredited investigation
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* 2. Main Verdict Card */}
      <div className={`rounded-3xl p-7 border ${cardStyle}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-800/60">
          <div className="flex items-start sm:items-center gap-5">
            <div className={`p-4 rounded-2xl ${badgeColor}`}>
              <IconVerdict size={40} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs uppercase tracking-widest text-slate-400 font-semibold">
                  TruthLens Unified Assessment
                </span>
                <span className="px-2 py-0.5 rounded-md text-[10px] uppercase font-bold bg-slate-800 text-slate-300">
                  {engine_used === "google_gemini" ? "Google Gemini AI" : "Heuristic + News Search"}
                </span>
              </div>
              <h2 className="text-3xl font-black">{prediction}</h2>
              {gemini_analysis?.summary && (
                <p className="text-slate-300 mt-2 text-sm leading-relaxed max-w-xl">
                  {gemini_analysis.summary}
                </p>
              )}
            </div>
          </div>
          <div className="flex md:flex-col gap-4 md:text-right shrink-0">
            <div>
              <p className="text-xs text-slate-400">AI CONFIDENCE</p>
              <p className="text-2xl font-black text-indigo-300">{confidence}%</p>
            </div>
            {gemini_analysis?.credibility_score !== undefined && (
              <div>
                <p className="text-xs text-slate-400">CREDIBILITY</p>
                <p className="text-xl font-bold text-slate-200">
                  {gemini_analysis.credibility_score}/100
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Extracted Key Claims */}
        {gemini_analysis?.key_claims && gemini_analysis.key_claims.length > 0 && (
          <div className="mt-6">
            <h4 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
              <Target size={16} className="text-indigo-400" /> Extracted Specific Claims
            </h4>
            <div className="space-y-2">
              {gemini_analysis.key_claims.map((kc, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/40 border border-slate-800/80 text-sm"
                >
                  <span className="text-slate-300">{kc.claim}</span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium uppercase shrink-0 ${
                      kc.status === "Supported"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : kc.status === "Debunked"
                        ? "bg-red-500/20 text-red-300"
                        : kc.status === "Plausible"
                        ? "bg-indigo-500/20 text-indigo-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {kc.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Manipulation Tactics & Logical Fallacies */}
        {((gemini_analysis?.manipulation_tactics && gemini_analysis.manipulation_tactics.length > 0) ||
          (gemini_analysis?.logical_fallacies && gemini_analysis.logical_fallacies.length > 0)) && (
          <div className="mt-6 pt-5 border-t border-slate-800/60">
            <h4 className="text-sm font-semibold text-slate-200 mb-2 flex items-center gap-2">
              <ShieldAlert size={16} className="text-amber-400" /> Detected Misinformation Indicators
            </h4>
            <div className="flex flex-wrap gap-2">
              {gemini_analysis?.manipulation_tactics?.map((tactic, i) => (
                <span
                  key={`t-${i}`}
                  className="px-3 py-1 rounded-full text-xs bg-red-500/10 border border-red-500/30 text-red-300 font-medium"
                >
                  ⚠ {tactic}
                </span>
              ))}
              {gemini_analysis?.logical_fallacies?.map((fallacy, i) => (
                <span
                  key={`f-${i}`}
                  className="px-3 py-1 rounded-full text-xs bg-amber-500/10 border border-amber-500/30 text-amber-300 font-medium"
                >
                  ⚡ Fallacy: {fallacy}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Reasons & Evidence */}
        <div className="mt-6 pt-5 border-t border-slate-800/60">
          <h4 className="text-sm font-semibold text-slate-200 mb-3">AI Verification Reasoning</h4>
          <div className="space-y-2">
            {(result.explanation || []).map((x, i) => (
              <div key={i} className="text-sm text-slate-300 bg-slate-950/40 rounded-xl p-3 border border-slate-800/60">
                {x}
              </div>
            ))}
          </div>
        </div>

        {/* Advice */}
        {gemini_analysis?.advice && (
          <div className="mt-5 p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 flex items-start gap-2.5">
            <Info size={16} className="shrink-0 mt-0.5 text-indigo-300" />
            <div>
              <strong className="font-semibold">Verification Tip: </strong>
              {gemini_analysis.advice}
            </div>
          </div>
        )}

        {/* Secondary ML Style Model Info */}
        <div className="mt-6 pt-4 border-t border-slate-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-slate-500 gap-2">
          <span>
            Secondary Style Classifier: {result.model_prediction} (trained TF-IDF language pattern comparison)
          </span>
          <span>Engine: {gemini_analysis?.model_used || engine_used}</span>
        </div>
      </div>

      {/* 3. Live Google News Corroboration */}
      {verification && <VerificationCard v={verification} />}
    </div>
  );
}

const VSTYLE = {
  verified: {
    box: "border-emerald-400/30 bg-emerald-500/5",
    text: "text-emerald-300",
    icon: CheckCircle2,
    title: "REPORTED IN GOOGLE NEWS",
  },
  partial: {
    box: "border-amber-400/30 bg-amber-500/5",
    text: "text-amber-300",
    icon: HelpCircle,
    title: "PARTIALLY MATCHED ON GOOGLE NEWS",
  },
  not_found: {
    box: "border-red-400/30 bg-red-500/5",
    text: "text-red-300",
    icon: XCircle,
    title: "NO MATCHING REPORTING FOUND ON GOOGLE",
  },
  unavailable: {
    box: "border-slate-600/40 bg-slate-800/30",
    text: "text-slate-300",
    icon: HelpCircle,
    title: "COULD NOT SEARCH GOOGLE NEWS",
  },
};

function VerificationCard({ v }) {
  const st = VSTYLE[v.status] || VSTYLE.unavailable;
  const Icon = st.icon;
  const heading =
    v.status === "verified"
      ? "Corroborating News Articles"
      : v.status === "not_found"
      ? "Closest Related Results on Google"
      : "Closest News Articles Found";

  return (
    <div className={`rounded-3xl p-7 border ${st.box}`}>
      <div className="flex items-start gap-5">
        <div className="p-4 rounded-2xl bg-slate-950/40">
          <Icon className={st.text} size={34} />
        </div>
        <div className="flex-1">
          <p className="text-xs uppercase tracking-widest text-slate-500">Live Google News Search</p>
          <h2 className={`text-2xl font-black ${st.text}`}>{st.title}</h2>
          <p className="text-slate-300 mt-2 text-sm">{v.message}</p>
          {v.status !== "unavailable" && (
            <p className="text-xs text-slate-400 mt-2">
              Semantic match confidence: <strong className="text-slate-200">{v.best_score}%</strong>
            </p>
          )}
          <p className="text-xs text-slate-500 mt-1 break-words">Query: “{v.claim}”</p>
        </div>
      </div>

      {v.sources && v.sources.length > 0 && (
        <div className="mt-6">
          <p className="text-sm font-semibold mb-3">{heading}</p>
          <div className="space-y-2">
            {v.sources.map((s, i) => (
              <a
                key={i}
                href={s.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 rounded-xl bg-slate-950/40 hover:bg-slate-950/70 border border-slate-800 p-4 transition"
              >
                <ExternalLink size={16} className="mt-1 shrink-0 text-indigo-300" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-100 text-sm">{s.title}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {s.source}
                    {s.published ? ` · ${s.published}` : ""} · match {Math.round(s.score * 100)}%
                  </p>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 pt-4 border-t border-slate-800/60 flex items-center justify-between">
        <a
          href={v.google_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-sm text-indigo-300 hover:text-indigo-200"
        >
          <Search size={14} /> Search this directly on Google
        </a>
      </div>
    </div>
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
