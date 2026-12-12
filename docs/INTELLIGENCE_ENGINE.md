# NetScope network intelligence

## Repository audit and migration

| Area | Finding | Change |
|---|---|---|
| Live device discovery | OS neighbor entries could bypass address checks. IP and MAC observations carried little provenance. | Apply interface CIDRs and network masks to every device source. Combine passive frames, ARP, IPv6 Neighbor Discovery, DHCPv4, mDNS/DNS-SD, SSDP, OS state and operator-imported inventory in one registry. |
| Identity and history | A captured address or library vendor label could look like a physical-device identification. | Keep versioned evidence, address history and claim confidence. Keep MAC assignment holders and operator corrections separate from measured identity. |
| Live capture | tcpdump provided bounded PCAP records, with limited capture health reporting. | Add an optional Rust/libpcap helper. Both sources use the same Node decoding, flow accounting, TCP state, detectors and SSE updates. |
| Offline analysis | The existing PCAP and PCAPNG parser, replay, comparison, reports and behavioral detectors were already covered by fixtures. | Preserve existing entry points. Passive discovery decoding is enabled by the live collector. |
| Storage and APIs | The live service stores session chunks and network-scoped device records with expiry. | Preserve existing captures and stored sessions. Filter invalid inventory records at read time. Store owner-scoped corrections in a TTL-indexed collection. |
| Assistant | Live investigation answered questions from retained telemetry. | Add retained identity evidence and reasons for unknown or conflicting claims. |

Phase 1 validation covers decoder bounds, subnet-aware endpoint filtering, stable IDs with matching link evidence, local data providers, archived device labels and ownership. Phase 2 adds the optional native helper. Live capture and DPI require further validation before the security-engine and distributed-sensor phases.

## Identity and coverage

* The selected interface and its on-link subnets define the observation scope. Multicast, subnet and limited broadcast, loopback, unspecified and off-link addresses can appear in traffic and destination views. Their addresses never establish physical inventory entries.
* The registry associates addresses using recently observed matching unicast MACs. It keeps private MAC associations for up to 24 hours and other MAC associations for up to seven days, subject to configured retention. IP-only association expires after two minutes. A different MAC on a reused IP creates or points to a different record. Shared names alone never merge identities. Devices using separate NICs or rotating MACs can have multiple records.
* System metadata carries the most weight, then explicit product advertisements, followed by heuristics and ordinary observations. Equal-strength disagreements remain unresolved. The confidence values are categorical. An exact model requires an explicit product advertisement or system metadata. An advertisement can still be mistaken or spoofed. OS-reported gateway status identifies the routing role.
* Discovery evidence and packet activity have separate timestamps. A received packet is attributed to a device only when the address has an eligible device binding. Neighbor cache data and inventory imports can establish presence evidence. Traffic from packets beyond the observer’s visibility stays unavailable.
* DHCP support covers IPv4 Ethernet-form hardware addresses and options 12, 55 and 60. mDNS service and TXT claims require address evidence for the sender. SSDP reads headers in traffic and leaves advertised `LOCATION` URLs untouched. SYN options, hop limit and window size are recorded as observations. There is no DHCPv6 or p0f database match.

See the [IPv6 Neighbor Discovery specification](https://www.rfc-editor.org/rfc/rfc4861) and [DNS-SD specification](https://datatracker.ietf.org/doc/html/rfc6763).

## Optional local inventory

Set these in the backend environment. Paths are resolved relative to the backend working directory.

| Setting or action | Input |
|---|---|
| `MAC_VENDOR_FILE` | One local IEEE MA-L, MA-M or MA-S CSV, or the existing JSON mapping of 6-, 7- and 9-hex-character prefixes to organization names. Matches use the longest prefix. Locally administered MACs remain unattributed. |
| `FINGERBANK_LOCAL_FILE` | Operator-maintained JSON crosswalk built from Fingerbank records the operator is permitted to use. The adapter matches both ordered DHCP options and the exact DHCP vendor class. Use the top-level `version: 1` and an `entries` array. |
| **Devices → Import local inventory** | Paste an existing Nmap XML report or a dnsmasq lease excerpt from an authorized OpenWrt router. The selected session must be running or paused. Imports are limited to 8,000 characters and the selected network scope. |

A Fingerbank entry contains `dhcpFingerprint` (ordered integer array), `dhcpVendor` (string), and `family` (string). It can also contain `classification` (NetScope device kind) and `operatingSystem` (string). The crosswalk is an integration input format. Fingerbank’s hosted API, licensed on-prem engine and raw SQLite database are unsupported. Consult the respective data terms before exporting, using or redistributing snapshots. NetScope ships neither dataset. [IEEE Registration Authority](https://standards.ieee.org/products-programs/regauth/) · [Fingerbank local records in PacketFence](https://github.com/inverse-inc/packetfence/blob/devel/docs/installation/fingerbank_integration.asciidoc) · [Fingerbank on-prem licensing](https://api.fingerbank.org/api_doc/2/static/__download_on_prem_db.html)

Nmap input accepts up hosts, address records, hostnames, probed services and OS guesses. Imports only supply evidence. Names and records can be stale, and the timestamp records when NetScope imported them. The XML parser uses predefined XML entities and rejects external DTDs. OpenWrt import recognizes active dnsmasq entries in expiry, MAC, IP, hostname, client-ID order. It ignores client IDs and expired leases. [Nmap XML format](https://nmap.org/book/output-formats-xml-output.html)

Under **Device investigation → Operator correction**, save a label, classification or notes for the session. Clearing the correction fields and saving removes the correction. Observed evidence is retained independently.

## Native capture helper

Build from the repository root with a Rust toolchain and libpcap development headers. On macOS use the Xcode command-line tools and SDK. On Linux install the distribution’s libpcap development package.

```bash
cargo build --locked --release --manifest-path sensor/Cargo.toml
./sensor/target/release/netscope-sensor list
```

To select the helper, set `NETSCOPE_SENSOR_BIN=../sensor/target/release/netscope-sensor` in the backend environment and restart the service. Start a session on an authorized interface and enable passive packet metadata. By default the existing tcpdump collector is selected. If a configured helper fails, NetScope displays the failure and continues with whichever other sources the session enabled.

The helper uses non-promiscuous libpcap capture, a 512-byte snap length, a 2 MiB kernel buffer and a bounded standard-output buffer. The backend decodes a local in-memory PCAP stream and stores derived telemetry. Pause closes the capture handle and resume opens a new run. Sensor counters describe the latest run, and libpcap counter semantics vary by operating system. Missing counters display as unavailable. The application never changes capture privileges. On macOS, verify that the service account already has access to the BPF devices through your local capture setup. [libpcap counter reference](https://www.man7.org/linux/man-pages/man3/pcap_stats.3pcap.html)

## Verification and remaining phases

```bash
npm ci
npm test
npm run test:integration
npm run build
cargo test --locked --manifest-path sensor/Cargo.toml
node scripts/benchmark-intelligence.mjs
```

The integration test uses a dedicated temporary MongoDB database. It exercises new identity APIs and existing capture, replay, comparison, security evidence and export paths. The sensor tests verify the stream header and records against the existing fixture. The helper built on Apple Silicon macOS and listed interfaces. Opening `lo0` for capture failed with a BPF permissions error under the normal account. Linux behavior requires a Linux test run.

One macOS run processed 170,000 repeated fixture frames at about 222,000 records/s. It identified all three expected inventory endpoints and assigned a device type to one of the three. Process RSS started at about 64 MiB and reached about 241 MiB at the sampled high point. This benchmark exercises decoding and accounting in memory. Real-network identification precision, DPI classification coverage, sensor throughput and kernel packet-drop rates remain unmeasured.

The native helper and backend flow path do not yet include nDPI. Zeek, Suricata and cross-engine correlation, p0f, live OpenWrt gateway feeds, authenticated distributed sensors, and standalone Hermes/MCP interfaces remain future phases. Existing live protocol labels continue to report visible transport and application metadata.
