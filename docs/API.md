# NetScope API v1

URL prefix is `http://127.0.0.1:4310/api/v1`. JSON success responses contain `{"success":true,"data":...}`. Errors contain `{"success":false,"error":{"code":"...","message":"...","details":[...]}}`. Validation errors include field paths in `details`. The JSON request limit is 10 KB. Deletes return an empty HTTP 204 response.

In `AUTH_MODE=local`, send `Authorization: Bearer <accessToken>` to capture and Hermes routes. Access tokens last 15 minutes. Refresh rotates an HttpOnly, SameSite cookie. Every capture route enforces ownership.

Capture IDs and comparison, report and bookmark IDs are UUIDs. Host identifiers are URL-encoded IP addresses. Flow and finding IDs are capture-scoped. Paginated reads return `items`, `page`, `limit`, and `total`. The first page is 1, the default limit is 50, and the maximum requested limit is 500. All times in JSON are Unix milliseconds. Timeline bucket widths in queries are seconds.

## Workspace and auth

| Method and path | Input | Successful response |
|---|---|---|
| GET `/health` | — | Process health |
| GET `/ready` | — | MongoDB readiness, or 503. Both checks also have aliases without the API prefix. |
| GET `/settings` | — | Auth mode and upload limit |
| POST `/auth/register` | JSON `email`, `password` (10–128 characters) | Access token and refresh cookie |
| POST `/auth/login` | Same as register | Access token and refresh cookie |
| POST `/auth/refresh` | Refresh cookie | New access token and rotated refresh cookie |
| POST `/auth/logout` | Refresh cookie | 204, invalidated refresh session |

## Capture lifecycle

| Method and path | Input | Successful response |
|---|---|---|
| POST `/captures` | Multipart field `file` | 202, capture metadata and queued status |
| POST `/captures/sample` | — | 202, the sample capture for this owner |
| GET `/captures` | Pagination | Current owner’s captures |
| GET `/captures/:id` | Capture ID | Capture metadata and status |
| GET `/captures/:id/status` | Capture ID | Status, stage and progress |
| GET `/captures/:id/events` | Capture ID | Server-sent status events until ready or failed |
| DELETE `/captures/:id` | Capture ID | 204, removes capture and derived data |

Uploads with unsupported signatures return 415. Uploads over the configured maximum return 413. A supported signature followed by corrupt capture data receives a `failed` analysis status with a specific reason. Analysis reads on an unfinished capture return 409. Active analysis must finish before deletion. Auth and capture upload requests are rate-limited.

## Investigation reads

Paths in this table are relative to `/captures/:id`.

| Method and path | Input | Successful response |
|---|---|---|
| GET `/overview` | — | Statistics, protocol counts, activity buckets, top hosts, severity totals and finding preview |
| GET `/metadata` | — | Format, endian, interfaces, snapshot lengths, timestamp resolution and comments |
| GET `/hosts` | Pagination, `category`, `suspicious=true\|false`, `q` | Hosts by observed bytes |
| GET `/hosts/:hostId` | Host ID | One host |
| GET `/hosts/:hostId/profile` | Host ID | Host, protocols, top flows and finding preview |
| GET `/flows` | Pagination, `host`, `peer`, `protocol`, `port` | Conversations by observed bytes |
| GET `/flows/:flowId` | Flow ID | One bidirectional flow with TCP health where applicable |
| GET `/flows/:flowId/sequence` | Flow ID and pagination | Compact chronological packet references |
| GET `/sequence` | `host`, `peer`, pagination, optionally `protocol` or `port` | Packets exchanged between two hosts |
| GET `/protocols` | Pagination and optional `q` | Counts by protocol and transport |
| GET `/timeline` | Pagination, `bucket`, optional `from`, `to` | Activity and finding markers, with effective `bucketMs` |
| GET `/packet-lengths` | Pagination | Packet length distribution |
| GET `/dns` | Pagination and optional `q` | DNS questions, response codes, and decoded answers |
| GET `/tls` | Pagination and optional `q` | Observed ClientHello SNI records |
| GET `/http` | Pagination and optional `q` | HTTP request Host fields |
| GET `/ssh` | Pagination and optional `q` | SSH identification banners |
| GET `/tcp-health` | Pagination | Summary counts and flows with incomplete, repeated, or reset observations |
| GET `/findings` | Pagination, `severity`, `type`, `host`, `confidence` | Findings with calculations and evidence references |
| GET `/findings/:findingId` | Finding ID | One finding |
| GET `/findings/:findingId/evidence` | Finding ID | Retained sample packet rows and related flows |
| GET `/replay` | Pagination, optional `from`, `to` | Timestamped packet window with direction and endpoints |
| GET `/search` | Required `q`, pagination | Matching IPs, names, ports, protocols, domains and findings |

Timeline buckets are aligned to capture start. The server rounds widths up to a multiple of the stored aggregation bucket. Replay endpoints return bounded pages and exclude untimestamped packets.

## Investigation writes and exports

| Method and path | Input | Successful response |
|---|---|---|
| POST `/captures/:id/bookmarks` | `label` and one or more of `time`, `host`, `finding` | 201, bookmark |
| GET `/captures/:id/bookmarks` | Pagination | Saved bookmarks |
| DELETE `/captures/:id/bookmarks/:bookmarkId` | IDs | 204 |
| POST `/comparisons` | `captureA` and `captureB` | 201, differences between two ready captures |
| GET `/comparisons/:id` | Pagination | Comparison and paginated new/missing host lists |
| POST `/captures/:id/reports` | Capture ID | 201, report ID and download path |
| GET `/reports/:id/download` | Report ID | Interactive HTML attachment |
| GET `/captures/:id/export.json` | Capture ID | JSON attachment with stored analysis and findings |

[Hermes read-only endpoints and tool schemas](HERMES_TOOLS.md)

## Live monitoring

Live endpoints use the same workspace authentication and ownership checks. JSON mutating requests use `Content-Type: application/json`. Start requires an explicit `consent: true`, a system-reported `interface`, `intervalSeconds` (5–60), `durationMinutes` (1–480), booleans `neighbors`, `packets`, and `gatewayProbes`, and an optional `devices` array of up to 32 IP addresses.

| Method and path | Input | Successful response |
|---|---|---|
| GET `/live/settings` | — | Local interfaces, feature availability, and retention days |
| GET `/live/sessions` | Pagination | This workspace’s retained sessions, newest first |
| POST `/live/sessions` | Authorized collection settings above | 201 and the running session |
| GET `/live/sessions/:id` | `minutes` (0 for entire session), optional `end` in Unix milliseconds | Scoped samples, devices, flows, measurements, alerts, events, and source availability |
| GET `/live/sessions/:id/stream` | Session ID | SSE session updates. Refresh the bounded dashboard when a session update arrives. |
| POST `/live/sessions/:id/control` | `action` of `pause`, `resume`, or `stop` | Updated session state |
| POST `/live/sessions/:id/inventory` | `format` of `nmap-xml` or `openwrt-leases`, `authorized: true`, and `content` up to 8,000 characters | Import record and accepted device counts for the selected session |
| PATCH `/live/sessions/:id/devices/:deviceId` | Optional `label`, `classification`, `notes`. An empty object removes the correction. | Stored session-scoped correction |
| POST `/live/sessions/:id/ask` | `question`, optional `minutes`, `end`, `offsetMinutes` | Answer with recorded evidence and its time range |
| GET `/live/sessions/:id/export` | `format`: `html`, `json`, or `csv`. `minutes` and `end` match the dashboard. CSV `category`: `samples`, `devices`, `flows`, or `events`. | Local attachment |

The server returns 400 for invalid parameters or missing consent, 403 for operator-disabled sources, 404 for unowned sessions or unknown interfaces, 409 for a conflicting or ended session, and 422 for unsupported collection platforms. Unavailable sources are reported in `session.sources`, with missing measurements represented as `null` or omitted optional fields. See [the live monitoring guide](LIVE_MONITORING.md) for source coverage and units.
