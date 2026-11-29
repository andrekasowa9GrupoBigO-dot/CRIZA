from pydantic import BaseModel, Field


class VideoRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=300)
    context: str | None = None
    language: str = Field(default="pt", min_length=1, max_length=10)
    organ_id: str | None = None
    focus_organ: bool = False


class VideoScene(BaseModel):
    scene_id: int
    camera_angle: str
    visual_prompt: str
    narration: str
    camera_move: str


class VideoScript(BaseModel):
    title: str
    organ_id: str | None = None
    scenes: list[VideoScene]


class VideoResponse(BaseModel):
    job_id: str
    mode: str
    status: str = "processing"
    title: str | None = None
    script: VideoScript | None = None
    video_url: str | None = None
    operation_name: str | None = None
    error: str | None = None
    provider: str = "criza-interactive-tour"
