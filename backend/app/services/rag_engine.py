from __future__ import annotations

import json
import math
import re
import uuid
from pathlib import Path

import httpx
from pypdf import PdfReader

from app.core.config import settings


KNOWLEDGE_DIR = Path(__file__).resolve().parents[2] / "storage" / "knowledge"
DEFAULT_GEMINI_EMBED_MODEL = "gemini-embedding-001"
KNOWLEDGE_DIR.mkdir(parents=True, exist_ok=True)
DOCUMENTS_FILE = KNOWLEDGE_DIR / "documents.json"

MEDICAL_TERMS = {
    "anatomia": 2.0, "anatomia": 2.0, "coração": 2.0, "cardiovascular": 2.0,
    "fisiologia": 2.0, "coracao": 2.0, "pulmão": 1.8, "liver": 1.5,
    "cérebro": 1.8, "farmacologia": 1.8, "clínica": 1.5, "sintoma": 1.5,
    "diagnóstico": 1.8, "investigação": 1.2, "ensaio": 1.2, "débito": 1.5,
}


def load_documents() -> list[dict]:
    if not DOCUMENTS_FILE.exists():
        return []
    try:
        data = json.loads(DOCUMENTS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def save_documents(documents: list[dict]) -> None:
    DOCUMENTS_FILE.write_text(json.dumps(documents, ensure_ascii=False, indent=2), encoding="utf-8")


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 150) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    if not normalized:
        return []
    chunks = []
    start = 0
    while start < len(normalized):
        end = min(start + chunk_size, len(normalized))
        chunk = normalized[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(normalized):
            break
        start = end - overlap
    return chunks


def extract_text(filename: str, content: bytes, mime_type: str | None = None) -> list[tuple[int | None, str]]:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        temporary = KNOWLEDGE_DIR / f"{uuid.uuid4()}.pdf"
        temporary.write_bytes(content)
        try:
            reader = PdfReader(str(temporary))
            pages = []
            for page_number, page in enumerate(reader.pages, start=1):
                text = page.extract_text() or ""
                if text.strip():
                    pages.append((page_number, text))
            return pages
        finally:
            temporary.unlink(missing_ok=True)
    if suffix in {".txt", ".md"}:
        return [(None, content.decode("utf-8", errors="replace"))]
    raise ValueError("Formato não suportado. Utilize PDF, TXT ou MD.")


async def generate_embedding(text: str) -> list[float] | None:
    if not settings.gemini_api_key:
        return None
    configured = (settings.gemini_embed_model or DEFAULT_GEMINI_EMBED_MODEL).strip()
    candidates = list(dict.fromkeys([configured, DEFAULT_GEMINI_EMBED_MODEL, "gemini-embedding-2"]))
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            for model in candidates:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:embedContent"
                payload = {
                    "model": f"models/{model}",
                    "content": {"parts": [{"text": text[:4000]}]},
                    "outputDimensionality": 768,
                }
                try:
                    response = await client.post(
                        url, params={"key": settings.gemini_api_key}, json=payload
                    )
                except httpx.HTTPError:
                    continue
                # 404 = modelo retirado; 429/5xx = indisponível agora.
                if response.status_code in {404, 429, 500, 502, 503, 504}:
                    continue
                response.raise_for_status()
                values = response.json().get("embedding", {}).get("values")
                if isinstance(values, list):
                    return values
    except Exception:
        return None
    return None


def term_embedding(text: str, size: int = 768) -> list[float]:
    vector = [0.0] * size
    normalized = re.findall(r"[\wÀ-ÿ]+", text.lower())
    for index, token in enumerate(normalized):
        base = (sum(ord(char) for char in token) + index * 31) % size
        vector[base] += MEDICAL_TERMS.get(token, 1.0)
    norm = math.sqrt(sum(value * value for value in vector)) or 1.0
    return [value / norm for value in vector]


def cosine_similarity(left: list[float], right: list[float]) -> float:
    if not left or not right:
        return 0.0
    length = min(len(left), len(right))
    dot = sum(left[index] * right[index] for index in range(length))
    norm_left = math.sqrt(sum(value * value for value in left[:length])) or 1.0
    norm_right = math.sqrt(sum(value * value for value in right[:length])) or 1.0
    return dot / (norm_left * norm_right)


async def index_document(filename: str, content: bytes, title: str | None = None, category: str = "Clínica", mime_type: str | None = None) -> dict:
    pages = extract_text(filename, content, mime_type)
    doc_id = str(uuid.uuid4())
    chunks = []

    for page, page_text in pages:
        for chunk_index, text in enumerate(chunk_text(page_text)):
            embedding = await generate_embedding(text)
            chunks.append({
                "chunk_index": len(chunks),
                "page": page,
                "text": text,
                "embedding": embedding or term_embedding(text),
            })

    document = {
        "id": doc_id,
        "title": title or Path(filename).stem,
        "category": category,
        "filename": filename,
        "mime_type": mime_type,
        "created_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
        "chunk_count": len(chunks),
        "chunks": chunks,
    }

    documents = load_documents()
    documents.append(document)
    save_documents(documents)
    return {"id": doc_id, "title": document["title"], "category": category, "chunk_count": len(chunks), "filename": filename}


async def search_knowledge(query: str, top_k: int = 4) -> list[dict]:
    query_embedding = await generate_embedding(query)
    if query_embedding is None:
        query_embedding = term_embedding(query)

    results = []
    for document in load_documents():
        for chunk in document.get("chunks", []):
            embedding = chunk.get("embedding")
            score = cosine_similarity(query_embedding, embedding) if embedding else 0.0
            citation = f"{document['title']} — Pág. {chunk['page']}" if chunk.get("page") else document["title"]
            results.append({
                "doc_id": document["id"],
                "title": document["title"],
                "category": document["category"],
                "page": chunk.get("page"),
                "text": chunk["text"],
                "score": round(float(score), 6),
                "citation": citation,
            })

    results.sort(key=lambda item: item["score"], reverse=True)
    return results[:max(1, min(top_k, 20))]


def delete_document(doc_id: str) -> bool:
    documents = load_documents()
    remaining = [document for document in documents if document["id"] != doc_id]
    if len(remaining) == len(documents):
        return False
    save_documents(remaining)
    return True


def list_documents() -> list[dict]:
    return [{key: value for key, value in document.items() if key != "chunks"} for document in load_documents()]
