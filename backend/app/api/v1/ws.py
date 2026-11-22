import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.agents.graphs.master_graph import master_graph

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/chat/{conversation_id}")
async def chat_websocket(websocket: WebSocket, conversation_id: str):
    await websocket.accept()
    try:
        await websocket.send_json({"type": "voice_state", "conversation_id": conversation_id, "state": "LISTENING"})
        while True:
            message = await websocket.receive_text()
            await websocket.send_json({"type": "voice_state", "conversation_id": conversation_id, "state": "THINKING"})
            await asyncio.sleep(0.15)
            result = await master_graph.ainvoke({"conversation_id": conversation_id, "message": message})
            await websocket.send_json({"type": "agent", "conversation_id": conversation_id, "agent_id": result["agent_id"], "agent_name": result["agent_name"]})
            await websocket.send_json({"type": "token", "conversation_id": conversation_id, "text": result["reply"]})
            await asyncio.sleep(0.15)
            await websocket.send_json({"type": "voice_state", "conversation_id": conversation_id, "state": "SPEAKING"})
            await asyncio.sleep(0.15)
            await websocket.send_json({"type": "complete", "conversation_id": conversation_id, "reply": result["reply"], "agent_id": result["agent_id"], "agent_name": result["agent_name"], "sources": result["sources"], "disclaimer": result["disclaimer"]})
            await websocket.send_json({"type": "voice_state", "conversation_id": conversation_id, "state": "IDLE"})
    except WebSocketDisconnect:
        return
