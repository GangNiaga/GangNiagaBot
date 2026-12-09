"""Regression tests for fresh session re-seeding in `src/whole_thread.py`.

Verifies that a newly built harness session (`built == True`) always starts with empty
`forwarded_prompts` and `_Held()` even when a diagnostic session snapshot already exists on disk,
so conversation history is replayed rather than skipped and retried prompts are never dropped.
"""

from __future__ import annotations

import asyncio
import importlib
import sys
import types
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

import pytest

AGENT_ROOT = Path(__file__).resolve().parents[1]


@dataclass
class _FakeMessage:
    id: str
    role: str
    content: Any

    def model_dump(self, by_alias: bool = True, exclude_none: bool = True) -> dict[str, Any]:
        return {"id": self.id, "role": self.role, "content": self.content}


@dataclass
class _FakeInput:
    thread_id: str
    messages: list[_FakeMessage]


class _FakeSession:
    def __init__(self) -> None:
        self.forwarded_prompts: set[str] = set()
        self.lock = asyncio.Lock()


class _FakeSessionManager:
    def __init__(self, **kwargs: Any) -> None:
        self._lock = asyncio.Lock()
        self._sessions: dict[str, _FakeSession] = {}

    async def get_or_create(self, thread_id, *, signature, factory, bridge_factory=None):
        session = self._sessions.get(thread_id)
        if session is None:
            factory(None, None)
            session = _FakeSession()
            self._sessions[thread_id] = session
        return session

    async def _close_locked(self, thread_id: str) -> None:
        self._sessions.pop(thread_id, None)


class _FakeAntigravityAgent:
    def __init__(self, **kwargs: Any) -> None:
        self._system_instructions = kwargs.get("system_instructions")
        self.session_manager = kwargs.get("session_manager")

    async def run(self, input_data: _FakeInput):
        session = await self.session_manager.get_or_create(
            input_data.thread_id,
            signature="sig",
            factory=lambda bridge, prev: None,
        )
        prompt, prompt_id = self._extract_prompt(input_data, session)
        if prompt is not None and prompt_id is not None:
            session.forwarded_prompts.add(prompt_id)
        yield types.SimpleNamespace(type="TEXT_MESSAGE_START", message_id="a_streamed")

    def _extract_prompt(self, input_data: _FakeInput, session: _FakeSession):
        users = [m for m in input_data.messages if m.role == "user"]
        if not users:
            return None, None
        newest = users[-1]
        if newest.id in session.forwarded_prompts:
            return None, None
        return newest.content, newest.id


def _load_whole_thread(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """Import `src.whole_thread` against minimal SDK stubs and an isolated session dir."""
    pkg = types.ModuleType("ag_ui_antigravity")
    pkg.AntigravityAgent = _FakeAntigravityAgent

    agent_mod = types.ModuleType("ag_ui_antigravity.agent")
    agent_mod._message_prompt = lambda content: content

    sm_mod = types.ModuleType("ag_ui_antigravity.session_manager")
    sm_mod.SessionManager = _FakeSessionManager

    bridge_mod = types.ModuleType("ag_ui_antigravity.ui_bridge")
    bridge_mod.UIBridge = object

    monkeypatch.setitem(sys.modules, "ag_ui_antigravity", pkg)
    monkeypatch.setitem(sys.modules, "ag_ui_antigravity.agent", agent_mod)
    monkeypatch.setitem(sys.modules, "ag_ui_antigravity.session_manager", sm_mod)
    monkeypatch.setitem(sys.modules, "ag_ui_antigravity.ui_bridge", bridge_mod)
    monkeypatch.syspath_prepend(str(AGENT_ROOT))
    monkeypatch.delitem(sys.modules, "src.whole_thread", raising=False)

    module = importlib.import_module("src.whole_thread")
    monkeypatch.setattr(module, "SESSION_STATE_DIR", tmp_path / "sessions")
    return module


def test_fresh_session_re_seeds_full_history_even_with_persisted_snapshot(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    wt = _load_whole_thread(monkeypatch, tmp_path)

    # Simulate a snapshot persisted from a previous process before restart:
    # `seed_prompt` ("u1") is inside `seeded_users` ({"u1"}), matching L508-L512.
    wt._save_session_state(
        "thread-restart",
        {
            "seed_prompt": "u1",
            "seeded": ["u1", "a1"],
            "seeded_users": ["u1"],
            "rows": [],
            "streamed": ["a1"],
            "said": ["a1"],
        },
    )

    messages = [
        _FakeMessage(id="u1", role="user", content="EARLIER_CONTEXT_TOKEN"),
        _FakeMessage(id="a1", role="assistant", content="EARLIER_ANSWER_TOKEN"),
        _FakeMessage(id="u2", role="user", content="LATEST_QUESTION_TOKEN"),
    ]
    agent = wt.OpenBotAntigravityAgent()
    wt._run_instructions.set("")
    wt._run_messages.set(tuple(messages))

    session = asyncio.run(
        agent.session_manager.get_or_create(
            "thread-restart",
            signature="sig",
            factory=lambda bridge, prev: None,
        )
    )

    # Fresh harness session MUST start clean and unseeded.
    assert session.forwarded_prompts == set()
    assert wt._seeded(session) is False

    prompt, prompt_id = agent._extract_prompt(
        _FakeInput(thread_id="thread-restart", messages=messages), session
    )
    assert prompt_id == "u2"
    assert isinstance(prompt, str)
    assert "EARLIER_CONTEXT_TOKEN" in prompt
    assert "EARLIER_ANSWER_TOKEN" in prompt
    assert "LATEST_QUESTION_TOKEN" in prompt


def test_fresh_session_does_not_drop_retried_prompt_present_in_snapshot(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    wt = _load_whole_thread(monkeypatch, tmp_path)
    wt._save_session_state(
        "thread-retry",
        {
            "seed_prompt": "u1",
            "seeded": ["u1"],
            "seeded_users": ["u1"],
            "rows": [],
            "streamed": [],
            "said": [],
        },
    )

    messages = [_FakeMessage(id="u1", role="user", content="RETRY_ME")]
    agent = wt.OpenBotAntigravityAgent()
    wt._run_instructions.set("")
    wt._run_messages.set(tuple(messages))

    session = asyncio.run(
        agent.session_manager.get_or_create(
            "thread-retry",
            signature="sig",
            factory=lambda bridge, prev: None,
        )
    )
    prompt, prompt_id = agent._extract_prompt(
        _FakeInput(thread_id="thread-retry", messages=messages), session
    )
    assert prompt == "RETRY_ME"
    assert prompt_id == "u1"


def test_retire_does_not_overwrite_snapshot_and_empty_thread_id_is_ignored(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    wt = _load_whole_thread(monkeypatch, tmp_path)

    # Empty thread_id must never write a file.
    wt._save_session_state("", {"seed_prompt": "u1"})
    assert wt._load_session_state("") is None
    assert not (tmp_path / "sessions").exists()

    # Good snapshot on disk must not be overwritten by retiring a diverged session.
    wt._save_session_state("thread-div", {"seed_prompt": "good"})
    sm = wt._FreshSessions()
    stale = asyncio.run(
        sm.get_or_create("thread-div", signature="sig", factory=lambda b, p: None)
    )
    stale.openbot_held.seed_prompt = "stale-diverged"
    asyncio.run(sm._retire("thread-div", stale))

    loaded = wt._load_session_state("thread-div")
    assert loaded is not None
    assert loaded["seed_prompt"] == "good"


def test_run_persists_diagnostic_snapshot_for_non_empty_thread(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
):
    wt = _load_whole_thread(monkeypatch, tmp_path)
    agent = wt.OpenBotAntigravityAgent()
    messages = [_FakeMessage(id="u1", role="user", content="HELLO")]

    async def _collect():
        return [
            ev
            async for ev in agent.run(
                _FakeInput(thread_id="thread-run", messages=messages)
            )
        ]

    events = asyncio.run(_collect())
    assert len(events) == 1

    saved = wt._load_session_state("thread-run")
    assert saved is not None
    assert saved["seed_prompt"] == "u1"
    assert saved["seeded_users"] == ["u1"]
    assert "a_streamed" in saved["said"]
