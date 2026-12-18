#!/usr/bin/env python3
"""Append public ORCID journal articles to an existing Pages CMS publications file."""
import argparse
import html
import json
import os
import re
import sys
import time
import unicodedata
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urlencode
from urllib.request import Request, urlopen

ORCID = "0000-0002-6919-569X"
ROOT = Path(__file__).resolve().parents[1]
PUBS = ROOT / "data/publications.json"
EXCLUSIONS = ROOT / "data/publication_exclusions.json"
DOI_RE = re.compile(r"10\.\d{4,9}/[-._;()/:a-z0-9+%]+", re.I)

def clean(value):
    return html.unescape(re.sub(r"<[^>]*>", "", str(value or ""))).strip()

def normalized(value):
    folded = "".join(c for c in unicodedata.normalize("NFKD", clean(value)).casefold() if not unicodedata.combining(c))
    return " ".join(re.findall(r"[^\W_]+", folded, re.UNICODE))

def dois(value):
    found = set()
    for d in DOI_RE.findall(unquote(str(value or ""))):
        d = d.rstrip(".,;:").lower()
        while d.endswith(")") and d.count(")") > d.count("("):
            d = d[:-1]
        found.add(d)
    return found

def title_matches(a, b):
    a, b = normalized(a), normalized(b)
    if not a or not b:
        return False
    if a == b:
        return True
    # Older imported records contain the full citation (author names and journal).
    short, long = sorted((a, b), key=len)
    return len(short) >= 20 and len(short.split()) >= 3 and f" {short} " in f" {long} "

def load_entries(path, required=True):
    if not path.exists() and not required:
        return {"entries": []}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("entries"), list):
        raise ValueError(f"Invalid data format in {path}")
    if any(not isinstance(row, dict) for row in data["entries"]):
        raise ValueError(f"Invalid item in {path}")
    return data

def request_json(url, accept="application/json", token=None, fields=None):
    headers = {"Accept": accept, "User-Agent": "OuyangLab-PublicationsSync/1.0"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    payload = None
    if fields is not None:
        payload = urlencode(fields).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    for attempt in range(3):
        try:
            with urlopen(Request(url, data=payload, headers=headers), timeout=30) as response:
                return json.load(response)
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (TimeoutError, URLError):
            if attempt == 2:
                raise
        time.sleep(2 ** (attempt + 1))
    raise RuntimeError("Request failed")

def orcid_token():
    # Anonymous reads are supported at a lower shared-IP quota. If the runner
    # needs registered access, put both credentials into GitHub Actions secrets.
    client = os.getenv("ORCID_CLIENT_ID", "").strip()
    secret = os.getenv("ORCID_CLIENT_SECRET", "").strip()
    if not client and not secret:
        return None
    if not client or not secret:
        raise ValueError("Set both ORCID_CLIENT_ID and ORCID_CLIENT_SECRET, or neither.")
    result = request_json("https://orcid.org/oauth/token", fields={
        "client_id": client, "client_secret": secret,
        "grant_type": "client_credentials", "scope": "/read-public",
    })
    return result["access_token"]

def orcid_groups():
    data = request_json(f"https://pub.orcid.org/v3.0/{ORCID}/works",
                        accept="application/vnd.orcid+json", token=orcid_token())
    groups = data.get("group")
    if not isinstance(groups, list):
        raise ValueError("ORCID returned an unexpected works response.")
    return groups

def nested_value(obj, *keys):
    for key in keys:
        if not isinstance(obj, dict):
            return ""
        obj = obj.get(key)
    return obj or ""

def article_candidates(group):
    candidates = []
    for s in group.get("work-summary", []):
        if s.get("type") != "journal-article" or s.get("visibility") not in (None, "public"):
            continue
        title = clean(nested_value(s, "title", "title", "value"))
        if not title:
            continue
        identifiers = (s.get("external-ids") or {}).get("external-id", []) or []
        ds = set()
        for x in identifiers:
            if x.get("external-id-type", "").lower() == "doi" and x.get("external-id-relationship") in (None, "self"):
                ds |= dois(x.get("external-id-value")) | dois(nested_value(x, "external-id-url", "value"))
        year = nested_value(s, "publication-date", "year", "value")
        journal = clean(nested_value(s, "journal-title", "value"))
        for d in sorted(ds):
            candidates.append({"title": title, "doi": d, "year": year, "journal": journal,
                               "priority": int(s.get("display-index") or 0)})
    return sorted(candidates, key=lambda x: (-x["priority"], x["doi"]))

def crossref_record(doi):
    contact = os.getenv("CROSSREF_MAILTO", "").strip()
    query = "?" + urlencode({"mailto": contact}) if contact else ""
    try:
        result = request_json("https://api.crossref.org/works/" + quote(doi, safe="/") + query)
    except HTTPError as e:
        if e.code == 404:
            return None
        raise
    return result["message"]

def first(values):
    return values[0] if isinstance(values, list) and values else ""

def pub_year(cr, fallback):
    for key in ("published", "published-print", "published-online", "issued"):
        dates = (cr.get(key) or {}).get("date-parts", [])
        if dates and dates[0]:
            fallback = dates[0][0]
            break
    try:
        year = int(fallback)
        if 1000 <= year <= 2100:
            return year
    except (TypeError, ValueError):
        pass
    return None

def make_publication(c, crossref):
    cr = crossref(c["doi"])
    if cr is None:
        print(f"Manual check (no Crossref metadata): {c['title']} | {c['doi']}")
        return None
    # Ignore datasets, abstracts, corrections not labeled journal articles,
    # preprints and other categories. Never invent metadata.
    if cr.get("type") != "journal-article":
        print(f"Skipped non-journal-article: {c['doi']}")
        return None
    year = pub_year(cr, c["year"])
    if not year:
        print(f"Manual check (no publication year): {c['doi']}")
        return None
    title = clean(first(cr.get("title"))) or c["title"]
    journal = clean(first(cr.get("container-title"))) or c["journal"]
    authors = []
    for author in cr.get("author", []) or []:
        name = " ".join(clean(author.get(k)) for k in ("given", "family")).strip()
        name = name or clean(author.get("name"))
        if name:
            authors.append(name)
    return {"year": year, "title": title, "authors": ", ".join(authors),
            "journal": journal, "url": "https://doi.org/" + c["doi"]}

def index_entries(entries):
    ids, titles = set(), []
    for e in entries:
        ids |= dois(e.get("url")) | dois(e.get("doi")) | dois(e.get("title"))
        titles.append(e.get("title", ""))
    return ids, titles

def excluded(candidate, exclusions):
    return any(candidate["doi"] in dois(x.get("identifier")) or
               title_matches(candidate["title"], x.get("identifier"))
               for x in exclusions)

def duplicate(candidate, known_dois, known_titles):
    return candidate["doi"] in known_dois or any(
        title_matches(candidate["title"], title) for title in known_titles)

def append_publications(existing, groups, exclusions, crossref=crossref_record):
    known_dois, known_titles = index_entries(existing)
    additions = []
    for group in groups:
        candidates = article_candidates(group)
        if not candidates:
            continue
        # Honor any matching identifier or title across grouped duplicate versions.
        if any(excluded(c, exclusions) or duplicate(c, known_dois, known_titles) for c in candidates):
            continue
        c = candidates[0]
        p = make_publication(c, crossref)
        if p is None:
            continue
        canonical = {"title": p["title"], "doi": c["doi"]}
        if excluded(canonical, exclusions) or duplicate(canonical, known_dois, known_titles):
            continue
        additions.append(p)
        known_dois.add(c["doi"])
        known_titles.append(p["title"])
        print(f"Proposed: {p['year']} | {p['title']}")
    additions.sort(key=lambda x: (-x["year"], normalized(x["title"])))
    # Append only. The website performs its own publication-year sorting.
    return additions

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Preview additions without modifying files")
    args = parser.parse_args()
    current = load_entries(PUBS)
    exclusions = load_entries(EXCLUSIONS, required=False)["entries"]
    try:
        groups = orcid_groups()
        additions = append_publications(current["entries"], groups, exclusions)
    except (HTTPError, URLError, TimeoutError) as e:
        # Do not include headers or credential values in output.
        print("Publication sync could not finish. Check ORCID/Crossref availability, rate limits, and optional secrets.", file=sys.stderr)
        print(f"Error type: {type(e).__name__}; HTTP status: {getattr(e, 'code', 'n/a')}", file=sys.stderr)
        return 1
    if additions and not args.dry_run:
        current["entries"].extend(additions)
        tmp = PUBS.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        tmp.replace(PUBS)
    print(f"{len(additions)} new journal article(s); existing records preserved.")
    return 0

if __name__ == "__main__":
    sys.exit(main())
