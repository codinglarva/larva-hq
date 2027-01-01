"""Build the morning edition from official announcements and the previous issue."""

import argparse
import calendar
import json
import re
from datetime import date, datetime, time, timedelta, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

KST = timezone(timedelta(hours=9))
OUTPUT = Path(__file__).resolve().parents[1] / "public/edition.json"
FEEDS = {
    "OpenAI": "https://openai.com/news/rss.xml",
    "Google DeepMind": "https://deepmind.google/blog/rss.xml",
    "Google AI": "https://blog.google/innovation-and-ai/technology/ai/rss/",
}


def download(url):
    request = Request(url, headers={"User-Agent": "Larva-HQ/1.0", "Cache-Control": "no-cache"})
    with urlopen(request, timeout=12) as response:
        target = urlsplit(response.url)
        if target.scheme != "https" or target.netloc != urlsplit(url).netloc:
            raise ValueError("Unexpected redirect")
        return response.read(4_000_000)


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "iframe", "object"):
            raise ValueError("Not article text")
        if tag in ("p", "br", "li"):
            self.parts.append(" ")

    @classmethod
    def extract(cls, html):
        parser = cls()
        parser.feed(html or "")
        parser.close()
        return " ".join("".join(parser.parts).split())


def valid_article(article, issue_day):
    source = article["source"]
    link = urlsplit(article["url"])
    return (
        source in FEEDS
        and link.netloc == urlsplit(FEEDS[source]).netloc
        and re.fullmatch(r"https://[a-z.]+/[a-zA-Z0-9/_-]+", article["url"])
        and article["topic"] in ("ai", "animation", "security")
        and date.fromisoformat(article["date"]).isoformat() == article["date"]
        and article["date"] <= issue_day
        and 0 < len(article["title"].strip()) <= 160
        and 0 < len(article["summary"].strip()) <= 500
        and not re.search(r"[<>]", article["title"] + article["summary"])
    )


class OpenGraph(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}

    def handle_starttag(self, tag, attrs):
        if tag == "meta":
            fields = dict(attrs)
            if fields.get("property") and fields.get("content"):
                self.meta[fields["property"]] = fields["content"]


def korean_copy(article, fetch=download):
    """공식 한국어판이 같은 글임을 확인하거나 정형화된 월간 문구가 일치할 때만 바꾼다."""
    if article["source"] == "Google AI":
        monthly = re.fullmatch(r"The latest AI news we announced in ([A-Za-z]+) (\d{4})", article["title"])
        if monthly and monthly[1] in calendar.month_name:
            month = list(calendar.month_name).index(monthly[1])
            if article["summary"].rstrip(".") == f"Here are Google’s latest AI updates from {monthly[1]} {monthly[2]}":
                return dict(article, title=f"구글의 {month}월 AI 소식, 한자리에 모았다",
                            summary=f"구글이 {monthly[2]}년 {month}월에 발표한 AI 업데이트를 한 편에 정리했다.")

    if article["url"].startswith("https://openai.com/index/"):
        localized = "https://openai.com/ko-KR" + urlsplit(article["url"]).path.rstrip("/") + "/"
        try:
            page = OpenGraph()
            page.feed(fetch(localized).split(b"</head>", 1)[0].decode("utf-8"))
            meta = page.meta
            if meta.get("og:url", "").rstrip("/") != localized.rstrip("/"):
                return article
            title = meta.get("og:title", "").removesuffix(" | OpenAI").strip()
            summary = meta.get("og:description", "").strip()
            copy = dict(article, title=title, summary=summary)

            def numbers(story):
                return set(re.findall(r"\d+(?:[.,]\d+)*%?", story["title"] + " " + story["summary"]))

            if (re.search(r"[가-힣]", summary) and valid_article(copy, article["date"])
                    and numbers(copy) <= numbers(article)):
                return copy
        except (OSError, HTTPException, ValueError):
            pass  # 공식 한국어판이 없거나 수신에 실패하면 RSS 원문을 쓴다.
    return article


def parse_feed(source, data, start, end):
    for item in ET.fromstring(data).findall("./channel/item"):
        try:
            published = parsedate_to_datetime(item.findtext("pubDate") or "")
            if not start < published <= end:
                continue
            # 날짜·본문이 불완전한 기사는 생략한다. 번역을 추정하거나 문장을 자르지 않는다.
            title = PlainText.extract(item.findtext("title"))
            summary = PlainText.extract(item.findtext("description"))
            url = urlsplit(item.findtext("link") or "")._replace(query="", fragment="").geturl()
            topic = "ai"
            if re.search(r"\banimat(?:ing|ions?|ed)\b", title, re.I):
                topic = "animation"
            elif re.search(r"\b(?:security|cyber|cybersecurity)\b", title, re.I):
                topic = "security"
            article = dict(title=title, summary=summary, source=source,
                           date=published.date().isoformat(), url=url, topic=topic)
            if valid_article(article, end.date().isoformat()):
                yield published, article
        except (ValueError, TypeError, OverflowError):
            continue


def same_story(a, b):
    if a["url"].rstrip("/") == b["url"].rstrip("/"):
        return True

    def terms(story):
        return set(re.findall(r"\w+", story["title"].casefold())) - {
            "the", "in", "a", "and", "to", "for", "of", "our", "new", "introducing",
        }

    left, right = terms(a), terms(b)
    common = len(left & right)
    return left == right or (common >= 3 and common >= 0.75 * max(len(left), len(right)))


def new_edition(previous, now, fetch=download):
    # 실행 지연·재배포와 관계없이 매 호의 마감은 한국 시각 오전 8시다.
    today = now.astimezone(KST).date()
    start = datetime.combine(date.fromisoformat(previous["date"]), time(8), KST)
    end = datetime.combine(today, time(8), KST)
    if now < end or end <= start:
        return previous

    stories = []
    for source, url in FEEDS.items():
        try:
            stories.extend(parse_feed(source, fetch(url), start, end))
        except (OSError, HTTPException, ET.ParseError, ValueError, LookupError) as error:
            print(f"::warning::{source} RSS unavailable ({type(error).__name__})")

    # 최신 기사를 1면에, 다른 기관의 소식을 단신에 우선 배치한다.
    articles = []
    stories.sort(key=lambda pair: pair[0], reverse=True)
    for _, story in stories:
        if any(same_story(story, old) for old in previous["articles"] + articles):
            continue
        articles.append(story)
    if not articles:
        return previous
    first = {}
    for article in articles:
        first.setdefault(article["source"], article)
    briefs = [article for article in articles if article != first[article["source"]]]
    return {"date": today.isoformat(), "articles": (list(first.values()) + briefs)[:3]}


def previous_edition(seed, pages_url, fetch=download):
    if not pages_url:
        return seed
    try:
        public = json.loads(fetch(pages_url.rstrip("/") + "/edition.json"))
    except HTTPError as error:
        if error.code == 404:  # 최초 배포
            return seed
        raise
    # 이미 더 최근 호가 있을 수 있다. 읽을 수 없다면 배포를 중단해 기존 지면을 보존한다.
    if (date.fromisoformat(public["date"]).isoformat() != public["date"]
            or not 1 <= len(public["articles"]) <= 3
            or not all(valid_article(a, public["date"]) for a in public["articles"])):
        raise ValueError("Invalid deployed edition")
    return public if public["date"] > seed["date"] else seed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages-url", help="Base URL of the deployed GitHub Pages site")
    args = parser.parse_args()
    previous = previous_edition(json.loads(OUTPUT.read_text(encoding="utf-8")), args.pages_url)
    issue = new_edition(previous, datetime.now(KST))
    if issue["date"] != previous["date"]:
        issue["articles"] = [korean_copy(article) for article in issue["articles"]]
    OUTPUT.write_text(json.dumps(issue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"애벌레일보 {issue['date']} · 기사 {len(issue['articles'])}건")
