# NetScope tools for Hermes Agent

The Python plugin registers nine read-only tools with Hermes Agent’s `ctx.register_tool` interface. It makes GET requests to the NetScope server on loopback. NetScope computes all statistics and evidence. Use a local Hermes model and local Hermes session when you want tool results to stay on this machine. [Hermes plugin documentation](https://hermesagent.com/docs/user-guide/features/plugins)

## Enable the plugin

With NetScope running, copy [the plugin directory](../integrations/hermes/netscope) to your active Hermes profile’s `plugins/netscope/` directory. The default profile lives at `~/.hermes`. Enable it with `hermes plugins enable netscope` and restart the Hermes gateway if it is running. In Hermes, try “List NetScope captures and give me packet and host counts for the office capture.” Then ask for the evidence behind a specific finding.

- `NETSCOPE_API_URL` defaults to `http://127.0.0.1:4310`. The plugin accepts only loopback IP origins and ignores proxies and redirects.
- In `AUTH_MODE=local`, supply your own short-lived bearer JWT as `NETSCOPE_ACCESS_TOKEN` in the environment inherited by Hermes. NetScope checks ownership on each call.
- Use the `netscope` toolset. Tool names use the `netscope_` prefix. The corresponding API path omits that prefix and sits under `/api/v1/hermes/`.

## Tool schemas

| Tool | Required | Optional | Result |
|---|---|---|---|
| `netscope_list_captures` | — | `page`, `limit` | Capture names, IDs, and analysis states |
| `netscope_get_capture_overview` | `captureId` | — | Statistics, top hosts, time buckets, and findings preview |
| `netscope_list_findings` | `captureId` | `severity`, `confidence`, `type`, `host`, `page`, `limit` | Paginated measured findings |
| `netscope_explain_finding` | `captureId`, `findingId` | — | Stored calculation, reasoning, sample references, and legitimate explanations |
| `netscope_get_host` | `captureId`, `hostId` | — | Host profile and up to 20 associated findings |
| `netscope_query_flows` | `captureId` | `host`, `peer`, `port`, `protocol`, `page`, `limit` | Paginated bidirectional flows |
| `netscope_get_dns_activity` | `captureId` | `domain`, `page`, `limit` | Paginated DNS metadata |
| `netscope_get_timeline_window` | `captureId` | `from`, `to`, `bucket`, `page`, `limit` | Activity buckets with protocol counts and finding IDs |
| `netscope_generate_report` | `captureId` | `page`, `limit` | Structured summary and paginated report findings, generated on read |

Capture IDs are UUIDs. Host IDs are observed IP addresses. Finding IDs come from the findings list. `from` and `to` are Unix milliseconds and `bucket` is in seconds. Pages start at 1. The plugin defaults to 20 items per call and caps the requested limit at 100.

The NetScope web app provides the interactive HTML download.
