from pydantic import BaseModel, EmailStr, Field, model_validator


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserProfile(BaseModel):
    id: int
    email: EmailStr


class AnalyzeRequest(BaseModel):
    title: str = Field(default="", max_length=500)
    article_text: str = Field(default="", max_length=50000)
    verify_online: bool = True

    @model_validator(mode="after")
    def need_some_text(self):
        if len(self.title.strip()) < 10 and len(self.article_text.strip()) < 20:
            raise ValueError("Enter a headline (10+ characters) or article text (20+ characters).")
        return self


class SourceLink(BaseModel):
    title: str
    link: str
    source: str = ""
    published: str = ""
    score: float = 0.0


class Verification(BaseModel):
    status: str            # verified | partial | not_found | unavailable
    verdict: str
    message: str
    claim: str = ""
    google_url: str = ""
    provider: str = ""
    best_score: float = 0.0
    sources: list[SourceLink] = []


class KeyClaim(BaseModel):
    claim: str
    status: str = "Unsubstantiated"


class FactCheckItem(BaseModel):
    claim: str = ""
    claimant: str = ""
    publisher: str = ""
    url: str = ""
    review_title: str = ""
    rating: str = ""


class GeminiAnalysis(BaseModel):
    verdict: str
    confidence: float
    credibility_score: float = 50.0
    sensationalism_score: float = 0.0
    summary: str = ""
    key_claims: list[KeyClaim] = []
    manipulation_tactics: list[str] = []
    logical_fallacies: list[str] = []
    reasons: list[str] = []
    advice: str = ""
    model_used: str = ""


class AnalyzeResponse(BaseModel):
    prediction: str
    model_prediction: str
    model_confidence: float
    model_explanation: list[str]
    confidence: float
    word_count: int
    explanation: list[str]
    verification: Verification | None = None
    gemini_analysis: GeminiAnalysis | None = None
    fact_checks: list[FactCheckItem] = []
    engine_used: str = "google_gemini"
    cached: bool = False
