# Architecture

```mermaid
flowchart LR
  Browser[Local React workspace] --> API[Loopback Express API]
  API --> Upload[Bounded multipart upload]
  Upload --> Disk[Local raw capture]
  Disk --> Worker[Analysis worker]
  Worker --> Parse[Streaming PCAP or PCAPNG]
  Parse --> Decode[Link, network and application metadata]
  Decode --> Aggregate[Hosts, flows and time buckets]
  Aggregate --> Detect[Evidence-backed detection rules]
  Detect --> Persist[Persist derived analysis]
  Persist --> Mongo[(Local MongoDB)]
  Persist --> Index[Bounded packet index on disk]
  API --> Mongo
  API --> Index
  API --> Reports[Offline HTML and JSON exports]
  Hermes[Local Hermes read-only tools] --> API
```

## Capture engine

The engine reads fixed-size chunks with explicit record and block length checks. Classic PCAP supports both byte orders and both microsecond and nanosecond magic values. PCAPNG supports sections, interfaces, enhanced packets, simple packets, section/interface comments, timestamp resolution, and timestamp offset. Simple packets have no timestamp. They contribute to aggregates with untimed replay index entries. Unknown PCAPNG block types are skipped by their checked lengths. [PCAP format](https://datatracker.ietf.org/doc/draft-ietf-opsawg-pcap/) · [PCAPNG format](https://datatracker.ietf.org/doc/draft-ietf-opsawg-pcapng/)

Supported packet link types are Ethernet with VLAN tags, raw IP, raw IPv4 and raw IPv6. Unsupported frames still count toward packet, byte, and size summaries. The decoder extracts ARP, IPv4/IPv6, TCP, UDP, ICMP, DNS, visible TLS ClientHello SNI, HTTP request hosts, and SSH identification banners. Application metadata requires a complete relevant header in a single packet. Encrypted, truncated, or TCP-segmented application metadata may be unavailable. DNS A/AAAA responses can supply hostnames. Recorded MAC addresses are from the observed link segment and can belong to a gateway. An optional local `MAC_VENDOR_FILE` JSON object maps lowercase or uppercase hexadecimal prefixes of 6, 7, or 9 digits to vendor names. Longest prefixes win. Locally administered addresses omit vendor attribution.

The worker processes one queued capture at a time. Uploads begin in `uploaded`, move to `processing`, and end in `ready` or `failed`. The worker has per-record, block, packet-count, memory and time limits. Partially persisted results become visible only when the final status is `ready`. The service removes interrupted deletions and requeues in-progress jobs on startup.

## Storage model

| Store | Contents |
|---|---|
| `captures` | Owner, status, format, file size, summary, metadata, and analysis bucket size |
| `hosts`, `flows`, `findings` | One row per entity, indexed by capture and rank |
| `timeline_buckets`, `protocol_stats`, `length_histograms` | Aggregated traffic and packet statistics |
| `dns_records`, `tls_records`, `http_records`, `ssh_records` | Observed application metadata, bounded to 50,000 entries per kind per capture |
| `bookmarks`, `reports`, `comparisons` | Investigation artifacts and capture references |
| Capture directory | Original capture, compact replay sidecar, and generated HTML files |

Flow IDs are scoped to a capture. Forward/reverse counts use the first observed direction of a canonical endpoint/port pair. Protocol totals classify DNS separately from its transport. Packet byte stats use the original wire length recorded by the capture format. The replay sidecar includes timestamp, packet ID, length, flow ID and TCP flags where available.

The frontend uses TanStack Query for API state. Capture, view, host, flow, finding and seek position are shareable URL parameters. Explorer and Replay use one playback clock. The Canvas 2D topology uses a projected force layout with level-of-detail host clusters. The app initially loads up to 500 hosts and 500 flows by volume, with additional flows for a selected host. Individual hosts and flows are accessible via search. SVG and PNG export use the currently filtered scene.

The capture-local report is deliberately static when opened on disk except for its own filter, expandable findings, and chart tooltips. No external hosting is needed.

## Live collection

The live module uses a session-scoped local collector and the existing Express authentication boundary. OS information and counter reads are independent from opt-in passive packet decoding. The subprocess writes bounded classic PCAP into a pipe. The collector uses the shared PCAP headers, link adapters, protocol decoders, and capture detection rules. Only metadata and aggregates survive packet decoding. Client state updates are triggered by server-sent session events. MongoDB stores bounded checkpoints with expiry and a network-scoped device registry. Startup marks interrupted sessions as historical. [Live monitoring source and storage details](LIVE_MONITORING.md)
