#!/usr/bin/env python3
"""에이전트 훅 입력에서 역할과 상태만 골라 Larva HQ 수집 함수로 보낸다.

Codex와 Claude Code의 훅이 stdin으로 주는 JSON을 읽는다. 프롬프트, 경로, 파일 이름은 보내지 않는다.
어떤 경우에도 출력 없이 0으로 끝나 에이전트 세션을 막지 않는다.
"""
import hashlib
import json
import os
import sys
import urllib.request
from pathlib import Path

ROLES = ("analyst", "architect", "designer", "implementer", "verifier", "reviewer")
REVIEWING = ("verifier", "reviewer")
HIDDEN = "비공개 프로젝트"
HOME = Path(os.environ.get("LARVA_HQ_HOME") or Path.home() / ".config" / "larva-hq")


def session_hash(event):
    """부모 세션 ID와 에이전트 ID의 해시. 같은 역할을 동시에 여러 번 불러도 따로 센다."""
    raw = f"{event.get('session_id', '')}:{event.get('agent_id', '')}"
    return hashlib.sha256(raw.encode()).hexdigest()[:32]


def alias(cwd, projects):
    """별칭표에서 cwd를 품는 가장 긴 폴더의 별칭. 없으면 폴더 이름을 드러내지 않는다."""
    try:
        here = Path(cwd).expanduser().resolve()
    except (OSError, RuntimeError, TypeError, ValueError):
        return HIDDEN
    best = None
    for folder, name in projects.items():
        root = Path(folder).expanduser().resolve()
        if (here == root or root in here.parents) and (best is None or len(root.parts) > best[0]):
            best = (len(root.parts), name)
    return best[1] if best else HIDDEN


def status_of(event, waiting):
    """보낼 상태. 보낼 것이 없으면 None. waiting은 이 세션의 입력 대기 표시 파일이다."""
    active = "review" if event["agent_type"] in REVIEWING else "working"
    name = event.get("hook_event_name")
    if name == "SubagentStart":
        waiting.unlink(missing_ok=True)
        return active
    if name == "SubagentStop":
        waiting.unlink(missing_ok=True)
        return "done"
    if name == "PermissionRequest":
        waiting.parent.mkdir(parents=True, exist_ok=True)
        waiting.touch()
        return "waiting"
    if name == "PostToolUse" and waiting.exists():
        waiting.unlink(missing_ok=True)
        return active
    return None


def main():
    event = json.load(sys.stdin)
    if not isinstance(event, dict) or event.get("agent_type") not in ROLES or not event.get("agent_id"):
        return
    session = session_hash(event)
    status = status_of(event, HOME / "state" / session)
    if status is None:
        return
    config = json.loads((HOME / "config.json").read_text(encoding="utf-8"))
    body = {
        "session": session,
        "role": event["agent_type"],
        "status": status,
        "project": alias(event.get("cwd"), config.get("projects", {})),
    }
    request = urllib.request.Request(
        config["url"],
        data=json.dumps(body).encode(),
        headers={"content-type": "application/json", "x-ingest-key": config["key"]},
        method="POST",
    )
    urllib.request.urlopen(request, timeout=3).close()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
