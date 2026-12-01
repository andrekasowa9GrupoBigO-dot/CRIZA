from __future__ import annotations

import unittest
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient

from app.api import multiagent as multiagent_api
from app.api import ws_agents
from app.main import app
from app.services.rag_service import rag_service


class ApiTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)


class AuthApiTests(ApiTestCase):
    @patch("app.api.v1.auth._supabase_auth_post", new_callable=AsyncMock)
    def test_register(self, auth_post: AsyncMock) -> None:
        auth_post.return_value = {
            "user": {"id": "user-1", "email": "ana@example.com"},
            "session": {},
        }

        response = self.client.post(
            "/api/auth/register",
            json={"name": "Ana", "email": "ana@example.com", "password": "segredo123"},
        )

        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["user_id"], "user-1")
        self.assertEqual(body["email"], "ana@example.com")
        self.assertEqual(body["name"], "Ana")

    @patch("app.api.v1.auth._supabase_auth_post", new_callable=AsyncMock)
    def test_login(self, auth_post: AsyncMock) -> None:
        auth_post.return_value = {
            "access_token": "token-123",
            "expires_at": 123456,
            "user": {
                "id": "user-1",
                "email": "ana@example.com",
                "user_metadata": {"name": "Ana"},
            },
        }

        response = self.client.post(
            "/api/auth/login",
            json={"email": "ana@example.com", "password": "segredo123"},
        )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["access_token"], "token-123")
        self.assertEqual(body["name"], "Ana")

    def test_register_rejects_short_password(self) -> None:
        response = self.client.post(
            "/api/auth/register",
            json={"name": "Ana", "email": "ana@example.com", "password": "123"},
        )

        self.assertEqual(response.status_code, 422)

    @patch("app.api.v1.auth._supabase_auth_get", new_callable=AsyncMock)
    def test_profiles(self, auth_get: AsyncMock) -> None:
        auth_get.return_value = {
            "id": "user-1",
            "email": "ana@example.com",
            "created_at": "2026-01-01T00:00:00Z",
            "user_metadata": {"name": "Ana"},
        }

        response = self.client.get(
            "/api/auth/profiles",
            headers={"Authorization": "Bearer token-123"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            [
                {
                    "user_id": "user-1",
                    "email": "ana@example.com",
                    "name": "Ana",
                    "created_at": "2026-01-01T00:00:00Z",
                }
            ],
        )

    @patch("app.api.v1.auth._supabase_auth_get", new_callable=AsyncMock)
    def test_me(self, auth_get: AsyncMock) -> None:
        auth_get.return_value = {
            "id": "user-1",
            "email": "ana@example.com",
            "created_at": "2026-01-01T00:00:00Z",
            "user_metadata": {"name": "Ana"},
        }

        response = self.client.get(
            "/api/auth/me",
            headers={"Authorization": "Bearer token-123"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["name"], "Ana")


class TrainingApiTests(ApiTestCase):
    def test_ingest_text(self) -> None:
        with patch.object(rag_service, "ingest_text", return_value=3):
            response = self.client.post(
                "/api/training/ingest-text",
                json={
                    "agent_name": "anatomy",
                    "source_title": "Atlas",
                    "content": "Conteúdo clínico de teste.",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["chunks"], 3)

    def test_ingest_text_rejects_invalid_agent(self) -> None:
        response = self.client.post(
            "/api/training/ingest-text",
            json={
                "agent_name": "invalido",
                "source_title": "Atlas",
                "content": "Conteúdo clínico de teste.",
            },
        )

        self.assertEqual(response.status_code, 400)

    def test_stats(self) -> None:
        stats = {"documents": 2, "chunks": 10, "feedback": {"anatomy": 1}}
        with patch.object(rag_service, "get_training_stats", return_value=stats):
            response = self.client.get("/api/training/stats")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), stats)

    def test_documents(self) -> None:
        documents = [{"source_title": "Atlas", "agent_name": "anatomy", "chunks": 2}]
        with patch.object(rag_service, "list_documents", return_value=documents):
            response = self.client.get("/api/training/documents?agent_name=anatomy")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 1)

    def test_delete_document(self) -> None:
        with patch.object(rag_service, "delete_document", return_value=4):
            response = self.client.delete(
                "/api/training/documents",
                params={"source_title": "Atlas", "agent_name": "anatomy"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["removed_chunks"], 4)

    def test_feedback(self) -> None:
        with patch.object(rag_service, "save_feedback", return_value=9):
            response = self.client.post(
                "/api/training/feedback",
                json={
                    "session_id": "sessao-1",
                    "agent_name": "anatomy",
                    "user_query": "Pergunta",
                    "agent_response": "Resposta",
                    "rating": 1,
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["feedback_id"], 9)


class MultiAgentApiTests(ApiTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.memory = Mock()
        self.memory.get_recent_context_summary.return_value = ""
        self.memory.add_message.return_value = 1
        self.memory.get_history.return_value = [
            {
                "id": 1,
                "session_id": "sessao-1",
                "role": "user",
                "content": "Pergunta",
                "metadata": {},
                "created_at": "2026-01-01T00:00:00Z",
            }
        ]
        self.memory.clear_history.return_value = 1

    def test_ask_coordinated(self) -> None:
        result = {
            "final_response": "Resposta coordenada",
            "intent_summary": "Resumo",
            "execution_plan": [{"agent": "tutor", "instruction": "Explicar"}],
            "agent_outputs": {"tutor": {"reply": "Explicação"}},
            "validation_notes": ["validado"],
            "ui_actions": [],
        }
        with (
            patch.object(
                multiagent_api.criza_orchestrator,
                "ainvoke",
                new=AsyncMock(return_value=result),
            ),
            patch.object(multiagent_api, "memory_service", self.memory),
        ):
            response = self.client.post(
                "/api/agents/ask",
                json={"query": "Explica", "session_id": "sessao-1"},
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["mode"], "coordinated")
        self.assertEqual(body["agent"], "master-agent")
        self.assertEqual(body["response"], "Resposta coordenada")

    def test_ask_direct_specialist(self) -> None:
        class FakeSpecialist:
            name = "anatomy"
            display_name = "Anatomia"

            async def run(self, state):
                return {
                    "reply": "Resposta direta",
                    "knowledge_sources": ["Atlas"],
                    "ui_actions": [{"type": "focus", "organ": "heart"}],
                }

        with (
            patch.object(
                multiagent_api,
                "SPECIALIST_REGISTRY",
                {"anatomy": FakeSpecialist()},
            ),
            patch.object(multiagent_api, "memory_service", self.memory),
        ):
            response = self.client.post(
                "/api/agents/ask",
                json={
                    "query": "Anatomia do coração",
                    "session_id": "sessao-1",
                    "target_agent": "anatomy",
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["mode"], "direct")
        self.assertEqual(body["agent"], "anatomy")
        self.assertEqual(body["response"], "Resposta direta")
        self.assertEqual(body["knowledge_sources"], ["Atlas"])
        self.assertEqual(body["ui_actions"], [{"type": "focus", "organ": "heart"}])

    def test_ask_unknown_specialist(self) -> None:
        with (
            patch.object(multiagent_api, "SPECIALIST_REGISTRY", {}),
            patch.object(multiagent_api, "memory_service", self.memory),
        ):
            response = self.client.post(
                "/api/agents/ask",
                json={
                    "query": "Pergunta",
                    "session_id": "sessao-1",
                    "target_agent": "desconhecido",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["mode"], "error")

    def test_history_get_and_delete(self) -> None:
        with patch.object(multiagent_api, "memory_service", self.memory):
            get_response = self.client.get("/api/agents/history/sessao-1")
            delete_response = self.client.delete("/api/agents/history/sessao-1")

        self.assertEqual(get_response.status_code, 200)
        self.assertEqual(len(get_response.json()["messages"]), 1)
        self.assertEqual(delete_response.status_code, 200)
        self.assertEqual(delete_response.json()["removed"], 1)


class WebSocketApiTests(ApiTestCase):
    def test_agents_websocket_result(self) -> None:
        memory = Mock()
        memory.get_recent_context_summary.return_value = ""
        memory.add_message.return_value = 1

        with (
            patch.object(
                ws_agents,
                "master_plan_node",
                new=AsyncMock(
                    return_value={
                        "intent_summary": "Resumo",
                        "execution_plan": [{"agent": "tutor", "instruction": "Explicar"}],
                    }
                ),
            ),
            patch.object(
                ws_agents,
                "execute_specialists_node",
                new=AsyncMock(
                    return_value={"agent_outputs": {"tutor": {"reply": "Explicação"}}}
                ),
            ),
            patch.object(
                ws_agents,
                "master_synthesize_node",
                new=AsyncMock(return_value={"final_response": "Resposta final"}),
            ),
            patch.object(multiagent_api, "memory_service", memory),
        ):
            with self.client.websocket_connect("/ws/agents/audit-session") as websocket:
                websocket.send_json({"query": "Resumo clínico"})
                message = {}
                for _ in range(10):
                    message = websocket.receive_json()
                    if message.get("type") == "result":
                        break

        self.assertEqual(message.get("type"), "result")
        self.assertEqual(message["data"]["response"], "Resposta final")


if __name__ == "__main__":
    unittest.main()
