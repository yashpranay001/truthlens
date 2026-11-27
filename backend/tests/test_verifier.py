import unittest
from unittest.mock import patch

from app.services import verifier


class VerifyTests(unittest.TestCase):
    def setUp(self):
        verifier._cache.clear()

    def test_searches_headline_and_article_opening(self):
        article_opening = "A coastal city recorded its hottest January day after a new heat record."
        result = {
            "title": "Coastal city records January heat record",
            "link": "https://example.com/heat-record",
            "source": "Example News",
            "published": "",
            "snippet": "",
        }

        with patch.object(verifier, "_search", return_value=[result]) as search:
            checked = verifier.verify(
                "Local council approves a new public park",
                article_opening,
            )

        self.assertIn(article_opening, [call.args[0] for call in search.call_args_list])
        self.assertEqual(checked["status"], "verified")

    def test_no_similar_results_is_not_found(self):
        with patch.object(verifier, "_search", return_value=[]):
            checked = verifier.verify(
                "The city council approves a new public park",
                "",
            )

        self.assertEqual(checked["status"], "not_found")

    def test_search_failure_is_unavailable_not_not_found(self):
        with patch.object(verifier, "_search", side_effect=OSError("network unavailable")):
            checked = verifier.verify(
                "The city council approves a new public park",
                "",
            )

        self.assertEqual(checked["status"], "unavailable")

    def test_matching_articles_include_distinct_publishers(self):
        claim = "Coastal city records historic January heat"
        results = [
            {
                "title": claim,
                "link": "https://first.example/news/1",
                "source": "First News",
                "published": "",
                "snippet": "",
            },
            {
                "title": claim,
                "link": "https://first.example/news/2",
                "source": "First News",
                "published": "",
                "snippet": "",
            },
            {
                "title": claim,
                "link": "https://second.example/news/1",
                "source": "Second News",
                "published": "",
                "snippet": "",
            },
        ]

        with patch.object(verifier, "_search", return_value=results):
            checked = verifier.verify(claim, "")

        self.assertEqual(checked["status"], "verified")
        self.assertEqual(
            [source["source"] for source in checked["sources"]],
            ["First News", "Second News"],
        )

    def test_google_status_drives_binary_verdict(self):
        self.assertEqual(verifier.prediction_for_status("verified"), "Likely Genuine")
        self.assertEqual(verifier.prediction_for_status("partial"), "Likely Genuine")
        self.assertEqual(verifier.prediction_for_status("not_found"), "Likely Fake")
        self.assertEqual(verifier.prediction_for_status("unavailable"), "Unverified")

    def test_source_result_aligns_displayed_model_verdict(self):
        self.assertEqual(
            verifier.align_model_prediction("Likely Fake", "verified"),
            "Likely Genuine",
        )
        self.assertEqual(
            verifier.align_model_prediction("Likely Genuine", "not_found"),
            "Likely Fake",
        )
        self.assertEqual(
            verifier.align_model_prediction("Likely Fake", "unavailable"),
            "Likely Fake",
        )
        self.assertEqual(
            verifier.align_model_prediction("Likely Fake", None),
            "Likely Fake",
        )

    def test_custom_search_failure_falls_back_to_google_news(self):
        news_results = [{"title": "Artemis program update", "link": "https://example.com"}]
        with (
            patch.object(verifier.settings, "search_provider", "google_cse"),
            patch.object(verifier.settings, "google_cse_key", "configured"),
            patch.object(verifier.settings, "google_cse_cx", "configured"),
            patch.object(verifier, "_google_cse", side_effect=OSError("Unauthorized")),
            patch.object(verifier, "_google_news_rss", return_value=news_results) as news_search,
        ):
            results = verifier._search("NASA Artemis")

        self.assertEqual(results, news_results)
        news_search.assert_called_once_with("NASA Artemis")


if __name__ == "__main__":
    unittest.main()
