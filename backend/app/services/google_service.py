"""
Google Integration Service for TruthLens.

Provides direct integration with:
1. Google Gemini Generative AI (gemini-2.5-flash / gemini-1.5-flash) for deep
   fact-checking, semantic plausibility, manipulation tactic detection, and logical fallacy analysis.
2. Google Fact Check Tools API (factchecktools.googleapis.com) to search accredited
   IFCN-certified fact-checking registries (Reuters, Snopes, PolitiFact, AP, AFP, etc.).
3. Built-in intelligent heuristic analyzer as a zero-downtime offline fallback.
"""

import json
import logging
import re
import urllib.parse
import urllib.request
from typing import Any

logger = logging.getLogger("truthlens.google")
TIMEOUT = 12
USER_AGENT = "Mozilla/5.0 (compatible; TruthLensBot/2.0; +https://truthlens.ai)"


def _http_request(url: str, method: str = "GET", headers: dict | None = None, body: dict | None = None) -> dict | None:
    req_headers = {"User-Agent": USER_AGENT, **(headers or {})}
    data = None
    if body is not None:
        req_headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")

    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except Exception as e:
        logger.warning(f"HTTP request failed for {url.split('?')[0]}: {e}")
        return None


def call_gemini_api(title: str, article_text: str, api_key: str, model: str = "gemini-2.5-flash") -> dict | None:
    """
    Calls Google Gemini Generative AI to evaluate factual accuracy, claims,
    and manipulation techniques.
    """
    if not api_key:
        return None

    # Prepare prompt
    content_to_check = f"Headline: {title}\n\nArticle Content:\n{article_text}" if article_text else f"Headline: {title}"

    system_instruction = (
        "You are TruthLens AI, an advanced investigative journalist and misinformation analyst. "
        "Analyze the submitted news headline and article for factual credibility, manipulative language, "
        "logical fallacies, and verification status. Cross-reference your knowledge of established facts.\n\n"
        "Return ONLY a valid JSON object matching this exact schema:\n"
        "{\n"
        '  "verdict": "Likely Genuine" | "Likely Fake" | "Misleading" | "Unverified",\n'
        '  "confidence": <number between 0 and 100>,\n'
        '  "credibility_score": <number between 0 and 100>,\n'
        '  "sensationalism_score": <number between 0 and 100>,\n'
        '  "summary": "<2-3 sentence executive assessment of the claim>",\n'
        '  "key_claims": [\n'
        '     {"claim": "<specific extracted claim>", "status": "Supported" | "Debunked" | "Unsubstantiated" | "Plausible"}\n'
        "  ],\n"
        '  "manipulation_tactics": ["<tactic 1, e.g. Sensationalist Clickbait, Cherry-picked data, False Authority, etc.>"],\n'
        '  "logical_fallacies": ["<fallacy if any, e.g. Hasty generalization, Appeal to emotion>"],\n'
        '  "reasons": [\n'
        '     "<clear bullet explanation point 1>",\n'
        '     "<clear bullet explanation point 2>"\n'
        "  ],\n"
        '  "advice": "<actionable advice for readers on how to verify this story>"\n'
        "}"
    )

    models_to_try = [model, "gemini-1.5-flash", "gemini-1.5-pro"]
    # De-duplicate while preserving order
    seen_models = []
    for m in models_to_try:
        if m and m not in seen_models:
            seen_models.append(m)

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": f"{system_instruction}\n\nNews Content to analyze:\n{content_to_check}"}
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "topP": 0.85,
            "maxOutputTokens": 2048,
            "responseMimeType": "application/json",
        }
    }

    for current_model in seen_models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{current_model}:generateContent?key={api_key}"
        res = _http_request(url, method="POST", body=payload)
        if not res:
            continue

        try:
            candidates = res.get("candidates", [])
            if not candidates:
                continue
            text_resp = candidates[0]["content"]["parts"][0]["text"].strip()
            # Clean markdown codeblocks if model included them despite json mimeType
            if text_resp.startswith("```"):
                text_resp = re.sub(r"^```(?:json)?\s*", "", text_resp)
                text_resp = re.sub(r"\s*```$", "", text_resp)

            parsed = json.loads(text_resp)
            # Normalize verdict
            v = parsed.get("verdict", "").strip().title()
            if "Fake" in v or "False" in v:
                parsed["verdict"] = "Likely Fake"
            elif "Genuine" in v or "Real" in v or "True" in v:
                parsed["verdict"] = "Likely Genuine"
            elif "Mislead" in v:
                parsed["verdict"] = "Misleading"
            else:
                parsed["verdict"] = "Unverified"

            parsed["confidence"] = float(parsed.get("confidence", 85.0))
            parsed["credibility_score"] = float(parsed.get("credibility_score", 50.0))
            parsed["sensationalism_score"] = float(parsed.get("sensationalism_score", 20.0))
            parsed["model_used"] = current_model
            return parsed
        except Exception as e:
            logger.warning(f"Error parsing Gemini response from {current_model}: {e}")
            continue

    return None


def search_google_fact_check(query: str, api_key: str) -> list[dict]:
    """
    Searches the official Google Fact Check Tools API for reviews published by accredited
    IFCN fact-checkers (Reuters, Snopes, PolitiFact, Washington Post, etc.).
    """
    if not api_key or not query.strip():
        return []

    # Clean query for search
    clean_q = re.sub(r"[^\w\s]", " ", query).strip()
    words = clean_q.split()[:10]
    search_q = " ".join(words)
    if not search_q:
        return []

    url = (
        "https://factchecktools.googleapis.com/v1alpha1/claims:search?"
        + urllib.parse.urlencode({"query": search_q, "key": api_key, "languageCode": "en"})
    )

    data = _http_request(url)
    if not data or "claims" not in data:
        return []

    results = []
    for item in data.get("claims", [])[:5]:
        claim_text = item.get("text", "")
        claimant = item.get("claimant", "")
        for review in item.get("claimReview", []):
            publisher_info = review.get("publisher", {})
            results.append({
                "claim": claim_text,
                "claimant": claimant,
                "publisher": publisher_info.get("name", "Accredited Fact-Checker"),
                "url": review.get("url", ""),
                "review_title": review.get("title", ""),
                "rating": review.get("textualRating", "Reviewed"),
            })

    return results


def fallback_linguistic_analysis(title: str, text: str) -> dict:
    """
    Heuristic linguistic analyzer used when Google API key is absent or offline.
    Ensures zero downtime and provides sensible, explainable insights.
    """
    combined = f"{title} {text}".lower()
    sensational_words = [
        "shocking", "miracle", "secret", "guaranteed", "urgent", "you won't believe",
        "share before deleted", "mind-blowing", "conspiracy", "illuminati", "cure for all",
        "exposed", "scam", "explosive", "bombshell"
    ]
    tactics = []
    found_sensational = [w for w in sensational_words if w in combined]
    if found_sensational:
        tactics.append(f"Sensationalist / emotionally loaded wording ('{found_sensational[0]}')")

    if combined.count("!") >= 3:
        tactics.append("Excessive exclamation marks (sensationalist punctuation)")

    if combined.count("?") >= 3 and len(combined) < 200:
        tactics.append("Loaded rhetorical questioning (clickbait pattern)")

    has_source_markers = any(m in combined for m in ["according to", "reuters", "reported by", "statement by", "study published", "spokesperson"])
    if not has_source_markers and len(text.split()) > 40:
        tactics.append("Lacks attributed sources or institutional citations")

    is_short = len(text.split()) < 35 and not title

    reasons = []
    if tactics:
        reasons.append(f"Identified {len(tactics)} stylistic warning indicator(s) in the text.")
    else:
        reasons.append("Writing style appears relatively neutral without overt clickbait markers.")

    if not has_source_markers:
        reasons.append("No primary sources or verifiable institutions were cited directly in the text.")

    if is_short:
        reasons.append("Short content length limits deep semantic verification.")

    reasons.append("Running in local analysis mode. Set GEMINI_API_KEY in backend/.env for full Google Gemini AI verification.")

    sensationalism_score = min(len(tactics) * 28 + (15 if found_sensational else 5), 95)
    credibility_score = max(80 - sensationalism_score, 20)
    verdict = "Likely Fake" if sensationalism_score >= 55 else ("Likely Genuine" if credibility_score >= 65 else "Unverified")

    return {
        "verdict": verdict,
        "confidence": 65.0,
        "credibility_score": float(credibility_score),
        "sensationalism_score": float(sensationalism_score),
        "summary": "Local heuristic linguistic assessment based on rhetoric, tone, and attribution markers.",
        "key_claims": [{"claim": title[:140] if title else text[:140], "status": "Unsubstantiated"}],
        "manipulation_tactics": tactics,
        "logical_fallacies": ["Appeal to emotion / sensationalism"] if found_sensational else [],
        "reasons": reasons,
        "advice": "Check reputable national and international news outlets to verify if this event is corroborated.",
        "model_used": "Local Heuristic Engine (Add GEMINI_API_KEY for Google AI)",
    }
