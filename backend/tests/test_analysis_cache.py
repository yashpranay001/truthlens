import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Analysis, User
from app.routes import analysis
from app.schemas import AnalyzeRequest


class AnalysisCacheTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session = sessionmaker(bind=self.engine)()
        self.user = User(id=1, email="test@example.com", password_hash="unused")
        self.session.add(self.user)
        self.session.commit()

    def tearDown(self):
        self.session.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def test_repeat_request_returns_saved_result_without_search(self):
        payload = AnalyzeRequest(title="A headline long enough to verify")
        verification_result = {
            "status": "verified",
            "verdict": "Likely Genuine",
            "message": "Coverage found",
            "sources": [],
        }
        gemini_result = {
            "verdict": "Likely Genuine",
            "confidence": 90,
            "reasons": ["Supported by evidence"],
        }

        with (
            patch.object(analysis, "verify", return_value=verification_result) as verify,
            patch.object(analysis, "predict", return_value=("Likely Genuine", 0.9)),
            patch.object(analysis, "extract_true_news_keywords", return_value=[]),
            patch.object(analysis.settings, "enable_google_factcheck", False),
            patch.object(analysis.settings, "enable_gemini", False),
            patch.object(analysis, "fallback_linguistic_analysis", return_value=gemini_result),
        ):
            first = analysis.analyze(payload, self.session, self.user)
            repeated = analysis.analyze(
                AnalyzeRequest(title="  A HEADLINE   LONG enough to verify "),
                self.session,
                self.user,
            )

        self.assertFalse(first["cached"])
        self.assertTrue(repeated["cached"])
        self.assertEqual(repeated["verification"]["status"], "verified")
        verify.assert_called_once()
        self.assertEqual(self.session.query(Analysis).count(), 1)

    def test_legacy_saved_analysis_is_reused(self):
        self.session.add(Analysis(
            user_id=self.user.id,
            title="A headline long enough to verify",
            article_text="",
            prediction="Likely Genuine",
            confidence=91,
            word_count=6,
        ))
        self.session.commit()

        with patch.object(analysis, "verify", side_effect=AssertionError("search should not run")):
            result = analysis.analyze(
                AnalyzeRequest(title="A headline long enough to verify"),
                self.session,
                self.user,
            )

        self.assertTrue(result["cached"])
        self.assertEqual(result["prediction"], "Likely Genuine")
        self.assertEqual(result["engine_used"], "saved_analysis")

    def test_saved_results_are_private_to_each_user(self):
        self.session.add(User(id=2, email="other@example.com", password_hash="unused"))
        self.session.add(Analysis(
            user_id=self.user.id,
            title="A headline long enough to verify",
            article_text="",
            prediction="Likely Genuine",
            confidence=91,
            word_count=6,
            request_hash=analysis._request_hash("A headline long enough to verify", ""),
        ))
        self.session.commit()

        self.assertIsNone(analysis._find_saved_analysis(
            self.session,
            2,
            analysis._request_hash("A headline long enough to verify", ""),
        ))


if __name__ == "__main__":
    unittest.main()
