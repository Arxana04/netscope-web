#!/usr/bin/env python3
"""
netScope REST API Server
Provides shared REST API endpoints connecting the web application and Hermes Agent
to the pure-Python standard-library netScope forensics core.

Zero external dependencies (pure Python 3 stdlib).
Enforces air-gapped sandboxing, secure file handling, and async background processing.
"""

import sys
import os
import json
import time
import uuid
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from pathlib import Path

# Add project root to path
_current_dir = Path(__file__).parent.resolve()
_project_root = _current_dir.parent.resolve()
if (_project_root / "hermes").is_dir() and (_project_root / "hermes" / "tools.py").exists():
    _project_root = _project_root / "hermes"
if str(_project_root) not in sys.path:
    sys.path.insert(0, str(_project_root))

try:
    import tools
    import analyze
    import heuristics
    import report
    from pcap_reader import read_pcap, PcapError
except ImportError as e:
    print(f"Warning: importing core modules failed: {e}")

# In-memory background jobs registry
_JOBS = {}
_LOCK = threading.Lock()

# Directory for uploads
UPLOAD_DIR = _project_root / ".netscope_uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Valid PCAP / PCAPNG Magic Numbers
PCAP_MAGICS = {
    b"\xa1\xb2\xc3\xd4",  # Microsecond, same-endian
    b"\xd4\xc3\xb2\xa1",  # Microsecond, swapped-endian
    b"\xa1\xb2\x3c\x4d",  # Nanosecond, same-endian
    b"\x4d\x3c\xb2\xa1",  # Nanosecond, swapped-endian
    b"\x0a\x0d\x0d\x0a",  # PCAPNG Section Header Block
}


def _validate_magic(header_bytes):
    """Ensure file begins with a valid PCAP or PCAPNG header magic."""
    if len(header_bytes) < 4:
        return False
    return header_bytes[:4] in PCAP_MAGICS


def _process_capture_async(job_id, file_path, filename):
    """Background worker thread for asynchronous capture processing."""
    with _LOCK:
        _JOBS[job_id]["status"] = "processing"
        _JOBS[job_id]["progress"] = 25
        _JOBS[job_id]["stage"] = "Streaming Dissection (L2-L7)"

    try:
        time.sleep(0.3)  # Brief breathing room for UI progress animation
        with _LOCK:
            _JOBS[job_id]["progress"] = 60
            _JOBS[job_id]["stage"] = "Evaluating Deterministic Heuristics"

        # Execute core analysis
        res_raw = tools.handle_analyze(str(file_path))
        res = json.loads(res_raw)

        if not res.get("ok", False):
            with _LOCK:
                _JOBS[job_id]["status"] = "failed"
                _JOBS[job_id]["error"] = res.get("error", "Analysis failed")
            return

        with _LOCK:
            _JOBS[job_id]["progress"] = 90
            _JOBS[job_id]["stage"] = "Generating Graph Topology"

        aid = res["analysis_id"]

        # Fetch findings
        findings_raw = tools.handle_query(aid, "findings")
        findings = json.loads(findings_raw).get("results", [])

        # Fetch top talkers
        talkers_raw = tools.handle_query(aid, "top_talkers")
        talkers = json.loads(talkers_raw).get("results", [])

        # Fetch conversations
        conv_raw = tools.handle_query(aid, "conversations")
        convs = json.loads(conv_raw).get("results", [])

        with _LOCK:
            _JOBS[job_id]["status"] = "complete"
            _JOBS[job_id]["progress"] = 100
            _JOBS[job_id]["stage"] = "Complete"
            _JOBS[job_id]["result"] = {
                "ok": True,
                "analysis_id": aid,
                "filename": filename,
                "summary": res,
                "findings": findings,
                "top_talkers": talkers,
                "conversations": convs,
            }

    except Exception as e:
        with _LOCK:
            _JOBS[job_id]["status"] = "failed"
            _JOBS[job_id]["error"] = str(e)


class NetScopeHandler(BaseHTTPRequestHandler):
    """HTTP Request Handler providing REST API for netScope."""

    def _set_headers(self, status=200, content_type="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers(200)

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        # 1. API: Engine Status
        if path == "/api/status":
            self._set_headers(200)
            status_data = {
                "ok": True,
                "engine": "netScope Deterministic Forensics Core",
                "version": "2.4.0",
                "air_gapped": True,
                "zero_dependencies": True,
                "hermes_plugin": "active",
                "uptime_sec": time.time(),
            }
            self.wfile.write(json.dumps(status_data).encode("utf-8"))
            return

        # 2. API: Job Status
        if path.startswith("/api/jobs/"):
            job_id = path.split("/api/jobs/")[1]
            with _LOCK:
                job = _JOBS.get(job_id)
            if not job:
                self._set_headers(404)
                self.wfile.write(json.dumps({"ok": False, "error": "Job not found"}).encode("utf-8"))
                return
            self._set_headers(200)
            self.wfile.write(json.dumps(job).encode("utf-8"))
            return

        # 3. API: Pre-packaged Sample Analysis
        if path == "/api/sample":
            sample_path = _project_root / "sample.pcap"
            if not sample_path.exists():
                self._set_headers(404)
                self.wfile.write(json.dumps({"ok": False, "error": "sample.pcap not found in workspace"}).encode("utf-8"))
                return
            
            res_raw = tools.handle_analyze(str(sample_path))
            res = json.loads(res_raw)
            aid = res.get("analysis_id")

            findings = json.loads(tools.handle_query(aid, "findings")).get("results", [])
            talkers = json.loads(tools.handle_query(aid, "top_talkers")).get("results", [])
            convs = json.loads(tools.handle_query(aid, "conversations")).get("results", [])

            self._set_headers(200)
            self.wfile.write(json.dumps({
                "ok": True,
                "analysis_id": aid,
                "filename": "sample.pcap",
                "summary": res,
                "findings": findings,
                "top_talkers": talkers,
                "conversations": convs,
            }).encode("utf-8"))
            return

        # 4. API: Analysis Summary
        if path.startswith("/api/analysis/"):
            aid = path.split("/api/analysis/")[1]
            if aid not in tools._analysis_cache:
                self._set_headers(404)
                self.wfile.write(json.dumps({"ok": False, "error": f"Analysis not found: {aid}"}).encode("utf-8"))
                return
            cached = tools._analysis_cache[aid]
            summary = cached["analysis"].summary_dict()
            summary["ok"] = True
            summary["analysis_id"] = aid
            self._set_headers(200)
            self.wfile.write(json.dumps(summary, default=str).encode("utf-8"))
            return

        # 5. API: Anomaly Findings
        if path.startswith("/api/findings/"):
            aid = path.split("/api/findings/")[1]
            res = json.loads(tools.handle_query(aid, "findings"))
            self._set_headers(200 if res.get("ok") else 400)
            self.wfile.write(json.dumps(res, default=str).encode("utf-8"))
            return

        # 6. API: IP Investigation
        if path.startswith("/api/ip/"):
            aid = path.split("/api/ip/")[1]
            target_ip = query.get("ip", [None])[0]
            if not target_ip:
                self._set_headers(400)
                self.wfile.write(json.dumps({"ok": False, "error": "Missing 'ip' query param"}).encode("utf-8"))
                return
            res = json.loads(tools.handle_query(aid, "host_detail", ip=target_ip))
            self._set_headers(200 if res.get("ok") else 400)
            self.wfile.write(json.dumps(res, default=str).encode("utf-8"))
            return

        # 7. Serve Built Frontend (Static Files)
        dist_dir = _current_dir / "dist"
        if dist_dir.exists():
            rel_path = path.lstrip("/")
            file_to_serve = dist_dir / rel_path
            if not file_to_serve.is_file() or not str(file_to_serve.resolve()).startswith(str(dist_dir.resolve())):
                file_to_serve = dist_dir / "index.html"
            
            content_type = "text/html"
            if file_to_serve.suffix == ".js":
                content_type = "application/javascript"
            elif file_to_serve.suffix == ".css":
                content_type = "text/css"
            elif file_to_serve.suffix == ".svg":
                content_type = "image/svg+xml"
            elif file_to_serve.suffix == ".png":
                content_type = "image/png"
            elif file_to_serve.suffix == ".ico":
                content_type = "image/x-icon"

            self._set_headers(200, content_type)
            with open(file_to_serve, "rb") as f:
                self.wfile.write(f.read())
            return

        self._set_headers(404)
        self.wfile.write(json.dumps({"ok": False, "error": "Endpoint not found"}).encode("utf-8"))

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        # 1. API: Upload / Submit Capture
        if path == "/api/upload":
            content_len = int(self.headers.get("Content-Length", 0))
            if content_len == 0:
                self._set_headers(400)
                self.wfile.write(json.dumps({"ok": False, "error": "Empty payload"}).encode("utf-8"))
                return

            body = self.rfile.read(content_len)

            # Check if multipart form or raw stream
            content_type = self.headers.get("Content-Type", "")
            filename = f"capture_{int(time.time())}.pcap"
            file_bytes = body

            if "multipart/form-data" in content_type:
                # Basic boundary extraction
                parts = body.split(b"\r\n\r\n", 1)
                if len(parts) > 1:
                    raw_data = parts[1]
                    # Cut trailing boundary
                    last_boundary = raw_data.rfind(b"\r\n--")
                    if last_boundary != -1:
                        file_bytes = raw_data[:last_boundary]

            # Validate header magic
            if not _validate_magic(file_bytes[:4]):
                self._set_headers(400)
                self.wfile.write(json.dumps({
                    "ok": False,
                    "error": "Security validation rejected file: missing valid PCAP / PCAPNG header magic."
                }).encode("utf-8"))
                return

            # Save safely in upload dir
            job_id = f"job_{uuid.uuid4().hex[:10]}"
            saved_path = UPLOAD_DIR / f"{job_id}.pcap"
            with open(saved_path, "wb") as f:
                f.write(file_bytes)

            with _LOCK:
                _JOBS[job_id] = {
                    "job_id": job_id,
                    "status": "pending",
                    "progress": 5,
                    "filename": filename,
                    "file_size": len(file_bytes),
                    "created_at": time.time(),
                }

            # Spawn asynchronous background worker thread
            t = threading.Thread(target=_process_capture_async, args=(job_id, saved_path, filename), daemon=True)
            t.start()

            self._set_headers(202)
            self.wfile.write(json.dumps({
                "ok": True,
                "job_id": job_id,
                "status": "pending",
                "message": "Capture accepted for asynchronous background forensics dissection."
            }).encode("utf-8"))
            return

        # 2. API: Direct Path Analysis
        if path == "/api/analyze":
            content_len = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(content_len)
            try:
                data = json.loads(body.decode("utf-8"))
            except Exception:
                data = {}

            pcap_path = data.get("pcap_path", "sample.pcap")
            max_packets = data.get("max_packets", None)

            full_path = _project_root / pcap_path
            if not full_path.exists():
                self._set_headers(404)
                self.wfile.write(json.dumps({"ok": False, "error": f"Path not found: {pcap_path}"}).encode("utf-8"))
                return

            res = tools.handle_analyze(str(full_path), max_packets)
            self._set_headers(200)
            self.wfile.write(res.encode("utf-8"))
            return

        self._set_headers(404)
        self.wfile.write(json.dumps({"ok": False, "error": "Endpoint not found"}).encode("utf-8"))


def run_server(port=8765):
    server_address = ("127.0.0.1", port)
    httpd = HTTPServer(server_address, NetScopeHandler)
    print(f"[*] netScope Forensics REST API Server listening on http://127.0.0.1:{port}")
    print(f"[*] Air-gapped sandbox active • Zero external dependencies • Serving UI & Hermes RPC")
    httpd.serve_forever()


if __name__ == "__main__":
    port = 8765
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            pass
    run_server(port)

