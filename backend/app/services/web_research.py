"""Pesquisa automática de conhecimento médico aberto.

Consulta em paralelo a Wikipedia em Português e a Europe PMC (PubMed) para
encontrar contexto científico quando a Biblioteca local do CRIZA não tem
material suficiente sobre o tema perguntado.

Sem chaves de API e sem dependências pesadas: apenas ``httpx``.
"""
from __future__ import annotations

import asyncio
import html
import re
import time
from typing import Any

import httpx


WIKIPEDIA_API = "https://pt.wikipedia.org/w/api.php"
EUROPEPMC_API = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"
USER_AGENT = "CRIZA/0.1 (medical study assistant; contact: criza.local)"
CACHE_TTL_SECONDS = 600
MAX_CACHE_ENTRIES = 64

_CACHE: dict[str, tuple[float, list[dict]]] = {}
_TAG_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"\s+")


def _clean(value: Any, limit: int = 900) -> str:
    text = html.unescape(str(value or ""))
    text = _TAG_RE.sub(" ", text)
    text = _SPACE_RE.sub(" ", text).strip()
    if len(text) > limit:
        text = text[:limit].rstrip() + "…"
    return text


def _cache_get(key: str) -> list[dict] | None:
    cached = _CACHE.get(key)
    if not cached:
        return None
    timestamp, value = cached
    if time.time() - timestamp > CACHE_TTL_SECONDS:
        _CACHE.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: list[dict]) -> None:
    if len(_CACHE) >= MAX_CACHE_ENTRIES:
        oldest = min(_CACHE, key=lambda item: _CACHE[item][0])
        _CACHE.pop(oldest, None)
    _CACHE[key] = (time.time(), value)


async def _search_wikipedia(client: httpx.AsyncClient, query: str, limit: int) -> list[dict]:
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrlimit": str(max(1, min(limit, 3))),
        "prop": "extracts|info",
        "exintro": "1",
        "explaintext": "1",
        "inprop": "url",
        "format": "json",
        "utf8": "1",
    }
    response = await client.get(WIKIPEDIA_API, params=params)
    response.raise_for_status()
    pages = response.json().get("query", {}).get("pages", {}) or {}
    ordered = sorted(pages.values(), key=lambda page: page.get("index", 99))
    results = []
    for page in ordered:
        extract = _clean(page.get("extract"), limit=1100)
        title = _clean(page.get("title"), limit=160)
        if not title or not extract:
            continue
        results.append({
            "origin": "web",
            "source": "Wikipedia PT",
            "title": title,
            "text": extract,
            "url": page.get("fullurl") or f"https://pt.wikipedia.org/wiki/{title.replace(' ', '_')}",
            "citation": f"Wikipedia PT — {title}",
        })
    return results


async def _search_europe_pmc(client: httpx.AsyncClient, query: str, limit: int) -> list[dict]:
    params = {
        "query": query,
        "format": "json",
        "pageSize": str(max(1, min(limit, 4))),
        "resultType": "core",
        "sort": "P_PDATE_D desc",
    }
    response = await client.get(EUROPEPMC_API, params=params)
    response.raise_for_status()
    articles = response.json().get("resultList", {}).get("result", []) or []
    results = []
    for article in articles:
        title = _clean(article.get("title"), limit=220)
        if not title:
            continue
        abstract = _clean(article.get("abstractText"), limit=1000)
        if not abstract:
            abstract = _clean(article.get("pubTypeList", {}).get("pubType", ""), limit=300)
        if not abstract:
            continue
        year = _clean(article.get("pubYear"), limit=10)
        journal = _clean(article.get("journalTitle"), limit=120)
        pmid = _clean(article.get("pmid"), limit=20)
        pmcid = _clean(article.get("pmcid"), limit=30)
        doi = _clean(article.get("doi"), limit=120)
        if pmid:
            url = f"https://europepmc.org/article/MED/{pmid}"
        elif pmcid:
            url = f"https://europepmc.org/article/PMC/{pmcid}"
        elif doi:
            url = f"https://doi.org/{doi}"
        else:
            url = str(httpx.URL("https://europepmc.org/search", params={"query": title}))
        label = f"{title} ({year})" if year else title
        citation = f"Europe PMC — {label}"
        if journal:
            citation += f", {journal}"
        results.append({
            "origin": "web",
            "source": "Europe PMC",
            "title": title,
            "text": abstract,
            "url": url,
            "citation": citation,
        })
    return results


async def search(query: str, limit: int = 5) -> list[dict]:
    """Pesquisa Wikipedia PT e Europe PMC em paralelo.

    Devolve uma lista normalizada de resultados. Nunca levanta excepções:
    se uma fonte falhar, usa os resultados da outra.
    """
    normalized = _SPACE_RE.sub(" ", str(query or "")).strip()
    if not normalized:
        return []

    cache_key = normalized.lower()
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached[:limit]

    timeout = httpx.Timeout(12.0, connect=5.0)
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    async with httpx.AsyncClient(timeout=timeout, headers=headers, follow_redirects=True) as client:
        wikipedia_task = asyncio.create_task(_search_wikipedia(client, normalized, limit))
        europepmc_task = asyncio.create_task(_search_europe_pmc(client, normalized, limit))
        gathered = await asyncio.gather(wikipedia_task, europepmc_task, return_exceptions=True)

    results: list[dict] = []
    for item in gathered:
        if isinstance(item, list):
            results.extend(item)

    seen: set[str] = set()
    unique: list[dict] = []
    for item in results:
        key = (item.get("citation") or item.get("title") or "").lower()
        if not key or key in seen:
            continue
        seen.add(key)
        unique.append(item)

    unique = unique[: max(1, min(limit, 8))]
    _cache_set(cache_key, unique)
    return unique


def format_context(results: list[dict]) -> str:
    return "\n".join(
        f"[{item.get('citation', item.get('title', 'Fonte'))}] ({item.get('source', 'Internet')}): {item.get('text', '')}"
        for item in results
        if item.get("text")
    )


def citations(results: list[dict]) -> list[str]:
    seen: set[str] = set()
    values: list[str] = []
    for item in results:
        citation = item.get("citation") or item.get("title")
        if not citation or citation in seen:
            continue
        seen.add(citation)
        values.append(citation)
    return values
