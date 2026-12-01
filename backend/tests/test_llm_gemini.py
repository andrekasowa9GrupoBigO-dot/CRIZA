from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_google_genai.chat_models import (
    GoogleModelNotFoundError,
    GoogleRateLimitError,
)
from langchain_ollama import ChatOllama

from app.agents.master import master_plan_node
from app.agents.specialists import MedicalTutorAgent
from app.api.multiagent import _provider_failure
from app.core import llm as llm_module
from app.core.config import settings
from app.core.llm import GeminiUnavailableError, describe_llm_failure
from app.core.model_gateway import ModelGateway
from app.main import app
from app.services import rag_engine
from app.services.rag_service import EMBEDDING_DIM, RAGLearningService


class LlmProviderSelectionTests(unittest.TestCase):
    def test_get_llm_returns_gemini_when_configured(self) -> None:
        with (
            patch.dict(
                os.environ,
                {
                    "AI_PROVIDER": "gemini",
                    "GEMINI_API_KEY": "test-gemini-key",
                    "GEMINI_MODEL": "gemini-2.5-flash",
                },
                clear=False,
            ),
            patch.object(settings, "ai_provider", "gemini"),
            patch.object(settings, "gemini_api_key", "test-gemini-key"),
            patch.object(settings, "gemini_model", "gemini-2.5-flash"),
        ):
            model = llm_module.get_llm(temperature=0.1, json_mode=True)

        self.assertIsInstance(model, ChatGoogleGenerativeAI)
        self.assertEqual(model.model, "gemini-2.5-flash")
        self.assertEqual(model.response_mime_type, "application/json")
        self.assertAlmostEqual(model.temperature, 0.1)

    def test_get_llm_auto_uses_gemini_when_key_present(self) -> None:
        with (
            patch.dict(
                os.environ,
                {
                    "AI_PROVIDER": "auto",
                    "GEMINI_API_KEY": "auto-key",
                    "GEMINI_MODEL": "",
                },
                clear=False,
            ),
            patch.object(settings, "ai_provider", "auto"),
            patch.object(settings, "gemini_api_key", "auto-key"),
            patch.object(settings, "gemini_model", "gemini-2.5-flash"),
        ):
            model = llm_module.get_llm()

        self.assertIsInstance(model, ChatGoogleGenerativeAI)
        self.assertEqual(model.model, "gemini-2.5-flash")
        self.assertIsNone(model.response_mime_type)

    def test_get_llm_raises_when_gemini_forced_without_key(self) -> None:
        with (
            patch.dict(
                os.environ,
                {"AI_PROVIDER": "gemini", "GEMINI_API_KEY": ""},
                clear=False,
            ),
            patch.object(settings, "ai_provider", "gemini"),
            patch.object(settings, "gemini_api_key", ""),
        ):
            with self.assertRaises(RuntimeError):
                llm_module.get_llm()

    def test_get_llm_returns_ollama_when_selected_or_no_gemini_key(self) -> None:
        with (
            patch.dict(
                os.environ,
                {"AI_PROVIDER": "ollama", "OLLAMA_MODEL": "llama3.2"},
                clear=False,
            ),
            patch.object(settings, "ai_provider", "ollama"),
            patch.object(settings, "ollama_model", "llama3.2"),
            patch.object(llm_module, "list_ollama_models", return_value=["llama3.2"]),
        ):
            model = llm_module.get_llm(temperature=0.3, json_mode=True)

        self.assertIsInstance(model, ChatOllama)
        self.assertEqual(model.model, "llama3.2")
        self.assertEqual(model.format, "json")

    def test_extract_text_content_skips_thinking_blocks(self) -> None:
        class FakeResponse:
            content = [
                {"type": "thinking", "thinking": "internal trace"},
                {"type": "text", "text": '{"intent_summary": "ok"}'},
            ]

        self.assertEqual(
            llm_module.extract_text_content(FakeResponse()),
            '{"intent_summary": "ok"}',
        )


class GeminiFallbackTests(unittest.IsolatedAsyncioTestCase):
    async def test_resilient_model_falls_back_when_primary_is_retired(self) -> None:
        ok = ChatResult(generations=[ChatGeneration(message=AIMessage(content="bom dia"))])
        clone = Mock()
        clone._agenerate = AsyncMock(return_value=ok)

        with (
            patch.dict(
                os.environ,
                {"AI_PROVIDER": "gemini", "GEMINI_API_KEY": "test-key"},
                clear=False,
            ),
            patch.object(settings, "gemini_api_key", "test-key"),
            patch.object(llm_module, "gemini_model_chain", return_value=["modelo-antigo", "modelo-novo"]),
            patch.object(
                ChatGoogleGenerativeAI,
                "_agenerate",
                AsyncMock(side_effect=GoogleModelNotFoundError("404 modelo retirado")),
            ),
        ):
            model = llm_module.get_llm()
            self.assertEqual(model.model, "modelo-antigo")
            self.assertEqual(model.fallback_models, ["modelo-novo"])
            with patch.object(
                llm_module.ResilientGeminiChat, "_fallback_clone", return_value=clone
            ) as clone_factory:
                result = await model._agenerate([])

        self.assertEqual(clone_factory.call_args.args[0], "modelo-novo")
        self.assertEqual(result.generations[0].message.content, "bom dia")

    async def test_resilient_model_raises_actionable_error_when_all_fail(self) -> None:
        clone = Mock()
        clone._agenerate = AsyncMock(side_effect=GoogleRateLimitError("429 quota"))

        with (
            patch.dict(
                os.environ,
                {"AI_PROVIDER": "gemini", "GEMINI_API_KEY": "test-key"},
                clear=False,
            ),
            patch.object(settings, "gemini_api_key", "test-key"),
            patch.object(llm_module, "gemini_model_chain", return_value=["modelo-a", "modelo-b"]),
            patch.object(
                ChatGoogleGenerativeAI,
                "_agenerate",
                AsyncMock(side_effect=GoogleModelNotFoundError("404 modelo retirado")),
            ),
            patch.object(llm_module.ResilientGeminiChat, "_fallback_clone", return_value=clone),
        ):
            model = llm_module.get_llm()
            with self.assertRaises(GeminiUnavailableError) as context:
                await model._agenerate([])

        message = str(context.exception)
        self.assertIn("modelo-a", message)
        self.assertIn("modelo-b", message)

    def test_describe_llm_failure_translates_quota_and_retired_model(self) -> None:
        quota = describe_llm_failure(Exception("429 RESOURCE_EXHAUSTED: quota exceeded"))
        retired = describe_llm_failure(
            Exception("404 NOT_FOUND: model is no longer available to new users")
        )

        self.assertIn("quota", quota.lower())
        self.assertIn("já não está disponível", retired)

    def test_provider_failure_only_when_every_agent_failed(self) -> None:
        self.assertIsNone(_provider_failure({}))
        self.assertIsNone(
            _provider_failure(
                {"a": {"reply": "ok"}, "b": {"reply": "", "llm_error": "quota"}}
            )
        )
        failure = _provider_failure(
            {
                "a": {"reply": "", "llm_error": "quota esgotada"},
                "b": {"reply": "", "llm_error": "modelo retirado"},
            }
        )
        self.assertEqual(failure, "quota esgotada")


class ModelGatewayConfigTests(unittest.IsolatedAsyncioTestCase):
    async def test_health_check_uses_dynamic_gemini_settings(self) -> None:
        gateway = ModelGateway()
        with (
            patch.object(settings, "ai_provider", "gemini"),
            patch.object(settings, "gemini_api_key", "key-123"),
            patch.object(settings, "gemini_model", "gemini-2.5-flash"),
        ):
            health = await gateway.health_check()

        self.assertEqual(health["provider"], "gemini")
        self.assertEqual(health["status"], "configured")
        self.assertEqual(health["model"], "gemini-2.5-flash")
        self.assertIsNone(health["configure"])

    async def test_health_check_reports_degraded_after_provider_failure(self) -> None:
        gateway = ModelGateway()
        gateway._record_failure(["modelo: quota/limite (429)"])

        with (
            patch.object(settings, "ai_provider", "gemini"),
            patch.object(settings, "gemini_api_key", "key-123"),
            patch.object(settings, "gemini_model", "modelo"),
        ):
            health = await gateway.health_check()

        self.assertEqual(health["status"], "degraded")
        self.assertEqual(health["last_error"]["failures"][0], "modelo: quota/limite (429)")
        self.assertIn("modelo", health["model_chain"])


class MultiAgentFailureApiTests(unittest.TestCase):
    def test_ask_returns_503_when_provider_unavailable(self) -> None:
        client = TestClient(app)
        result = {
            "final_response": "fallback",
            "agent_outputs": {"tutor": {"reply": "", "llm_error": "quota esgotada"}},
            "execution_plan": [{"agent": "tutor", "instruction": "olá"}],
            "intent_summary": "saudação",
        }

        with patch(
            "app.api.multiagent.criza_orchestrator.ainvoke",
            AsyncMock(return_value=result),
        ):
            response = client.post(
                "/api/agents/ask", json={"query": "olá", "session_id": "s-503"}
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("quota esgotada", response.json()["detail"])


class RagGeminiEmbeddingTests(unittest.TestCase):
    def test_embed_text_uses_gemini_with_404_model_fallback(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            service = RAGLearningService(store_file=Path(tmp_dir) / "rag.json")

            not_found_response = Mock()
            not_found_response.status_code = 404

            ok_response = Mock()
            ok_response.status_code = 200
            ok_response.raise_for_status = Mock()
            ok_response.json.return_value = {
                "embedding": {"values": [3.0, 4.0] + [0.0] * (EMBEDDING_DIM - 2)}
            }

            fake_client = Mock()
            fake_client.post.side_effect = [not_found_response, ok_response]
            fake_client.__enter__ = Mock(return_value=fake_client)
            fake_client.__exit__ = Mock(return_value=False)

            with (
                patch.dict(
                    os.environ,
                    {
                        "AI_PROVIDER": "gemini",
                        "GEMINI_API_KEY": "rag-test-key",
                        "GEMINI_EMBED_MODEL": "text-embedding-004",
                    },
                    clear=False,
                ),
                patch.object(settings, "ai_provider", "gemini"),
                patch.object(settings, "gemini_api_key", "rag-test-key"),
                patch.object(settings, "gemini_embed_model", "text-embedding-004"),
                patch("app.services.rag_service.httpx.Client", return_value=fake_client),
            ):
                vector = service.embed_text("hipertensão arterial")

            self.assertEqual(len(vector), EMBEDDING_DIM)
            self.assertAlmostEqual(vector[0], 0.6, places=5)
            self.assertAlmostEqual(vector[1], 0.8, places=5)
            self.assertEqual(service._gemini_embed_model, "gemini-embedding-001")


class AgentAndHealthGeminiIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_master_plan_and_specialist_extract_gemini_blocks(self) -> None:
        fake_plan_response = Mock(
            content=[
                {"type": "thinking", "thinking": "planeamento"},
                {
                    "type": "text",
                    "text": '{"intent_summary": "Explicar fisiologia cardíaca", "subtasks": [{"agent": "tutor", "instruction": "Explicar ciclo cardíaco"}]}',
                },
            ]
        )
        fake_agent_response = Mock(
            content=[{"type": "text", "text": "O ciclo cardíaco inclui sístole e diástole."}]
        )

        fake_planner_llm = Mock()
        fake_planner_llm.ainvoke = AsyncMock(return_value=fake_plan_response)

        fake_agent_llm = Mock()
        fake_agent_llm.ainvoke = AsyncMock(return_value=fake_agent_response)

        with patch("app.agents.master.get_llm", return_value=fake_planner_llm) as mock_plan_llm:
            plan_state = await master_plan_node(
                {
                    "user_query": "Explica o ciclo cardíaco",
                    "session_id": "s-gemini-1",
                    "context": {},
                }
            )

        mock_plan_llm.assert_called_once_with(temperature=0.1, json_mode=True)
        self.assertEqual(plan_state["intent_summary"], "Explicar fisiologia cardíaca")
        self.assertEqual(
            plan_state["execution_plan"],
            [{"agent": "tutor", "instruction": "Explicar ciclo cardíaco"}],
        )

        agent = MedicalTutorAgent()
        with (
            patch("app.agents.base.get_llm", return_value=fake_agent_llm),
            patch("app.agents.base.rag_service.search_knowledge", return_value=[]),
            patch("app.agents.base.rag_service.search_validated_examples", return_value=[]),
        ):
            result = await agent.run(
                {
                    "user_query": "Explica o ciclo cardíaco",
                    "session_id": "s-gemini-1",
                    "context": {},
                    "execution_plan": plan_state["execution_plan"],
                }
            )

        self.assertIsNone(result["llm_error"])
        self.assertEqual(result["reply"], "O ciclo cardíaco inclui sístole e diástole.")

    async def test_rag_engine_generate_embedding_falls_back_on_404(self) -> None:
        not_found = Mock(status_code=404)
        ok_resp = Mock(status_code=200)
        ok_resp.raise_for_status = Mock()
        ok_resp.json.return_value = {"embedding": {"values": [0.1, 0.2, 0.3]}}

        fake_async_client = Mock()
        fake_async_client.post = AsyncMock(side_effect=[not_found, ok_resp])
        fake_async_client.__aenter__ = AsyncMock(return_value=fake_async_client)
        fake_async_client.__aexit__ = AsyncMock(return_value=False)

        with (
            patch.object(settings, "gemini_api_key", "test-key"),
            patch.object(settings, "gemini_embed_model", "text-embedding-004"),
            patch("app.services.rag_engine.httpx.AsyncClient", return_value=fake_async_client),
        ):
            values = await rag_engine.generate_embedding("anatomia cardíaca")

        self.assertEqual(values, [0.1, 0.2, 0.3])

    def test_health_endpoint_reports_gemini_when_configured(self) -> None:
        client = TestClient(app)
        with (
            patch.object(settings, "ai_provider", "gemini"),
            patch.object(settings, "gemini_api_key", "key-xyz"),
            patch.object(settings, "gemini_model", "gemini-2.5-flash"),
        ):
            response = client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["model"]["provider"], "gemini")
        self.assertEqual(body["model"]["model"], "gemini-2.5-flash")
        self.assertEqual(body["model"]["status"], "configured")


if __name__ == "__main__":
    unittest.main()
