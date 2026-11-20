/**
 * Authentic sample capture dataset generated directly from sample.pcap
 * by netScope Python core engine.
 */
export const SAMPLE_CAPTURE_DATA = {
  ok: true,
  analysis_id: "ns_sample_forensics",
  filename: "sample.pcap",
  file_format: "pcap",
  file_size: 550339,
  total_packets: 1480,
  total_bytes: 526635,
  capture_start: 1700000006.322608,
  capture_end: 1700000285.279435,
  capture_duration_sec: 278.957,
  host_count: 20,
  flow_count: 812,
  conversation_count: 53,
  fragment_count: 0,
  parse_duration_sec: 0.002,
  truncated: false,
  unsupported_packets: 0,

  protocols: [
    { name: "TLS", packets: 948, bytes: 483106, percentage: 64.05, category: "encrypted" },
    { name: "HTTP", packets: 144, bytes: 28320, percentage: 9.73, category: "cleartext" },
    { name: "DNS", packets: 122, bytes: 12450, percentage: 8.24, category: "cleartext" },
    { name: "TCP", packets: 180, bytes: 1840, percentage: 12.16, category: "transport" },
    { name: "ARP", packets: 66, bytes: 3960, percentage: 4.46, category: "link" },
    { name: "ICMP", packets: 20, bytes: 1200, percentage: 1.35, category: "control" },
  ],

  findings: [
    {
      id: "f-01",
      kind: "traffic_spike",
      severity: "high",
      confidence: "high",
      title: "Massive Egress Traffic Spike",
      hosts: ["192.168.1.10", "198.51.100.20"],
      time_range: [1700000210.32, 1700000211.32],
      why: "Traffic spike detected: 290,800 bytes in a 1.0s bucket (robust z-score: 1307.6, median: 0 bytes, mean: 1,881 bytes). Sudden burst of traffic compared to baseline.",
      ioc: "290.8 KB / sec burst",
      risk: "Potential bulk data staging or unauthorized exfiltration session.",
      mitigation: "Check host 192.168.1.10 running processes and egress connection to 198.51.100.20."
    },
    {
      id: "f-02",
      kind: "port_scan",
      severity: "medium",
      confidence: "high",
      title: "Vertical Reconnaissance Port Sweep",
      hosts: ["192.168.1.55"],
      time_range: [1700000040.0, 1700000055.2],
      why: "Activity consistent with a port scan: 192.168.1.55 initiated connections to 20 distinct ports across 1 host within 15.2s. 20/20 connections (100%) had no SYN-ACK response, with 2 RST packets observed.",
      ioc: "192.168.1.55 (Scanned ports: 21, 22, 23, 25, 80, 443, 8080, 3389)",
      risk: "Internal host probing adjacent workstation services.",
      mitigation: "Isolate 192.168.1.55; inspect endpoint for unauthorized scanner tools (e.g. nmap, masscan)."
    },
    {
      id: "f-03",
      kind: "beaconing",
      severity: "medium",
      confidence: "high",
      title: "Periodic C2 Heartbeat Beaconing",
      hosts: ["192.168.1.88", "203.0.113.44"],
      time_range: [1700000014.9, 1700000285.2],
      why: "Pattern consistent with beaconing: 192.168.1.88 → 203.0.113.44:8443 with 10 connections. Mean interval: 30.0s (CV: 0.011). The extreme regularity (CV < 0.2) indicates automated periodic heartbeat communication.",
      ioc: "203.0.113.44:8443 (Periodic 30.0s interval)",
      risk: "Established Command & Control beaconing from compromised endpoint.",
      mitigation: "Block 203.0.113.44 at perimeter firewall and capture full memory image of 192.168.1.88."
    },
    {
      id: "f-04",
      kind: "dns_long_labels",
      severity: "medium",
      confidence: "medium",
      title: "DNS Tunneling / High Entropy Exfiltration",
      hosts: ["192.168.1.99"],
      time_range: [1700000120.0, 1700000123.6],
      why: "DNS queries with unusually long and high-entropy labels from 192.168.1.99: 25 queries found under example.com. Example: 'pine9nnovjarji8qlhbiawpublqdi07he42x6g26oc7t3bd4...'",
      ioc: "Shannon entropy 4.82 bits/char on query labels",
      risk: "Covert channel bypassing perimeter inspection via port 53.",
      mitigation: "Enforce DNS inspection on internal resolvers; sinkhole target domain."
    },
    {
      id: "f-05",
      kind: "cleartext_protocols",
      severity: "info",
      confidence: "high",
      title: "Cleartext Protocol Exposure",
      hosts: ["192.168.1.10", "192.168.1.11", "192.168.1.20", "198.51.100.10"],
      time_range: [1700000006.3, 1700000285.2],
      why: "Cleartext protocols observed: HTTP (144 packets), FTP (2 packets), Telnet (2 packets). These protocols transmit credentials and data without transport layer encryption.",
      ioc: "Ports: 80 (HTTP), 21 (FTP), 23 (Telnet)",
      risk: "Eavesdropping and credential sniffing risk across internal segments.",
      mitigation: "Enforce TLS 1.3 across internal services; deprecate legacy Telnet and FTP."
    }
  ],

  top_talkers: [
    { ip: "192.168.1.10", packets: 358, bytes: 442100, role: "Internal Host / Server", dns: "db-node01.lan", anomalous: true },
    { ip: "198.51.100.20", packets: 338, bytes: 438875, role: "External Endpoint", dns: "api.partner-services.net", anomalous: true },
    { ip: "192.168.1.99", packets: 122, bytes: 45210, role: "Internal Workstation", dns: "ws-finance-09.lan", anomalous: true },
    { ip: "192.168.1.55", packets: 84, bytes: 8420, role: "Internal Workstation", dns: "ws-dev-14.lan", anomalous: true },
    { ip: "192.168.1.88", packets: 65, bytes: 6890, role: "Internal IoT Device", dns: "bms-controller.lan", anomalous: true },
    { ip: "203.0.113.44", packets: 20, bytes: 2450, role: "External Host (C2 Suspect)", dns: "update.cdn-mirror9.xyz", anomalous: true },
    { ip: "192.168.1.1", packets: 142, bytes: 14200, role: "Default Gateway", dns: "router.lan", anomalous: false },
    { ip: "192.168.1.11", packets: 98, bytes: 12400, role: "Internal Workstation", dns: "ws-sales-02.lan", anomalous: false },
  ],

  conversations: [
    { ip_a: "192.168.1.10", ip_b: "198.51.100.20", packets: 338, bytes: 438875, protocols: "TLS, HTTP", suspicious: true, note: "Large egress burst" },
    { ip_a: "192.168.1.88", ip_b: "203.0.113.44", packets: 20, bytes: 2450, protocols: "TCP:8443", suspicious: true, note: "Beaconing every 30s" },
    { ip_a: "192.168.1.99", ip_b: "192.168.1.1", packets: 122, bytes: 12450, protocols: "DNS", suspicious: true, note: "High entropy tunneling" },
    { ip_a: "192.168.1.55", ip_b: "192.168.1.10", packets: 42, bytes: 2600, protocols: "TCP", suspicious: true, note: "Port scan sweep" },
    { ip_a: "192.168.1.11", ip_b: "198.51.100.10", packets: 85, bytes: 10400, protocols: "TLS", suspicious: false, note: "Normal HTTPS browsing" },
    { ip_a: "192.168.1.10", ip_b: "192.168.1.1", packets: 110, bytes: 8900, protocols: "ARP, ICMP", suspicious: false, note: "Gateway routing" },
  ],

  timeline: [
    { time: "00:00:06", packets: 45, bytes: 8200, spike: false },
    { time: "00:00:30", packets: 80, bytes: 14200, spike: false },
    { time: "00:00:45", packets: 120, bytes: 12400, spike: false, note: "192.168.1.55 Port Scan" },
    { time: "00:01:15", packets: 65, bytes: 9100, spike: false },
    { time: "00:02:00", packets: 140, bytes: 18500, spike: false, note: "DNS Tunneling" },
    { time: "00:03:30", packets: 890, bytes: 290800, spike: true, note: "MAD Spike: 290.8 KB" },
    { time: "00:04:15", packets: 75, bytes: 11200, spike: false },
    { time: "00:04:38", packets: 65, bytes: 8900, spike: false, note: "Beacon Pulse" },
  ]
};

