# Detection rules

Set `DETECTION_OVERRIDES` in the backend environment to a JSON object containing values from this table. Defaults apply to newly analyzed captures. Findings include the stored calculation, timestamps where available, source and destination where attributable, traffic totals, sample evidence references, and legitimate explanations.

| Rule | Defaults and calculation | Legitimate explanations |
|---|---|---|
| Port scan | `scanPorts=20`, `scanWindowMs=10000`, `scanIncompleteRatio=0.65`. Sliding count of distinct ports or hosts from a source, with a minimum share of unfinished TCP openings. Keeps the strongest window per source. | Asset discovery and incomplete or asymmetric capture visibility |
| Beaconing | `beaconCount=7`, `beaconDurationMs=60000`, `beaconCv=0.12`. Distinct TCP SYN openings to one destination service, interval mean, population standard deviation, and coefficient of variation. Repeated copies of the same opening are deduplicated. | Heartbeats, update checks, polling, scheduled jobs |
| Volume spike | `spikeMad=6`, `spikeRatio=4`, `spikeMinPackets=15`. An observed bucket exceeds the largest of the floor, median plus configured MAD multiple, and configured multiple of the median. Uses active buckets and retains up to 24 strongest spikes. | Backups, software downloads, large transfers |
| DNS anomaly | `dnsEntropy=3.8`, `dnsLabelLength=28`, `dnsNxRatio=0.65`, `dnsMinResponses=12`, `dnsQueriesPerMinute=100`. Looks for long labels with high Shannon entropy, a high NXDOMAIN response share, or high per-client minute volume. | Content delivery, anti-abuse tokens, search suffixes, service discovery |
| Cleartext | One observed HTTP request, HTTP Basic indicator, FTP control command, or Telnet negotiation. HTTP detection uses the application signature across ports. FTP and Telnet checks use service ports alongside a signature. | Appliances, test services, permitted unencrypted traffic |
| Uncommon external service | `rarePeerMinPackets=12`. Internal-to-external TCP flow with a completed handshake, an external destination with one peer, and a port outside the built-in service list. | Private APIs, custom development services and games |
| TCP anomaly | `tcpIncompleteMin=5`, `tcpResetRatio=0.35`. Counts incomplete TCP openings by directional host pair and the percentage of packets with RST in each flow. TCP stats separately show SYN-ACK, FIN, and retransmitted SYN observations. | Filtering, timeouts, reset-based refusals, asymmetric visibility |
| Host risk | `riskScore=5`. Source severity weights 0/1/2/4/8 from informational through critical, with at least two distinct contributing rule types. | Administrator or monitoring devices can trigger several rules |

Evidence is an observation of the capture window. Visibility depends on where and when a capture was recorded. Per finding the engine retains up to 512 flow references, 256 packet references, and 2,048 destination ports. An analysis retains up to 5,000 findings. Rules use independent evidence calculations and can flag overlapping packets.
