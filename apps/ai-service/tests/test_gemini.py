import asyncio
from types import SimpleNamespace

import pytest
import httpx
from google.genai import errors

from ai_nexus import main
from ai_nexus.config import Settings, settings
from ai_nexus.providers import GeminiProvider, get_provider
from ai_nexus import providers


class FakeModels:
    def __init__(self, answer="Gemini generated answer", outcomes=None):
        self.answer_text = answer
        self.generation = None
        self.embedding = None
        self.outcomes = list(outcomes or [])
        self.generated_models = []

    async def generate_content(self, **kwargs):
        self.generation = kwargs
        self.generated_models.append(kwargs["model"])
        if self.outcomes:
            result = self.outcomes.pop(0)
            if isinstance(result, Exception):
                raise result
            return result
        return SimpleNamespace(text=self.answer_text)

    async def generate_content_stream(self, **kwargs):
        self.generation = kwargs
        self.generated_models.append(kwargs["model"])
        if self.outcomes:
            result = self.outcomes.pop(0)
            if isinstance(result, Exception):
                raise result
        else:
            result = SimpleNamespace(text=self.answer_text)
        async def chunks():
            yield result
        return chunks()

    async def embed_content(self, **kwargs):
        self.embedding = kwargs
        return SimpleNamespace(embeddings=[SimpleNamespace(values=[0.0] * 384) for _ in kwargs["contents"]])


class FakeClient:
    def __init__(self, answer="Gemini generated answer", outcomes=None):
        self.models = FakeModels(answer, outcomes)
        self.aio = SimpleNamespace(models=self.models)


def transient_error(status, retry_after=None):
    headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
    return errors.APIError(status, {"error": {"message": "provider details must stay private"}}, httpx.Response(status, headers=headers))


@pytest.fixture
def no_retry_wait(monkeypatch):
    delays = []

    async def sleep(delay):
        delays.append(delay)

    monkeypatch.setattr(providers.asyncio, "sleep", sleep)
    monkeypatch.setattr(providers.random, "uniform", lambda low, high: 0.0)
    return delays


def test_gemini_provider_is_default_and_requires_server_key(monkeypatch):
    assert Settings(_env_file=None).ai_provider == "gemini"
    monkeypatch.setattr(settings, "ai_provider", "gemini")
    monkeypatch.setattr(settings, "gemini_api_key", None)
    get_provider.cache_clear()
    with pytest.raises(RuntimeError, match="GEMINI_API_KEY is missing"):
        get_provider()
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    get_provider.cache_clear()
    try:
        assert isinstance(get_provider(), GeminiProvider)
    finally:
        get_provider.cache_clear()


def test_gemini_invalid_key_error_is_clear_and_does_not_echo_credentials():
    class RejectedCredential(Exception):
        code = 403

    with pytest.raises(RuntimeError, match="Gemini rejected GEMINI_API_KEY") as failure:
        GeminiProvider._raise_provider_error(RejectedCredential("secret-value-must-not-be-shown"))
    assert "secret-value-must-not-be-shown" not in str(failure.value)


@pytest.mark.parametrize("status", [503, 504])
def test_generation_retries_transient_503_and_504_then_succeeds(monkeypatch, no_retry_wait, status):
    client = FakeClient(outcomes=[transient_error(status), SimpleNamespace(text="Recovered answer")])
    provider = GeminiProvider(api_key="test-key", client=client)
    answer = asyncio.run(provider.answer("Question", [], []))
    assert answer == "Recovered answer"
    assert client.models.generated_models == [settings.gemini_model, settings.gemini_model]
    assert len(no_retry_wait) == 1


def test_generation_respects_retry_after_header(monkeypatch, no_retry_wait):
    client = FakeClient(outcomes=[transient_error(503, retry_after=8), SimpleNamespace(text="Recovered answer")])
    provider = GeminiProvider(api_key="test-key", client=client)
    assert asyncio.run(provider.answer("Question", [], [])) == "Recovered answer"
    assert no_retry_wait == [8.0]


def test_generation_retries_temporary_network_errors(monkeypatch, no_retry_wait):
    client = FakeClient(outcomes=[httpx.ConnectError("temporary network issue"), SimpleNamespace(text="Recovered answer")])
    provider = GeminiProvider(api_key="test-key", client=client)
    assert asyncio.run(provider.answer("Question", [], [])) == "Recovered answer"
    assert client.models.generated_models == [settings.gemini_model, settings.gemini_model]


def test_fallback_model_is_used_after_primary_retries_are_exhausted(monkeypatch, no_retry_wait):
    client = FakeClient(outcomes=[transient_error(503), transient_error(504), transient_error(503), SimpleNamespace(text="Fallback answer")])
    provider = GeminiProvider(api_key="test-key", client=client)
    answer = asyncio.run(provider.answer("Question", [], []))
    assert answer == "Fallback answer"
    assert client.models.generated_models == [settings.gemini_model] * 3 + [settings.gemini_fallback_model]


def test_invalid_api_key_is_not_retried_or_sent_to_fallback():
    client = FakeClient(outcomes=[transient_error(403)])
    provider = GeminiProvider(api_key="test-key", client=client)
    with pytest.raises(RuntimeError, match="Gemini rejected GEMINI_API_KEY"):
        asyncio.run(provider.answer("Question", [], []))
    assert client.models.generated_models == [settings.gemini_model]


def test_both_models_failing_returns_sanitized_error(monkeypatch, no_retry_wait):
    outcomes = [transient_error(503), transient_error(504), transient_error(503), transient_error(503), transient_error(504), transient_error(503)]
    client = FakeClient(outcomes=outcomes)
    provider = GeminiProvider(api_key="test-key", client=client)
    with pytest.raises(RuntimeError, match="Both configured Gemini models are temporarily unavailable") as failure:
        asyncio.run(provider.answer("Question", [], []))
    assert "provider details must stay private" not in str(failure.value)
    assert client.models.generated_models == [settings.gemini_model] * 3 + [settings.gemini_fallback_model] * 3


def test_gemini_generates_answer_with_history_and_retrieval_context():
    client = FakeClient()
    provider = GeminiProvider(api_key="test-key", client=client)
    answer = asyncio.run(provider.answer(
        "What does that imply?",
        ["Organization source: handbook.txt\nRefunds are available for 30 days."],
        [{"role": "user", "content": "What is the refund window?"}, {"role": "assistant", "content": "The source says 30 days."}],
    ))
    assert answer == "Gemini generated answer"
    request = client.models.generation
    assert request["model"] == settings.gemini_model
    assert "Organization source: handbook.txt" in request["config"].system_instruction
    assert [item.role for item in request["contents"]] == ["user", "model", "user"]


def test_streaming_retries_before_first_token_but_not_after(monkeypatch, no_retry_wait):
    client = FakeClient(outcomes=[transient_error(503), SimpleNamespace(text="live chunk")])
    provider = GeminiProvider(api_key="test-key", client=client)
    async def collect():
        return [part async for part in provider.stream_answer("Question", [], [])]
    assert asyncio.run(collect()) == ["live chunk"]
    assert client.models.generated_models == [settings.gemini_model, settings.gemini_model]

    class BrokenStreamModels(FakeModels):
        async def generate_content_stream(self, **kwargs):
            self.generated_models.append(kwargs["model"])
            async def chunks():
                yield SimpleNamespace(text="first")
                raise transient_error(504)
            return chunks()
    broken = FakeClient()
    broken.models = BrokenStreamModels()
    broken.aio.models = broken.models
    provider = GeminiProvider(api_key="test-key", client=broken)
    async def collect_broken():
        return [part async for part in provider.stream_answer("Question", [], [])]
    with pytest.raises(RuntimeError, match="interrupted after streaming began"):
        asyncio.run(collect_broken())
    assert broken.models.generated_models == [settings.gemini_model]


def test_gemini_embeddings_keep_pgvector_dimension_and_query_task():
    client = FakeClient()
    provider = GeminiProvider(api_key="test-key", client=client)
    vectors = asyncio.run(provider.embed(["actual query"], task_type="RETRIEVAL_QUERY"))
    assert len(vectors) == 1 and len(vectors[0]) == 384
    assert client.models.embedding["config"].task_type == "RETRIEVAL_QUERY"


def test_sdk_retries_are_disabled_so_provider_attempt_limit_is_exact(monkeypatch):
    captured = {}

    def fake_client(**kwargs):
        captured.update(kwargs)
        return FakeClient()

    monkeypatch.setattr(providers.genai, "Client", fake_client)
    GeminiProvider(api_key="test-key")
    retry_options = captured["http_options"].retry_options
    assert retry_options.attempts == 1


def test_live_interaction_uses_server_locked_config_and_returns_only_scoped_token(monkeypatch):
    calls = {}

    class FakeAuthTokens:
        async def create(self, interaction_id, **kwargs):
            calls["token_interaction_id"] = interaction_id
            calls["token_options"] = kwargs
            return SimpleNamespace(auth_token="auth_tokens/temporary", expires_at="2030-01-01T00:20:00Z")

    class FakeInteractions:
        auth_tokens = FakeAuthTokens()

        async def create(self, **kwargs):
            calls["interaction"] = kwargs
            return SimpleNamespace(id="interaction-1")

    provider = GeminiProvider(api_key="test-only-key", client=FakeClient())
    provider.client.aio.interactions = FakeInteractions()
    monkeypatch.setattr(settings, "gemini_live_model", "gemini-live-1")
    result = asyncio.run(provider.create_live_interaction([
        {"role": "user", "content": "What is our refund policy?"},
        {"role": "assistant", "content": "I can search your organization knowledge."},
    ]))
    request = calls["interaction"]
    assert request["model"] == "gemini-live-1"
    assert request["store"] is False
    assert request["generation_config"]["response_modalities"] == ["AUDIO"]
    assert request["generation_config"]["speech_config"]["voice"] == "Fola"
    assert request["input_mode"] == "silent"
    assert "What is our refund policy?" in request["input"]
    assert request["tools"][0]["name"] == "search_company_knowledge"
    assert calls["token_interaction_id"] == "interaction-1"
    assert calls["token_options"]["api_version"] == "v1beta"
    assert result == {"interactionId": "interaction-1", "authToken": "auth_tokens/temporary", "expiresAt": "2030-01-01T00:20:00Z"}


@pytest.mark.asyncio
async def test_live_session_route_requires_gemini_live_capability(monkeypatch):
    class FakeProvider:
        async def create_live_interaction(self, history, user_name=None, memories=None):
            return {"interactionId": "int-1", "authToken": "auth_tokens/temp"}

    monkeypatch.setattr(main, "get_provider", FakeProvider)
    response = await main.create_voice_session(main.VoiceSessionRequest(history=[{"role": "user", "content": "hello"}]))
    assert response["interactionId"] == "int-1"

    class NonLiveProvider:
        pass

    monkeypatch.setattr(main, "get_provider", NonLiveProvider)
    with pytest.raises(main.HTTPException) as failure:
        await main.create_voice_session(main.VoiceSessionRequest())
    assert failure.value.status_code == 503


@pytest.mark.asyncio
async def test_live_knowledge_search_keeps_server_supplied_tenant(monkeypatch):
    calls = []

    async def fake_retrieve(organization_id, query, limit):
        calls.append((organization_id, query, limit))
        return [{"id": "chunk-1", "documentId": "doc-1", "fileName": "policy.txt", "text": "Refunds are available for 30 days.", "distance": 0.1}]

    monkeypatch.setattr(main, "retrieve", fake_retrieve)
    response = await main.search_voice_knowledge(main.KnowledgeSearchRequest(organization_id="tenant-a", query="refund policy"))
    assert calls == [("tenant-a", "refund policy", 3)]
    assert response["knowledge_used"] is True
    assert response["sources"][0]["documentId"] == "doc-1"


@pytest.mark.asyncio
@pytest.mark.parametrize("retrieved", [[], [{
    "id": "chunk-1", "documentId": "doc-1", "fileName": "guide.txt",
    "text": "Company policy text", "distance": 0.1,
}]])
async def test_assistant_answers_with_or_without_retrieval(monkeypatch, retrieved):
    seen = {}

    async def fake_retrieve(organization_id, question):
        return retrieved

    class FakeProvider:
        mode = "gemini-generated"

        async def answer(self, question, context, history):
            seen.update(question=question, context=context, history=history)
            return "A useful answer from Gemini."

    monkeypatch.setattr(main, "retrieve", fake_retrieve)
    monkeypatch.setattr(main, "get_provider", FakeProvider)
    question = "What is our company policy?" if retrieved else "What should I know?"
    result = await main.ask(main.AskRequest(
        organization_id="tenant-1",
        question=question,
        history=[{"role": "user", "content": "Hi"}],
    ))
    assert result["answer"] == "A useful answer from Gemini."
    assert result["knowledge_used"] is bool(retrieved)
    assert bool(result["sources"]) is bool(retrieved)
    assert seen["question"] == question
    assert seen["history"] == [{"role": "user", "content": "Hi"}]
    assert bool(seen["context"]) is bool(retrieved)


@pytest.mark.asyncio
async def test_general_question_skips_embedding_retrieval(monkeypatch):
    calls = []
    async def fake_retrieve(*args):
        calls.append(args)
        return []
    class FakeProvider:
        mode = "gemini-generated"
        async def answer(self, question, context, history): return "General answer"
    monkeypatch.setattr(main, "retrieve", fake_retrieve)
    monkeypatch.setattr(main, "get_provider", FakeProvider)
    result = await main.ask(main.AskRequest(organization_id="tenant-a", question="Explain photosynthesis"))
    assert result["answer"] == "General answer"
    assert calls == []


@pytest.mark.asyncio
async def test_company_followup_uses_rag_and_stream_sends_deltas(monkeypatch):
    calls = []
    async def fake_retrieve(org, question):
        calls.append(org)
        return [{"id":"chunk", "documentId":"doc", "fileName":"policy.md", "text":"Relevant policy", "distance":0.1}]
    class FakeProvider:
        mode = "gemini-generated"
        async def stream_answer(self, question, context, history):
            yield "First "
            yield "token"
    monkeypatch.setattr(main, "retrieve", fake_retrieve)
    monkeypatch.setattr(main, "get_provider", FakeProvider)
    response = await main.ask(main.AskRequest(
        organization_id="tenant-b", question="What about that?",
        history=[{"role":"user", "content":"What is our refund policy?"}],
    ), "text/event-stream")
    body = "".join([chunk async for chunk in response.body_iterator])
    assert calls == ["tenant-b"]
    assert '"text": "First "' in body and '"text": "token"' in body
    assert '"type": "done"' in body


@pytest.mark.asyncio
async def test_assistant_includes_user_identity_and_memories_without_caching(monkeypatch):
    seen = {}
    cache_calls = []

    async def fake_get_cache(*args):
        cache_calls.append(args)
        return "cached-wrong-user"

    class FakeProvider:
        mode = "gemini-generated"

        async def answer(self, question, context, history):
            seen["context"] = context
            return "Your name is Muhib Khan."

    monkeypatch.setattr(main, "get_general_answer", fake_get_cache)
    monkeypatch.setattr(main, "get_provider", FakeProvider)
    result = await main.ask(main.AskRequest(
        organization_id="tenant-a",
        question="What is my name?",
        user_name="Muhib Khan",
        memories=["Prefers concise TypeScript examples"],
    ))
    assert result["answer"] == "Your name is Muhib Khan."
    assert cache_calls == []
    assert any("Muhib Khan" in item and "Prefers concise TypeScript examples" in item for item in seen["context"])
