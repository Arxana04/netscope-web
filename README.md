# netScope — Cyber Intelligence & Network Forensics Platform

> **"See beyond the packets."**  
> Air-gapped network forensics, streaming packet capture dissection, deterministic mathematical heuristics, and conversational Hermes AI agent integration.

---

## 🌌 Overview

**netScope** is an independent network-forensics and threat-analysis platform that allows security analysts to inspect network traffic, analyse `.pcap` and `.pcapng` files, identify suspicious activity, investigate connections, and reconstruct network behaviour.

The website is crafted with a cinematic visual identity inspired by Vesper, reinterpreted into a living 3D network intelligence visual.

---

## 🎨 Visual System & Brand Identity

- **Official Brand:** `netScope`
- **Color Palette:**
  - Background: `#050807`
  - Secondary Background / Cards: `#0A100D`
  - Elevated Glass: `rgba(14, 23, 19, 0.75)`
  - Primary Neon Green: `#A8FF00`
  - Secondary Green: `#70D900`
  - Threat Accent: `#FF3366`
  - Metallic Silver: `#D9DEE0`
  - Muted Text: `#89938D`
  - Borders: `rgba(168, 255, 0, 0.14)`
- **Typography:**
  - Headings: `Space Grotesk` & `Syne`
  - Body: `Inter`
  - Technical / Terminal / IPs: `JetBrains Mono`

---

## 🌐 Public Landing Page Architecture

1. **Translucent Glass Navigation:** Minimal header with brand glyph, links (`Product`, `Capabilities`, `How It Works`, `Hermes AI`, `Documentation`, `Sign in`), and primary CTA **Launch Platform**.
2. **Hero Experience:**
   - Cinematic headline: *"See beyond the packets."*
   - Interactive Three.js **3D Network Sphere**: 85 luminous nodes, curved network chords, traveling pulse data packets, breathing intelligence core, floating ambient particles, mouse parallax, and highlighted threat connections.
3. **Interactive Capabilities Showcase:**
   - 01 Network Traffic Analysis (Streaming reader, zero-copy L2-L7)
   - 02 Protocol Intelligence (TLS SNI, HTTP headers, DNS)
   - 03 Anomaly Detection (MAD, CV, Shannon Entropy)
   - 04 IP Investigation (Host dossiers, port mapping)
   - 05 Network Visualisation (Force-directed relationship graphs)
   - 06 Investigation Reports (Audit-ready HTML/MD/JSON)
4. **How It Works Flow:** 3-stage animated horizontal sequence (01 Capture → 02 Analyse → 03 Investigate).
5. **Hermes AI Integration:**
   - *"Your network intelligence. Now accessible through AI."*
   - Interactive CLI session preview showing natural language queries executing `netscope_analyze` and `netscope_query`.
6. **Documentation Modal & Analyst Authentication.**
7. **Final CTA:** *"Your network has a story. Start uncovering it."*

---

## 🛡️ Authenticated Analyst Workspace (`/app`)

A high-density cybernetic cockpit featuring a persistent sidebar:

- **Overview (Dashboard):** Real-time metrics (Total analyses, packets processed, suspicious connections), temporal traffic activity timeline chart with MAD spike indicators, recent heuristic investigations, and protocol spectrum bars.
- **New Analysis (Capture Upload):** Drag-and-drop workspace supporting `.pcap` and `.pcapng`, file metadata, size validation, 1-click **Load Sample PCAP**, and 4-stage streaming progress indicators.
- **Investigations:** Deep forensic evidence dossier with expandable anomaly cards, mathematical proofs (Robust Z-Score, Coefficient of Variation, Shannon Entropy), conversation flow tables, ranked host talkers, and protocol breakdowns.
- **Network Explorer:** Interactive topological relationship canvas with force-directed nodes, zoom & pan, threat highlight toggles, protocol filters (`ALL`, `TLS`, `HTTP`, `DNS`, `TCP`), and a selected node inspector drawer.
- **Threat Intelligence:** Mathematical proofs and formulas comparing deterministic algorithms against opaque neural black-boxes.
- **Reports:** SOC-grade report generator with Risk Assessment scoring (78/100 High Risk), Indicators of Compromise (IOC) tables, remediation steps, and 1-click export to **JSON**, **Markdown**, and standalone **HTML**.
- **Settings:** Air-gapped sandbox verification, CSP policy auditor, and heuristic decision boundary tuning.

---

## ⚡ Shared Python REST API (`server.py`)

The website communicates with the netScope core engine via `server.py` (pure Python 3 standard library, zero external dependencies):

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/status` | `GET` | Core engine health, air-gap status, uptime |
| `/api/sample` | `GET` | Instant analysis of pre-packaged `sample.pcap` |
| `/api/upload` | `POST` | Asynchronous capture upload with background processing |
| `/api/jobs/<job_id>` | `GET` | Asynchronous processing status & progress |
| `/api/analyze` | `POST` | Synchronous path analysis |
| `/api/analysis/<aid>` | `GET` | Full packet summary & flow counts |
| `/api/findings/<aid>` | `GET` | Isolated heuristic anomalies & evidence |
| `/api/ip/<aid>?ip=...` | `GET` | Detailed host dossier & open ports |

---

## 🚀 Getting Started

### Option 1: Full-Stack Mode (Python REST Server + Built UI)
Run the pure-Python server, which automatically serves the REST API and the built frontend on port 8765:
```bash
python3 website/server.py
```
Open [http://127.0.0.1:8765](http://127.0.0.1:8765) in your browser.

### Option 2: Frontend Development Mode (Vite Dev Server)
```bash
cd website
npm run dev
```
Open [http://localhost:5173](http://localhost:5173). Requests to `/api/*` are proxied to the Python backend on port 8765.

---

## 🔒 Security & Air-Gapped Compliance

- **No Remote CDNs:** All scripts, styles, and assets are local and self-contained.
- **Zero Cloud Egress:** No telemetry, analytics, or outbound HTTP requests.
- **Strict Content Security Policy:** `default-src 'none'`.
- **Memory Bounded:** Streaming reader ensures high resilience against buffer exhaustion.

