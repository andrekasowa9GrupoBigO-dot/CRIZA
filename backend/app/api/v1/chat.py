import base64

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.schemas.chat import ChatMessageRequest, ChatMessageResponse, ChatMessageMetadata
from app.agents.graphs.master_graph import master_graph
from app.core.llm import GeminiUnavailableError

router = APIRouter(prefix="/api/chat", tags=["chat"])
conversation_memory: dict[str, list[dict]] = {}


@router.post("/message", response_model=ChatMessageResponse)
async def chat_message(payload: ChatMessageRequest):
    history = conversation_memory.get(payload.conversation_id, [])[-10:] + payload.history[-10:]
    merged_history: list[dict] = []
    for item in history:
        if item.get("role") in {"user", "assistant"} and item.get("content"):
            merged_history.append({"role": item["role"], "content": str(item["content"])})
    print("Merged history:", merged_history)

    try:
        result = await master_graph.ainvoke({
            "conversation_id": payload.conversation_id,
            "message": payload.message,
            "history": merged_history[-10:],
        })
    except GeminiUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

    conversation_memory.setdefault(payload.conversation_id, []).append({"role": "user", "content": payload.message})
    conversation_memory[payload.conversation_id].append({"role": "assistant", "content": result["reply"]})
    conversation_memory[payload.conversation_id] = conversation_memory[payload.conversation_id][-20:]

    return ChatMessageResponse(
        conversation_id=payload.conversation_id,
        response=result["reply"],
        metadata=ChatMessageMetadata(
            sources=result["sources"],
            limitations=result["disclaimer"],
            disclaimer=result["disclaimer"],
            routed_agent=result["agent_name"],
            agent_id=result["agent_id"],
            agent_name=result["agent_name"],
            provider=result.get("provider", "auto"),
        ),
    )


@router.post("/multipart-vision")
async def multipart_vision(
    conversation_id: str = Form(...),
    message: str = Form(...),
    files: list[UploadFile] = File(...),
):
    # Implement the logic for handling multipart vision requests
    # This is a placeholder implementation
    try:
        file_contents = []
        for file in files:
            contents = await file.read()
            file_contents.append(base64.b64encode(contents).decode("utf-8"))

        result = await master_graph.ainvoke_vision({
            "conversation_id": conversation_id,
            "message": message,
            "files": file_contents,
        })

        return {
            "conversation_id": conversation_id,
            "response": result["reply"],
            "sources": result["sources"],
            "limitations": result["disclaimer"],
            "disclaimer": result["disclaimer"],
            "routed_agent": result["agent_name"],
            "agent_id": result["agent_id"],
            "agent_name": result["agent_name"],
            "provider": result.get("provider", "auto"),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/vision", response_model=ChatMessageResponse)
async def chat_vision(
    image: UploadFile = File(...),
    message: str = Form(...),
    conversation_id: str = Form("default"),
    communication_style: str = Form("didactic"),
):
    allowed_mimes = {"image/jpeg", "image/png", "image/webp"}
    if image.content_type not in allowed_mimes:
        raise HTTPException(status_code=415, detail="Formato de imagem não suportado. Use JPEG, PNG ou WebP.")

    image_bytes = await image.read()
    if len(image_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="A imagem excede o limite máximo de 8 MB.")

    history = conversation_memory.get(conversation_id, [])[-10:]
    image_b64 = base64.b64encode(image_bytes).decode("ascii")
    user_message = (
        f"Faça uma análise visual educativa e académica desta imagem médica. "
        f"A imagem pode ser uma lâmina histológica, diagrama anatómico, esquema fisiológico ou ilustração científica. "
        f"Mensagem do utilizador: {message.strip()}"
    )
    system_instruction = (
        "És o CRIZA, assistente de anatomia, fisiologia e tutoria médica. Realiza uma análise visual educativa e académica em Português. "
        "Descreva estruturas observáveis, relações anatómicas ou fisiológicas e possíveis conceitos de estudo com cuidado científico. "
        "Não faça diagnóstico, não emita laudo médico e não apresente certezas clínicas sobre um caso real. "
        f"Adapte o tom ao estilo: {communication_style}. "
        "Esta análise serve exclusivamente para estudo e não substitui diagnóstico clínico, avaliação presencial ou laudo médico."
    )

    from app.core.model_gateway import model_gateway

    reply = await model_gateway.generate_with_image(
        prompt=user_message,
        image_base64=image_b64,
        mime_type=image.content_type,
        system_instruction=system_instruction,
    )

    try:
        result = await master_graph.ainvoke({
            "conversation_id": conversation_id,
            "message": f"[Análise multimodal solicitada] {message.strip()}\n{reply}",
            "history": history,
            "force_anatomy": True,
        })
    except GeminiUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

    conversation_memory.setdefault(conversation_id, []).append({"role": "user", "content": message.strip()})
    conversation_memory[conversation_id].append({"role": "assistant", "content": reply})
    conversation_memory[conversation_id] = conversation_memory[conversation_id][-20:]

    return ChatMessageResponse(
        conversation_id=conversation_id,
        response=reply,
        metadata=ChatMessageMetadata(
            sources=["Análise multimodal Gemini", *result["sources"]],
            limitations="Esta análise é exclusivamente educativa e não substitui diagnóstico clínico ou laudo médico.",
            disclaimer="Esta análise é exclusivamente educativa e não substitui diagnóstico clínico ou laudo médico.",
            routed_agent=result["agent_name"],
            agent_id=result["agent_id"],
            agent_name=result["agent_name"],
            provider=result.get("provider", "gemini"),
        ),
    )
