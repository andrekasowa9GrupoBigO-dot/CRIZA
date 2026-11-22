from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pydantic import BaseModel, Field

from app.services.rag_engine import index_document, list_documents, delete_document, search_knowledge

router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


class KnowledgeSearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(default=4, ge=1, le=20)


@router.post("/upload")
async def upload_knowledge(
    file: UploadFile = File(...),
    title: str | None = Form(None),
    category: str = Form("Clínica"),
):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="O ficheiro está vazio.")
    try:
        result = await index_document(
            filename=file.filename or "documento",
            content=content,
            title=title,
            category=category,
            mime_type=file.content_type,
        )
        return {"status": "indexed", "document": result}
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@router.get("/documents")
async def knowledge_documents():
    return {"documents": list_documents()}


@router.delete("/documents/{doc_id}")
async def knowledge_document_delete(doc_id: str):
    if not delete_document(doc_id):
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    return {"status": "deleted", "doc_id": doc_id}


@router.post("/search")
async def knowledge_search(payload: KnowledgeSearchRequest):
    results = await search_knowledge(payload.query, payload.top_k)
    return {"query": payload.query, "results": results}
