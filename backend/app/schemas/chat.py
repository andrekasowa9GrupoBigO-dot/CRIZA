from pydantic import BaseModel, Field


class ChatMessageRequest(BaseModel):
    conversation_id: str = Field(default="default", min_length=1)
    message: str = Field(min_length=1, max_length=10000)
    history: list[dict] = Field(default_factory=list)
    user_id: str | None = None


class ChatMessageMetadata(BaseModel):
    sources: list[str] = Field(default_factory=list)
    limitations: str = "O CRIZA apoia estudo e investigação e não substitui diagnóstico clínico real."
    disclaimer: str = "O CRIZA apoia estudo e investigação e não substitui diagnóstico clínico real."
    routed_agent: str = "Master Agent"
    agent_id: str = "master-agent"
    agent_name: str = "Master Agent"
    provider: str = "fallback-python"


class ChatMessageResponse(BaseModel):
    conversation_id: str
    response: str
    metadata: ChatMessageMetadata
