"""python3 -m unittest discover hooks"""
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent


class Server:
    def __enter__(self):
        got = self.got = []

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers["content-length"]))
                got.append((self.headers.get("x-ingest-key"), json.loads(body)))
                self.send_response(201)
                self.end_headers()

            def log_message(self, *args):
                pass

        self.httpd = http.server.HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.httpd.server_port}/ingest"
        return self

    def __exit__(self, *args):
        self.httpd.shutdown()
        self.httpd.server_close()


class ReportTest(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.work = Path(tempfile.mkdtemp()) / "secret-client-app"
        (self.work / "src").mkdir(parents=True)

    def config(self, url, projects=None):
        (self.home / "config.json").write_text(json.dumps({"url": url, "key": "k", "projects": projects or {}}))

    def run_hook(self, **event):
        base = {"session_id": "s1", "agent_id": "a1", "agent_type": "implementer", "cwd": str(self.work / "src"), "tool_input": {"command": "cat /etc/passwd"}}
        done = subprocess.run(
            [sys.executable, str(HERE / "report.py")],
            input=json.dumps({**base, **event}),
            capture_output=True,
            text=True,
            env={**os.environ, "LARVA_HQ_HOME": str(self.home)},
            timeout=10,
        )
        self.assertEqual((done.returncode, done.stdout, done.stderr), (0, "", ""))

    def test_lifecycle_sends_only_role_status_alias_and_hash(self):
        with Server() as server:
            self.config(server.url, {str(self.work): "client-app"})
            self.run_hook(hook_event_name="SubagentStart")
            self.run_hook(hook_event_name="PostToolUse")
            self.run_hook(hook_event_name="PermissionRequest")
            self.run_hook(hook_event_name="PostToolUse")
            self.run_hook(hook_event_name="PostToolUse")
            self.run_hook(hook_event_name="SubagentStop")
        self.assertEqual([body["status"] for _, body in server.got], ["working", "waiting", "working", "done"])
        for key, body in server.got:
            self.assertEqual(key, "k")
            self.assertEqual(sorted(body), ["project", "role", "session", "status"])
            self.assertEqual((body["role"], body["project"]), ("implementer", "client-app"))
            self.assertRegex(body["session"], r"^[0-9a-f]{32}$")
            self.assertNotIn("secret", json.dumps(body))

    def test_reviewing_roles_and_parallel_agents(self):
        with Server() as server:
            self.config(server.url)
            self.run_hook(hook_event_name="SubagentStart", agent_type="verifier")
            self.run_hook(hook_event_name="SubagentStart", agent_type="verifier", agent_id="a2")
        first, second = [body for _, body in server.got]
        self.assertEqual((first["status"], first["project"]), ("review", "비공개 프로젝트"))
        self.assertNotEqual(first["session"], second["session"])

    def test_main_session_and_other_agents_send_nothing(self):
        with Server() as server:
            self.config(server.url)
            self.run_hook(hook_event_name="PermissionRequest", agent_type=None, agent_id=None)
            self.run_hook(hook_event_name="SubagentStart", agent_type="explorer")
            self.run_hook(hook_event_name="Stop")
        self.assertEqual(server.got, [])

    def test_never_blocks_the_session(self):
        self.run_hook(hook_event_name="SubagentStart")  # 설정 파일 없음
        self.config("http://127.0.0.1:9/ingest")  # 닫힌 포트
        self.run_hook(hook_event_name="SubagentStart")
        done = subprocess.run([sys.executable, str(HERE / "report.py")], input="not json", capture_output=True, text=True)
        self.assertEqual((done.returncode, done.stdout, done.stderr), (0, "", ""))


class InstallTest(unittest.TestCase):
    def test_keeps_other_hooks_and_is_repeatable(self):
        root = Path(tempfile.mkdtemp())
        os.environ.update(LARVA_HQ_HOME=str(root / "hq"), CODEX_HOME=str(root / "codex"))
        sys.path.insert(0, str(HERE))
        import install_codex

        mine = {"hooks": [{"type": "command", "command": "echo mine"}]}
        (root / "codex").mkdir()
        (root / "codex" / "hooks.json").write_text(json.dumps({"hooks": {"PostToolUse": [mine]}}))
        for _ in range(2):
            script = install_codex.install_script()
            config, _ = install_codex.install_config(lambda prompt: "secret-key")
            install_codex.register(script)
        hooks = json.loads((root / "codex" / "hooks.json").read_text())["hooks"]
        self.assertEqual(sorted(hooks), ["PermissionRequest", "PostToolUse", "SubagentStart", "SubagentStop"])
        self.assertEqual([len(hooks[e]) for e in sorted(hooks)], [1, 2, 1, 1])
        self.assertEqual(hooks["PostToolUse"][0], mine)
        self.assertIn("implementer", hooks["SubagentStart"][0]["matcher"])
        self.assertEqual(config.stat().st_mode & 0o777, 0o600)
        self.assertEqual(json.loads(config.read_text())["key"], "secret-key")

        path = root / "codex" / "hooks.json"
        data = json.loads(path.read_text())
        data["hooks"]["SubagentStop"][0]["hooks"].append(mine["hooks"][0])
        path.write_text(json.dumps(data))
        install_codex.register(script)
        stop = json.loads(path.read_text())["hooks"]["SubagentStop"]
        self.assertEqual([g["hooks"] for g in stop], [mine["hooks"], data["hooks"]["SubagentStop"][0]["hooks"][:1]])

        saved = json.loads(config.read_text())
        saved["projects"] = {"~/work": "work"}
        config.write_text(json.dumps(saved))
        install_codex.install_config(lambda prompt: "")
        self.assertEqual(json.loads(config.read_text())["key"], "secret-key")
        install_codex.install_config(lambda prompt: "rotated-key")
        self.assertEqual(json.loads(config.read_text()), {**saved, "key": "rotated-key"})
        self.assertEqual(config.stat().st_mode & 0o777, 0o600)


if __name__ == "__main__":
    unittest.main()
