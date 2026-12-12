# Live monitoring

Open **Live Monitoring** in the NetScope navigation. Start a session, select an interface, choose a collection interval and duration, and confirm authorization. The session stops at its scheduled end. Pause suspends collection and preserves the scheduled end time. Stopped sessions remain selectable through their retention deadline.

## Data sources and visibility

| Source | Measurements and scope |
| --- | --- |
| OS interface and routes | Local IP and netmask, configured gateway, link state where supported, resolver addresses, and link type when identifiable. A public IPv4 address appears only if it is assigned directly to the interface. |
| Interface byte counters | macOS `netstat -ibn` or Linux `/proc/net/dev`. Rates are byte-counter differences divided by elapsed time. Resets or unreadable counters produce a gap. Active throughput is observed usage. |
| Wi-Fi status | macOS `networksetup` provides the SSID where the OS allows access. Linux `iw ... link` can provide SSID and signal in dBm when installed and readable. macOS RSSI, unavailable SSIDs, and unrecognized devices remain unavailable. |
| OS neighbor cache | macOS ARP and IPv6 neighbor caches, or Linux `ip neigh` with an IPv4 ARP-cache fallback. A cached entry is evidence of observation. A stale cache or lack of traffic does not establish disconnection. |
| Passive capture, opt-in | The default `tcpdump` collector or the optional NetScope Rust/libpcap helper reads the chosen interface without promiscuous mode through an in-memory pipe. The operator’s OS account needs existing capture access. Permission failure leaves interface counters usable. |
| Optional gateway echo | Up to three IPv4 ICMP echo requests per collection interval to the selected interface’s configured, on-link gateway. Results describe that local hop. RTT variation is the mean absolute change between successive replies. A non-response may reflect filtering. |
| DNS response timing | Passive query/response matching by direction, transaction identifier and question. Encrypted DNS and incomplete headers can leave response timing unavailable. |

The current collector runs on macOS and Linux. It is part of the loopback Express service and uses the same workspace authentication. It does not need a browser extension, elevated server, or another socket. Interface discovery and protocol options are tied to system-reported interfaces.

Operators can import existing Nmap XML results or OpenWrt dnsmasq leases from **Devices**. Automated router and AP feeds, modem WAN counters, internet speed tests and external-IP lookup are outside the current collector. Whole-network views require an appropriate observation point. Restart with a new session when the interface changes network. A changed IPv4 address, gateway, or observed SSID triggers an interrupted session to avoid mixing measurements.

Packet metadata can identify TCP, UDP, DNS, HTTP request headers, TLS ClientHello SNI, IPv4 DHCP, ARP, ICMP and recognized QUIC long headers. Application labels describe visible evidence. Encrypted contents and broader application categories may be unavailable. Device profiles show passive discovery sources, conflicts and operator corrections. MAC randomization, IP reassignment, gateway MACs and missing fields can limit attribution. See the [network intelligence guide](INTELLIGENCE_ENGINE.md).

## Storage, history and reports

Live sessions, versioned chunks, and a scoped device registry are stored in MongoDB with TTL indexes. Collection is bounded to 3 concurrent local sessions and 1 per owner, 5–60 second intervals, and a maximum 8-hour session. The global setting `LIVE_RETENTION_DAYS` accepts 1–90 days and defaults to 7 days beyond the scheduled end. `ENABLE_LIVE_DISCOVERY=false` disables new monitoring. `LIVE_ALLOW_PACKET_CAPTURE=false` disables passive packet collection. Both are available in the backend environment configuration.

The registry uses the configured interface plus available local gateway and SSID evidence to scope earlier observations. Missing or changed identifiers can split history. An IP-only record can merge evidence for machines that share an address. Treat it as an address observation. The UI labels devices as newly seen, activity observed, neighbor cached, previously seen, or reported unreachable by the OS. TCP handshake and closure events require matching flags. Quiet flows are absent from the recent packet window. Reports preserve UTC timestamps, bytes, bytes per second, milliseconds, and source information.

Measurements and events are batched approximately every minute and on pause or stop. A crash can interrupt the uncommitted portion of a session. Older traffic buckets retain up to 200 conversations per retained interval, while the dashboard includes up to 500 flows and 2,000 events for a selected range. Device and protocol totals are computed from all accepted observations within coverage. Live packet rules reuse the existing detectors over a rolling two-minute, bounded metadata window. At high rates, the window may hold less than two minutes of packet evidence. Packet references identify observed metadata in that window. The collector retains evidence summaries and flow references without storing raw live packets.

The local assistant maps supported natural-language questions to deterministic queries over selected session data. It covers measurements, recent device observations, event history, bandwidth and active flows. It returns evidence and timestamps and keeps inference local. Offline HTML reports include an interactive row filter. JSON contains the selected dashboard data. CSV separates samples, devices, flows, and events.

[Linux interface statistics](https://docs.kernel.org/networking/statistics.html) · [tcpdump capture behavior](https://www.man7.org/linux/man-pages/man8/tcpdump.8.html) · [Apple’s Wi-Fi identity access rules](https://developer.apple.com/documentation/SystemConfiguration/CNCopyCurrentNetworkInfo)
