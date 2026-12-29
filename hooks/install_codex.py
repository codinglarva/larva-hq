#!/usr/bin/env python3
"""Larva HQ 훅을 Codex 사용자 설정(~/.codex/hooks.json)에 등록한다. 여러 번 실행해도 된다.

사용: python3 hooks/install_codex.py
"""
import getpass
import json
import os
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get("LARVA_HQ_HOME") or Path.home() / ".config" / "larva-hq")
CODEX = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
INGEST = "https://wiyjolrsxeenmsutdbxl.supabase.co/functions/v1/ingest"
ROLES = "analyst|architect|designer|implementer|verifier|reviewer"
# 역할 이름으로 거르는 훅과, 도구 이름으로 걸러서 스크립트가 역할을 확인하는 훅
EVENTS = {"SubagentStart": ROLES, "SubagentStop": ROLES, "PermissionRequest": None, "PostToolUse": None}


def install_script():
    HOME.mkdir(parents=True, exist_ok=True)
    target = HOME / "report.py"
    shutil.copyfile(HERE / "report.py", target)
    return target


def install_config(ask):
    """설정 파일을 만든다. 이미 있으면 별칭은 두고, 새 키를 입력했을 때만 키를 바꾼다."""
    path = HOME / "config.json"
    if path.exists():
        key = ask("수집 키(INGEST_KEY, 그대로 두려면 Enter): ").strip()
        if key:
            config = json.loads(path.read_text(encoding="utf-8"))
            config["key"] = key
            path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return path, "키를 바꿈" if key else "기존 것 유지"
    key = ask("수집 키(INGEST_KEY): ").strip()
    if not key:
        raise SystemExit("수집 키가 비어 있어 중단합니다.")
    path.touch(mode=0o600)
    path.write_text(json.dumps({"url": INGEST, "key": key, "projects": {}}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path, "새로 만듦"


def register(script):
    """기존 훅은 그대로 두고 Larva HQ 훅만 넣거나 바꾼다."""
    path = CODEX / "hooks.json"
    data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    hooks = data.setdefault("hooks", {})
    # 설치에 쓴 Python의 전체 경로를 적는다. Windows에는 python3 명령이 없을 수 있다.
    command = f'"{sys.executable}" "{script}"'
    for event, matcher in EVENTS.items():
        groups = []
        for old in hooks.get(event, []):
            rest = [h for h in old.get("hooks", []) if not str(h.get("command", "")).endswith(f'"{script}"')]
            if rest == old.get("hooks", []):
                groups.append(old)
            elif rest:
                groups.append({**old, "hooks": rest})
        group = {"hooks": [{"type": "command", "command": command, "async": True, "timeout": 5}]}
        if matcher:
            group["matcher"] = matcher
        hooks[event] = groups + [group]
    CODEX.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path


def main():
    script = install_script()
    config, change = install_config(getpass.getpass)
    hooks = register(script)
    print(f"훅 스크립트: {script}")
    print(f"설정 파일: {config} ({change})")
    print(f"Codex 훅 등록: {hooks}")
    print("다음: 설정 파일의 projects에 폴더와 공개 별칭을 적고, Codex에서 /hooks 로 새 훅을 신뢰하세요.")


if __name__ == "__main__":
    main()
