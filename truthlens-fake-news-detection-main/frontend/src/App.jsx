import React, { useEffect, useState } from "react";
import {
  ShieldCheck, Search, History, LayoutDashboard, LogOut, Newspaper,
  Sparkles, AlertTriangle, CheckCircle2, Loader2, BarChart3, LockKeyhole, ExternalLink, HelpCircle, XCircle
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
        setError("Cannot reach the server. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };
  return <div className="min-h-screen grid-bg flex items-center justify-center p-6">
    <div className="w-full max-w-md glass rounded-3xl p-8 shadow-2xl">
      <div className="flex items-center gap-3 mb-8">
        <div className="p-3 rounded-2xl bg-indigo-500/15"><ShieldCheck className="text-indigo-300" /></div>
        <div><h1 className="text-2xl font-bold">TruthLens</h1><p className="text-slate-400 text-sm">AI-powered news analysis</p></div>
      </div>
      <h2 className="text-xl font-semibold mb-2">{login ? "Welcome back" : "Create account"}</h2>
      <p className="text-slate-400 text-sm mb-6">{login ? "Sign in to continue analyzing news." : "Create your account to start analyzing news."}</p>
      <form onSubmit={submit} className="space-y-4">
        <input value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="email" maxLength={255} required placeholder="Email" className="w-full rounded-xl bg-slate-950/70 border border-slate-700 p-3 outline-none focus:border-indigo-400" />
        <input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete={login ? "current-password" : "new-password"} minLength={login ? undefined : 6} maxLength={128} required placeholder={login ? "Password" : "Password (at least 6 characters)"} className="w-full rounded-xl bg-slate-950/70 border border-slate-700 p-3 outline-none focus:border-indigo-400" />
        {error && <p className="text-red-300 text-sm">{error}</p>}
        <button disabled={submitting} className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 py-3 font-semibold transition">{submitting ? "Please wait..." : login ? "Sign in" : "Create account"}</button>
      </form>
      <button type="button" onClick={()=>{setLogin(!login);setError("");}} className="w-full mt-4 text-sm text-indigo-300 hover:text-indigo-200">
        {login ? "Need an account? Register" : "Already have an account? Sign in"}
      </button>
      <p className="mt-6 text-xs text-slate-500 text-center">Your account and analysis history are private to you.</p>
    </div>
  </div>
}

function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem("truthlens_token"));
  const [page, setPage] = useState("analyze");
  if (!authed) return <Auth onAuth={()=>setAuthed(true)} />;
  return <Shell page={page} setPage={setPage} logout={()=>{localStorage.removeItem("truthlens_token");setAuthed(false)}} />;
}

function Shell({page,setPage,logout}) {
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState(false);
  const nav = [
    ["analyze","Analyze",Search],
    ["dashboard","Dashboard",LayoutDashboard],
    ["history","History",History],
  ];
  useEffect(() => {
    let active = true;
    api.get("/api/auth/me")
      .then(({data}) => {
        if (active) setAccount(data);
      })
      .catch(() => {
        if (active) setAccountError(true);
      });
    return () => { active = false; };
  }, []);
  return <div className="min-h-screen bg-[#070b16] grid-bg">
    <header className="sticky top-0 z-20 border-b border-slate-800/70 bg-[#070b16]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-5 py-4 flex items-center justify-between">
        <button onClick={()=>setPage("analyze")} className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-indigo-500/15"><ShieldCheck className="text-indigo-300" size={21}/></div>
          <span className="font-bold text-lg">Truth<span className="text-indigo-300">Lens</span></span>
        </button>
        <div className="flex items-center gap-2">
          {nav.map(([id,label,Icon])=><button key={id} onClick={()=>setPage(id)} className={`hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl text-sm ${page===id?"bg-slate-800 text-white":"text-slate-400 hover:text-white"}`}><Icon size={16}/>{label}</button>)}
          <span title={account?.email} className="hidden max-w-48 truncate text-sm text-slate-400 md:block">
            {account?.email || (accountError ? "Account unavailable" : "Loading account…")}
          </span>
          <button onClick={logout} className="p-2 text-slate-400 hover:text-red-300"><LogOut size={18}/></button>
        </div>
      </div>
    </header>
    <main className="max-w-7xl mx-auto px-5 py-8">
      {page==="analyze" && <Analyzer/>}
      {page==="dashboard" && <Dashboard/>}
      {page==="history" && <HistoryPage/>}
    </main>
  </div>
}

function Analyzer() {
  const [title,setTitle]=useState("");
  const [article,setArticle]=useState("");
  const [result,setResult]=useState(null);
  const [loading,setLoading]=useState(false);
  const canAnalyze = title.trim().length>=10 || article.trim().length>=20;
  const analyze = async()=> {
    if(!canAnalyze) return;
    setLoading(true); setResult(null);
    try { const {data}=await api.post("/api/analyze",{title,article_text:article,verify_online:true}); setResult(data); }
    catch(e){
      const d=e.response?.data?.detail;
      setResult({error: Array.isArray(d)? d.map(x=>x.msg).join(", ") : (d || (e.code==="ERR_NETWORK" ? "Cannot reach the backend. Is it running on port 8000?" : "Analysis failed"))});
    }
    finally{setLoading(false);}
  };
  return <div>
    <section className="max-w-4xl mx-auto text-center pt-6 pb-10">
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/20 text-indigo-200 text-xs mb-5"><Sparkles size={14}/> NLP + Machine Learning</div>
      <h1 className="text-4xl md:text-6xl font-black tracking-tight">Don't just read it.<br/><span className="text-indigo-300">Analyze it.</span></h1>
      <p className="mt-5 text-slate-400 max-w-2xl mx-auto">Paste a news headline and article to estimate whether its language resembles content learned as fake or genuine by our classifier.</p>
    </section>
    <div className="max-w-4xl mx-auto glass rounded-3xl p-5 md:p-7">
      <label className="text-sm text-slate-300">Headline</label>
      <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Enter the news headline you want to check..." className="w-full mt-2 mb-5 rounded-2xl bg-slate-950/70 border border-slate-700 p-4 outline-none focus:border-indigo-400"/>
      <label className="text-sm text-slate-300">Article / Blog Content <span className="text-slate-500">(optional if you entered a headline)</span></label>
      <textarea value={article} onChange={e=>setArticle(e.target.value)} rows="10" placeholder="Paste the complete article here..." className="w-full mt-2 rounded-2xl bg-slate-950/70 border border-slate-700 p-4 outline-none focus:border-indigo-400 resize-y"/>
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-5">
        <span className="text-xs text-slate-500">{article.trim().split(/\s+/).filter(Boolean).length} words</span>
        <button disabled={loading || !canAnalyze} onClick={analyze} className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-2xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed px-7 py-3.5 font-semibold">
          {loading?<Loader2 className="animate-spin" size={18}/>:<Search size={18}/>} {loading?"Checking Google...":"Analyze & Verify"}
        </button>
      </div>
    </div>
    {result && <ResultCard result={result}/>}
  </div>
}

function ResultCard({result}) {
  if(result.error) return <div className="max-w-4xl mx-auto mt-6 p-5 rounded-2xl border border-red-500/20 bg-red-500/10 text-red-200">{result.error}</div>;
  const googleStatus=result.verification?.status;
  const noMatch=googleStatus==="not_found";
  const partial=googleStatus==="partial";
  const unavailable=googleStatus==="unavailable";
  const fake=result.prediction==="Likely Fake";
  const unverified=result.prediction==="Unverified";
  const resultTitle=noMatch?"LIKELY FALSE / UNVERIFIED":partial?"LIKELY FALSE / PARTLY CONFIRMED":unverified?"UNVERIFIED":result.prediction;
  const resultStyle=unverified
    ?"border-amber-400/20 bg-amber-500/5"
    :fake
      ?"border-red-400/20 bg-red-500/5"
      :"border-emerald-400/20 bg-emerald-500/5";
  const resultIconStyle=unverified?"bg-amber-500/15":fake?"bg-red-500/15":"bg-emerald-500/15";
  const resultTextStyle=unverified?"text-amber-300":fake?"text-red-300":"text-emerald-300";
  const resultIcon=unverified
    ?<HelpCircle className="text-amber-300" size={36}/>
    :fake
      ?<AlertTriangle className="text-red-300" size={36}/>
      :<CheckCircle2 className="text-emerald-300" size={36}/>;
  const assessmentLabel=googleStatus
    ?googleStatus==="verified"?"Google-confirmed assessment":"Google verification assessment"
    :"Writing-style classifier (ML)";
  const assessmentNote=noMatch
    ?"Google found no sufficiently similar reporting. The style model is a small demo classifier, not a fact-check."
    :partial
      ?"Google found only partial matches, so the claim is not strongly confirmed. The style model is a small demo classifier, not a fact-check."
      :unavailable
        ?"Google search failed, so there is not enough evidence to classify this claim. The style model is shown separately and is not a fact-check."
        :googleStatus==="verified"
          ?"Google found strong matching reporting. This means the claim is being reported, not independently proven true."
          :null;
  return <div className="max-w-4xl mx-auto mt-7 space-y-6">
    {result.verification && <VerificationCard v={result.verification}/>}
    <div className={`rounded-3xl p-7 border ${resultStyle}`}>
      <div className="flex flex-col md:flex-row md:items-center gap-6">
        <div className={`w-20 h-20 rounded-2xl flex items-center justify-center ${resultIconStyle}`}>
          {resultIcon}
        </div>
        <div className="flex-1"><p className="text-xs uppercase tracking-widest text-slate-500">{assessmentLabel}</p><h2 className={`text-3xl font-black ${resultTextStyle}`}>{resultTitle}</h2>
          {assessmentNote
            ? <p className="text-slate-400 mt-1">{assessmentNote} Style model: {result.model_prediction} ({result.confidence}% confidence).</p>
            : <p className="text-slate-400 mt-1">Style-model prediction: {result.model_prediction} ({result.confidence}% confidence).</p>}
        </div>
        <div className="text-left md:text-right"><p className="text-xs text-slate-500">TEXT LENGTH</p><p className="text-xl font-bold">{result.word_count} words</p></div>
      </div>
      <div className="mt-7">
        <p className="text-sm font-semibold mb-3">Analysis notes</p>
        <div className="space-y-2">{result.explanation.map((x,i)=><div key={i} className="text-sm text-slate-400 bg-slate-950/30 rounded-xl p-3">{x}</div>)}</div>
      </div>
    </div>
  </div>
}

const VSTYLE = {
  verified:    {box:"border-emerald-400/30 bg-emerald-500/5", text:"text-emerald-300", icon:CheckCircle2, title:"REPORTED ON GOOGLE"},
  partial:     {box:"border-amber-400/30 bg-amber-500/5",     text:"text-amber-300",   icon:HelpCircle,   title:"PARTLY CONFIRMED"},
  not_found:   {box:"border-red-400/30 bg-red-500/5",         text:"text-red-300",     icon:XCircle,      title:"LIKELY FALSE"},
  unavailable: {box:"border-slate-600/40 bg-slate-800/30",    text:"text-slate-300",   icon:HelpCircle,   title:"COULD NOT CHECK"},
};

function VerificationCard({v}) {
  const st = VSTYLE[v.status] || VSTYLE.unavailable;
  const Icon = st.icon;
  const heading = v.status==="verified" ? "Read the full story" : v.status==="not_found" ? "Closest Google results" : "Closest articles found";
  return <div className={`rounded-3xl p-7 border ${st.box}`}>
    <div className="flex items-start gap-5">
      <div className="p-4 rounded-2xl bg-slate-950/40"><Icon className={st.text} size={34}/></div>
      <div className="flex-1">
        <p className="text-xs uppercase tracking-widest text-slate-500">Google verification</p>
        <h2 className={`text-3xl font-black ${st.text}`}>{st.title}</h2>
        <p className="text-slate-300 mt-2">{v.message}</p>
        {v.status!=="unavailable" && <p className="text-xs text-slate-500 mt-2">Best match with Google results: {v.best_score}%</p>}
        <p className="text-xs text-slate-500 mt-1 break-words">Searched for: “{v.claim}”</p>
      </div>
    </div>
    {v.sources.length>0 && <div className="mt-6">
      <p className="text-sm font-semibold mb-3">{heading}</p>
      <div className="space-y-2">{v.sources.map((s,i)=>
        <a key={i} href={s.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 rounded-xl bg-slate-950/40 hover:bg-slate-950/70 border border-slate-800 p-4 transition">
          <ExternalLink size={16} className="mt-1 shrink-0 text-indigo-300"/>
          <div className="min-w-0 flex-1"><p className="font-medium text-slate-100">{s.title}</p>
            <p className="text-xs text-slate-500 mt-1">{s.source}{s.published?` · ${s.published}`:""} · match {Math.round(s.score*100)}%</p></div>
        </a>)}
      </div>
    </div>}
    <a href={v.google_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 mt-5 text-sm text-indigo-300 hover:text-indigo-200"><Search size={14}/> Search this on Google yourself</a>
    <p className="text-xs text-slate-500 mt-4">No similar Google results strongly suggests a claim may be false or unverified, but search results are not exhaustive and this is not proof. Matching results show that a story is being reported, not that it is true. Always read the sources.</p>
  </div>
}

function Dashboard(){
  const [stats,setStats]=useState(null);
  const [error,setError]=useState(false);
  const [refreshKey,setRefreshKey]=useState(0);
  useEffect(()=>{
    let active = true;
    api.get("/api/stats")
      .then(r=>{if(active)setStats(r.data);})
      .catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[refreshKey]);
  return <div>
    <h1 className="text-3xl font-bold">Dashboard</h1><p className="text-slate-400 mt-1">Your news analysis overview.</p>
    {error && <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200">
      <span>Could not load your dashboard.</span>
      <button onClick={()=>{setError(false);setRefreshKey(key=>key+1);}} className="underline hover:text-white">Try again</button>
    </div>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5 mt-7">
      <Stat icon={BarChart3} label="Total Analyses" value={stats?.total ?? "—"}/>
      <Stat icon={AlertTriangle} label="Likely Fake" value={stats?.fake ?? "—"}/>
      <Stat icon={CheckCircle2} label="Likely Genuine" value={stats?.genuine ?? "—"}/>
      <Stat icon={HelpCircle} label="Unverified" value={stats?.unverified ?? "—"}/>
    </div>
    <div className="glass rounded-3xl p-7 mt-6">
      <h2 className="font-semibold">How the system works</h2>
      <div className="grid md:grid-cols-4 gap-4 mt-5">
        {["Text preprocessing","TF-IDF vectorization","Logistic Regression","Confidence score"].map((x,i)=><div key={x} className="rounded-2xl bg-slate-950/50 p-5"><span className="text-indigo-300 font-bold">0{i+1}</span><p className="mt-2 font-medium">{x}</p></div>)}
      </div>
    </div>
  </div>
}
function Stat({icon:Icon,label,value}){return <div className="glass rounded-3xl p-6"><Icon className="text-indigo-300" size={22}/><p className="text-slate-500 text-sm mt-5">{label}</p><p className="text-3xl font-black mt-1">{value}</p></div>}

function HistoryPage(){
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(false);
  const [refreshKey,setRefreshKey]=useState(0);
  useEffect(()=>{
    let active = true;
    setLoading(true);
    setError(false);
    api.get("/api/history")
      .then(r=>{if(active)setRows(r.data);})
      .catch(()=>{if(active)setError(true);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[refreshKey]);
  return <div><h1 className="text-3xl font-bold">Analysis History</h1><p className="text-slate-400 mt-1">Your previous classifications.</p>
    <div className="glass rounded-3xl mt-7 overflow-hidden">
      {error?<div role="alert" className="p-10 text-center text-red-200">
        <p>Could not load your analysis history.</p>
        <button onClick={()=>setRefreshKey(key=>key+1)} className="mt-3 text-indigo-300 underline hover:text-indigo-200">Try again</button>
      </div>:loading?<div className="p-10 text-center text-slate-500">Loading your history…</div>:rows.length===0?<div className="p-10 text-center text-slate-500"><Newspaper className="mx-auto mb-3" size={28}/>No analyses yet.</div>:
      <div className="divide-y divide-slate-800">{rows.map(r=><div key={r.id} className="p-5 flex flex-col md:flex-row md:items-center gap-3 justify-between"><div><p className="font-medium">{r.title||"Untitled article"}</p><p className="text-xs text-slate-500 mt-1">{r.word_count} words</p></div><div className="flex items-center gap-4"><span className={r.prediction==="Likely Fake"?"text-red-300":r.prediction==="Unverified"?"text-amber-300":"text-emerald-300"}>{r.prediction}</span><span className="text-slate-400 text-sm">{r.confidence}%</span></div></div>)}</div>}
    </div>
  </div>
}

export default App;
