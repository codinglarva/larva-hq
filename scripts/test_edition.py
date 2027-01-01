import json
from contextlib import redirect_stdout
from datetime import datetime, timedelta
from io import StringIO
from unittest import TestCase
from unittest.mock import Mock
from urllib.error import HTTPError
from xml.sax.saxutils import escape

from edition import FEEDS, KST, OUTPUT, korean_copy, new_edition, previous_edition, valid_article

CUTOFF = datetime(2027, 1, 2, 8, tzinfo=KST)
PREVIOUS = {"date": "2027-01-01", "articles": [
    {"date": "2026-12-31", "source": "OpenAI", "topic": "ai", "title": "Previous",
     "summary": "From last year", "url": "https://openai.com/index/previous"},
]}


def item(title, slug, when="Fri, 01 Jan 2027 22:00:00 GMT", summary="Official summary"):
    url = slug if "://" in slug else "https://openai.com/index/" + slug
    return (f"<item><title>{escape(title)}</title><link>{escape(url)}</link>"
            f"<description>{escape(summary)}</description><pubDate>{when}</pubDate></item>")


def rss(*items):
    return ("<rss><channel>" + "".join(items) + "</channel></rss>").encode()


class EditionTests(TestCase):
    def test_invalid_xml_encoding_only_skips_broken_source(self):
        feeds = {
            FEEDS["OpenAI"]: b'<?xml version="1.0" encoding="unknown-charset"?><rss/>',
            FEEDS["Google AI"]: rss(item("A good story", "https://blog.google/ai/story/")),
            FEEDS["Google DeepMind"]: rss(),
        }
        with redirect_stdout(StringIO()):
            issue = new_edition(PREVIOUS, CUTOFF, feeds.__getitem__)
        self.assertEqual([a["source"] for a in issue["articles"]], ["Google AI"])

    def test_seed(self):
        seed = json.loads(OUTPUT.read_text(encoding="utf-8"))
        self.assertTrue(1 <= len(seed["articles"]) <= 3)
        for a in seed["articles"]:
            self.assertTrue(valid_article(a, seed["date"]))

    def test_kst_deadline_and_original_source_day(self):
        feeds = {
            FEEDS["OpenAI"]: rss(
                item("Yesterday", "old", "Thu, 31 Dec 2026 23:00:00 GMT"),
                item("After deadline", "later", "Fri, 01 Jan 2027 23:00:01 GMT"),
                item("At deadline", "now", "Fri, 01 Jan 2027 23:00:00 GMT"),
                item("More from same source", "other", "Fri, 01 Jan 2027 22:50:00 GMT"),
            ),
            FEEDS["Google AI"]: rss(item("Google article", "https://blog.google/products/test/")),
            FEEDS["Google DeepMind"]: rss(item("Security", "https://deepmind.google/blog/test/")),
        }
        fetch = Mock(side_effect=feeds.__getitem__)
        self.assertIs(new_edition(PREVIOUS, CUTOFF - timedelta(seconds=1), fetch), PREVIOUS)
        fetch.assert_not_called()
        issue = new_edition(PREVIOUS, CUTOFF + timedelta(hours=2), fetch)
        self.assertEqual(issue["date"], "2027-01-02")
        self.assertEqual([a["source"] for a in issue["articles"]], list(FEEDS))
        self.assertEqual(issue["articles"][0]["title"], "At deadline")
        self.assertEqual(issue["articles"][0]["date"], "2027-01-01")
        self.assertEqual(issue["articles"][1]["topic"], "security")
        self.assertIs(new_edition(issue, CUTOFF + timedelta(hours=3), fetch), issue)
        self.assertEqual(fetch.call_count, 3)

    def test_keep_plain_text_and_suppress_repeated_stories(self):
        xml = rss(
            item("Old issue", "previous/?ref=one"),
            item("AI for animating worlds", "news?ref=two#fragment",
                 summary='<p>A &amp; B</p><img src="https://example.org/img"><p><b>More</b>.</p>'),
            item("Reprint", "news/"),
            item("Animating worlds and AI", "other"),
            item("Another original", "two"),
            item("Another", "three"),
            item("Extra", "four"),
        )
        issue = new_edition(PREVIOUS, CUTOFF, lambda url: xml)
        self.assertEqual([a["title"] for a in issue["articles"]],
                         ["AI for animating worlds", "Another original", "Another"])
        lead = issue["articles"][0]
        self.assertEqual(lead["summary"], "A & B More.")
        self.assertEqual(lead["topic"], "animation")
        self.assertEqual(lead["url"], "https://openai.com/index/news")

    def test_publish_only_verified_items(self):
        xml = rss(
            item("No date", "empty", ""),
            item("No timezone", "bad", "Fri, 01 Jan 2027 22:00:00"),
            item("Bad date", "bad", "Fri, 32 Jan 2027 22:00:00 GMT"),
            item("No summary", "empty", summary=""),
            item("HTML", "script", summary="<script>bad()</script>"),
            item("Fake", "https://openai.com.example.org/path"),
            item("Insecure", "http://openai.com/path"),
            item("Other source", "https://deepmind.google/blog/other"),
            item("Only good article", "good"),
        )
        issue = new_edition(PREVIOUS, CUTOFF, lambda url: xml if url == FEEDS["OpenAI"] else rss())
        self.assertEqual([a["title"] for a in issue["articles"]], ["Only good article"])

    def test_no_new_stories_or_failed_collection_preserves_last_date(self):
        self.assertIs(new_edition(PREVIOUS, CUTOFF, lambda url: rss()), PREVIOUS)
        unavailable = Mock(side_effect=[TimeoutError(), b"broken XML", rss()])
        with redirect_stdout(StringIO()) as log:
            self.assertIs(new_edition(PREVIOUS, CUTOFF, unavailable), PREVIOUS)
        self.assertIn("OpenAI RSS unavailable", log.getvalue())

    def test_official_korean_metadata_requires_matching_article_and_numbers(self):
        source = PREVIOUS["articles"][0]
        url = "https://openai.com/ko-KR/index/previous/"
        head = (f'<meta property="og:url" content="{url}">'
                '<meta property="og:title" content="지난 소식 | OpenAI">'
                '<meta property="og:description" content="작년 소식입니다.">')
        fetch = Mock(return_value=head.encode())
        article = korean_copy(source, fetch)
        fetch.assert_called_once_with(url)
        self.assertEqual(article["title"], "지난 소식")
        self.assertEqual(article["summary"], "작년 소식입니다.")
        for other in [head.replace(url, "https://openai.com/"), head.replace("작년", "99개"), ""]:
            self.assertIs(korean_copy(source, lambda url: other.encode()), source)
        self.assertIs(korean_copy(source, Mock(side_effect=TimeoutError())), source)

    def test_preserve_google_recap_month_and_year(self):
        source = dict(source="Google AI", url="https://blog.google/ai/recap/",
                      title="The latest AI news we announced in December 2026",
                      summary="Here are Google’s latest AI updates from December 2026")
        self.assertIn("2026년 12월", korean_copy(source)["summary"])
        source["summary"] = "Different content"
        self.assertIs(korean_copy(source), source)

    def test_restore_last_deployment_and_refuse_unverified_rollback(self):
        pages = "https://example.github.io/project/"
        initial = Mock(side_effect=HTTPError(pages, 404, "No edition yet", {}, None))
        self.assertIs(previous_edition(PREVIOUS, pages, initial), PREVIOUS)
        initial.assert_called_once_with(pages + "edition.json")
        recent = dict(PREVIOUS, date="2027-01-02")
        self.assertEqual(previous_edition(PREVIOUS, pages, lambda url: json.dumps(recent)), recent)
        with self.assertRaises(ValueError):
            previous_edition(PREVIOUS, pages, lambda url: '{"date":"2027-01-02","articles":[]}')
        with self.assertRaises(TimeoutError):
            previous_edition(PREVIOUS, pages, Mock(side_effect=TimeoutError()))
