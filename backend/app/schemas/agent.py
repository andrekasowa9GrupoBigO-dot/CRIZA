from pydantic import BaseModel


class Agent(BaseModel):
    id: str
    name: str
    specialty: str
    description: str
    status: str
    mvp: bool
