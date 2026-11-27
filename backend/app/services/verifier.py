"""
Online fact-check layer for TruthLens.

Searches Google (Google News RSS by default, or Google results through
Serper / Google Custom Search if an API key is configured), compares the
user's claim with what was found, and returns a verdict plus real article
links the user can read.

Uses only the Python standard library for HTTP, so no extra pip packages.
"""
import html
import json
import logging
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from difflib import SequenceMatcher

from ..config import settings

logger = logging.getLogger("truthlens.verifier")
USER_AGENT = "Mozilla/5.0 (compatible; TruthLensBot/1.0)"
TIMEOUT = 10

STOPWORDS = set("""
a about above after again all also am an and any are as at be because been before being below
between both but by can could did do does doing down during each few for from further had has have
having he her here hers him his how i if in into is it its just me more most my no nor not now of
off on once only or other our out over own same she should so some such than that the their them
then there these they this those through to too under until up very was we were what when where
which while who whom why will with would you your says said say new news report reports reportedly
""".split())

_cache: dict[str, tuple[float, dict]] = {}
CACHE_TTL = 15 * 60


# ---------------------------------------------------------------- text utils
def _stem(w: str) -> str:
    for suf in ("ing", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 4:
            return w[: -len(suf)]
    return w


def tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {_stem(w) for w in words if w not in STOPWORDS and len(w) > 1}


def clean_html(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def build_claim(title: str, article_text: str) -> str:
    """The text we search for: the headline, or the first sentence of the article."""
    title = (title or "").strip()
    if title:
        return title[:250]
    first = re.split(r"(?<=[.!?])\s+", (article_text or "").strip())[0]
    return first[:250]


def build_claims(title: str, article_text: str) -> list[str]:
    """Return headline and article-opening claims to search and compare."""
    claims = [build_claim(title, article_text)]
    if title.strip() and article_text.strip():
        first = re.split(r"(?<=[.!?])\s+", article_text.strip())[0][:250]
        if len(first) >= 10 and first.casefold() != claims[0].casefold():
            claims.append(first)
    return claims


def keyword_query(claim: str, limit: int = 8) -> str:
    words = [w for w in re.findall(r"[A-Za-z0-9']+", claim) if w.lower() not in STOPWORDS and len(w) > 1]
    return " ".join(words[:limit])


def google_search_url(query: str) -> str:
    return "https://www.google.com/search?q=" + urllib.parse.quote_plus(query)


# ------------------------------------------------------------------ providers
def _get(url: str, headers: dict | None = None, data: bytes | None = None) -> bytes:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read()


def _google_news_rss(query: str) -> list[dict]:
    url = (
        "https://news.google.com/rss/search?q=" + urllib.parse.quote_plus(query)
        + f"&hl={settings.search_hl}&gl={settings.search_gl}&ceid={settings.search_gl}:{settings.search_hl.split('-')[0]}"
    )
    root = ET.fromstring(_get(url))
    out = []
    for item in root.iterfind(".//item"):
        title = clean_html(item.findtext("title", ""))
        source_el = item.find("source")
        source = clean_html(source_el.text) if source_el is not None and source_el.text else ""
        if source and title.endswith(" - " + source):
            title = title[: -len(source) - 3]
        out.append({
            "title": title,
            "link": item.findtext("link", ""),
            "source": source or "Google News",
            "published": item.findtext("pubDate", ""),
            "snippet": clean_html(item.findtext("description", "")),
        })
    return out


def _serper(query: str) -> list[dict]:
    headers = {"X-API-KEY": settings.serper_api_key, "Content-Type": "application/json"}
    body = json.dumps({"q": query, "gl": settings.search_gl.lower(), "hl": settings.search_hl.split("-")[0], "num": 10}).encode()
    out = []
    successful_requests = 0
    for endpoint, key in (("news", "news"), ("search", "organic")):
        try:
            data = json.loads(_get(f"https://google.serper.dev/{endpoint}", headers, body))
        except Exception:
            continue
        successful_requests += 1
        for r in data.get(key, []):
            link = r.get("link", "")
            out.append({
                "title": clean_html(r.get("title", "")),
                "link": link,
                "source": r.get("source") or urllib.parse.urlparse(link).netloc.replace("www.", ""),
                "published": r.get("date", ""),
                "snippet": clean_html(r.get("snippet", "")),
            })
    if not successful_requests:
        raise RuntimeError("Google search provider could not be reached")
    return out


def _google_cse(query: str) -> list[dict]:
    key = settings.effective_cse_key
    cx = settings.effective_cse_cx
    url = "https://www.googleapis.com/customsearch/v1?" + urllib.parse.urlencode(
        {"key": key, "cx": cx, "q": query, "num": 10}
    )
    data = json.loads(_get(url))
    return [{
        "title": clean_html(r.get("title", "")),
        "link": r.get("link", ""),
        "source": r.get("displayLink", ""),
        "published": "",
        "snippet": clean_html(r.get("snippet", "")),
    } for r in data.get("items", [])]


def _search(query: str) -> list[dict]:
    provider = settings.search_provider.lower()
    if provider == "serper" and settings.serper_api_key:
        try:
            return _serper(query)
        except Exception as error:
            status = getattr(error, "code", None)
            detail = f"HTTP {status}" if status else type(error).__name__
            logger.warning("Serper search failed (%s); falling back to Google News RSS", detail)
    if (provider == "google_cse" or (settings.effective_cse_key and settings.effective_cse_cx)) and settings.effective_cse_key and settings.effective_cse_cx:
        try:
            return _google_cse(query)
        except Exception as error:
            status = getattr(error, "code", None)
            detail = f"HTTP {status}" if status else type(error).__name__
            logger.warning("Google Custom Search failed (%s); falling back to Google News RSS", detail)
    return _google_news_rss(query)


# -------------------------------------------------------------------- scoring
def match_score(claim: str, result: dict) -> float:
    """0..1 — how well a search result matches the claim."""
    claim_tokens = tokens(claim)
    if not claim_tokens:
        return 0.0
    title_cov = len(claim_tokens & tokens(result["title"])) / len(claim_tokens)
    full_cov = len(claim_tokens & tokens(result["title"] + " " + result.get("snippet", ""))) / len(claim_tokens)
    seq = SequenceMatcher(None, claim.lower(), result["title"].lower()).ratio()
    return round(max(title_cov, full_cov * 0.9, seq), 3)


def _distinct_sources(results: list[dict], limit: int = 6) -> list[dict]:
    """Prefer one top-scoring article from each news publisher."""
    selected = []
    seen_sources = set()
    for result in results:
        source = re.sub(r"\s+", " ", (result.get("source") or "").strip().casefold())
        if not source:
            source = urllib.parse.urlparse(result.get("link", "")).hostname or ""
            source = source.removeprefix("www.").casefold()
        if not source or source in seen_sources:
            continue
        seen_sources.add(source)
        selected.append(result)
        if len(selected) == limit:
            break
    return selected


def prediction_for_status(status: str) -> str | None:
    """Translate Google coverage into the app's headline verdict."""
    if status in ("verified", "partial"):
        return "Likely Genuine"
    if status == "not_found":
        return "Likely Fake"
    if status == "unavailable":
        return "Unverified"
    return None


def align_model_prediction(model_prediction: str, verification_status: str | None) -> str:
    """Align the displayed verdict with a decisive source-search result."""
    source_prediction = prediction_for_status(verification_status) if verification_status else None
    if source_prediction in ("Likely Genuine", "Likely Fake"):
        return source_prediction
    return model_prediction


def verify(title: str, article_text: str) -> dict:
    claims = build_claims(title, article_text)
    claim = claims[0]
    base = {
        "claim": claim,
        "google_url": google_search_url(claim),
        "provider": settings.search_provider,
        "sources": [],
        "best_score": 0.0,
    }
    if len(claim) < 10:
        return {**base, "status": "unavailable", "verdict": "Not enough text to verify",
                "message": "Enter a headline (or a longer article) so it can be searched."}

    cache_key = " | ".join(candidate.casefold() for candidate in claims)
    hit = _cache.get(cache_key)
    if hit and time.time() - hit[0] < CACHE_TTL:
        return hit[1]

    queries = []
    for candidate in claims:
        queries.append(candidate)
        kw = keyword_query(candidate)
        if kw and kw.casefold() != candidate.casefold():
            queries.append(kw)
    queries = list(dict.fromkeys(queries))

    results, errors = [], 0
    for q in queries:
        try:
            results.extend(_search(q))
        except Exception:
            errors += 1
    if errors == len(queries):
        return {**base, "status": "unavailable", "verdict": "Could not reach Google",
                "message": "The online search failed (network or API problem), so this claim was not checked. "
                           "Use the 'Search on Google' button to check manually."}

    seen, scored = set(), []
    for r in results:
        key = r["link"] or r["title"]
        if key in seen or not r["title"]:
            continue
        seen.add(key)
        scored.append({**r, "score": max(match_score(candidate, r) for candidate in claims)})
    scored.sort(key=lambda r: r["score"], reverse=True)

    best = scored[0]["score"] if scored else 0.0
    partial = [r for r in scored if r["score"] >= settings.match_partial]
    top = [
        {k: r[k] for k in ("title", "link", "source", "published", "score")}
        for r in _distinct_sources(scored)
    ]

    if best >= settings.match_strong:
        status, verdict = "verified", "Correct — found on Google"
        msg = (f"{len(partial)} matching article(s) from news sources report this story. "
               "Open the links below to read the full article.")
    elif best >= settings.match_partial:
        status, verdict = "partial", "Partly matches — not fully confirmed"
        msg = ("Only loosely matching articles were found. Some details may be wrong or exaggerated. "
               "Read the closest reports below.")
    elif scored:
        status, verdict = "not_found", "Likely false — no similar articles found"
        msg = ("Google found no sufficiently similar reporting for this claim. This strongly "
               "suggests it may be false or unverified, but search results are not exhaustive "
               "and this is not proof. Review the closest results below.")
    else:
        status, verdict = "not_found", "Likely false — no similar articles found"
        msg = ("Google returned no articles similar to this claim. This strongly suggests it "
               "may be false or unverified, but search results are not exhaustive and this is "
               "not proof.")

    out = {**base, "status": status, "verdict": verdict, "message": msg,
           "best_score": round(best * 100, 1), "sources": top}
    _cache[cache_key] = (time.time(), out)
    return out
