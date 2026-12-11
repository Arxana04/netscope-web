"""Read-only NetScope tools for Hermes Agent."""
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    """Keep tool requests on the explicitly configured local origin."""

    def redirect_request(self, requ, fp, code, msg, headers, newurl):
        return None


OPENER = build_opener(ProxyHandler({}), NoRedirect())
PAGING = {
    "page": {"type": "integer", "minimum": 1, "description": "Page number, starting at 1"},
    "limit": {"type": "integer", "minimum": 1, "maximum": 100, "description": "Maximum items to return"},
}
CAPTURE = {"captureId": {"type": "string", "description": "Local capture UUID"}}
WINDOW = {
    "from": {"type": "number", "description": "Window start in Unix milliseconds"},
    "to": {"type": "number", "description": "Window end in Unix milliseconds"},
    "bucket": {"type": "integer", "minimum": 1, "maximum": 86400, "description": "Requested bucket width in seconds"},
}
SEVERITIES = ["informational", "low", "medium", "high", "critical"]
DETECTORS = ["portScan", "beaconing", "trafficSpike", "dnsAnomaly", "cleartext",
             "suspiciousConnection", "tcpAnomaly", "hostRisk"]
TOOLS = {
    "list_captures": ("List local capture files and processing states.", PAGING, []),
    "get_capture_overview": ("Read measured capture totals, protocol breakdown, and activity.",
                             CAPTURE, ["captureId"]),
    "list_findings": ("List stored detection findings with optional filters.", {
        **CAPTURE, **PAGING, "severity": {"type": "string", "enum": SEVERITIES},
        "type": {"type": "string", "enum": DETECTORS},
        "confidence": {"type": "string", "enum": ["low", "medium", "high"]},
        "host": {"type": "string", "description": "Observed IP address"},
    }, ["captureId"]),
    "explain_finding": ("Read the measured evidence, threshold, reasoning and legitimate explanations for a finding.", {
        **CAPTURE, "findingId": {"type": "string", "description": "Finding ID from list_findings"},
    }, ["captureId", "findingId"]),
    "get_host": ("Read profile statistics and associated findings for an observed host.", {
        **CAPTURE, "hostId": {"type": "string", "description": "Observed IP address"},
    }, ["captureId", "hostId"]),
    "query_flows": ("Read bidirectional observed conversations, optionally filtered by endpoint, protocol, or port.", {
        **CAPTURE, **PAGING,
        "host": {"type": "string", "description": "IP address of either endpoint"},
        "peer": {"type": "string", "description": "IP address of the other endpoint"},
        "protocol": {"type": "string", "enum": ["TCP", "UDP", "DNS", "ICMP", "ARP", "Other"]},
        "port": {"type": "integer", "minimum": 0, "maximum": 65535},
    }, ["captureId"]),
    "get_dns_activity": ("Read observed DNS query and response metadata.", {
        **CAPTURE, **PAGING, "domain": {"type": "string", "description": "Domain substring"},
    }, ["captureId"]),
    "get_timeline_window": ("Read timestamped activity buckets and finding markers for plotting.", {
        **CAPTURE, **PAGING, **WINDOW,
    }, ["captureId"]),
    "generate_report": ("Return an offline investigation report as structured JSON with a paginated findings section.", {
        **CAPTURE, **PAGING,
    }, ["captureId"]),
}


def call(action, arguments):
    if action not in TOOLS:
        return json.dumps({"success": False, "error": {"message": "Unknown NetScope tool"}})
    _, fields, required = TOOLS[action]
    if set(required) - arguments.keys() or arguments.keys() - fields.keys():
        return json.dumps({"success": False, "error": {"message": "Check the tool parameters"}})
    try:
        origin = urlsplit(os.environ.get("NETSCOPE_API_URL", "http://127.0.0.1:4310"))
        if (origin.scheme != "http" or origin.hostname not in ("127.0.0.1", "::1")
                or origin.username or origin.password or origin.query or origin.fragment or origin.path not in ("", "/")):
            raise ValueError("NETSCOPE_API_URL must be a loopback HTTP origin")
        params = {**arguments}
        if "limit" in fields:
            params["limit"] = max(1, min(100, int(params.get("limit", 20))))
        url = f"{origin.scheme}://{origin.netloc}/api/v1/hermes/{action}?{urlencode(params)}"
        headers = {"Accept": "application/json"}
        token = os.environ.get("NETSCOPE_ACCESS_TOKEN")
        if token:
            headers["Authorization"] = f"Bearer {token}"
        request = Request(url, headers=headers, method="GET")
        with OPENER.open(request, timeout=10) as response:
            return json.dumps(json.loads(response.read(8 * 1024 * 1024)))
    except HTTPError as error:
        try:
            return json.dumps(json.loads(error.read(8192)))
        except (ValueError, OSError):
            return json.dumps({"success": False, "error": {"message": f"NetScope returned HTTP {error.code}"}})
    except (URLError, OSError, ValueError, TypeError) as error:
        return json.dumps({"success": False, "error": {"message": str(error)}})


def register(ctx):
    for action, (description, fields, required) in TOOLS.items():
        name = f"netscope_{action}"
        schema = {
            "name": name,
            "description": description,
            "parameters": {
                "type": "object", "properties": fields, "required": required,
                "additionalProperties": False,
            },
        }

        def handler(params, _action=action, **_kwargs):
            return call(_action, params)

        ctx.register_tool(name=name, toolset="netscope", schema=schema, handler=handler)
