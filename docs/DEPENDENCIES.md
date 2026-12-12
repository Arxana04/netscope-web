# Dependency verification

The manifest versions were checked with `npm show` before installation. The lockfile records the exact resolved dependency tree. `npm run audit:ci` checks that tree against npm advisories.

| Workspace | Verified direct runtime dependencies |
|---|---|
| Shared | Zod 4.6.7 |
| Backend | Express 5.3.0, Mongoose 9.13.3, Busboy 1.6.0, Helmet 8.3.1, CORS 2.8.6, Saxes 6.0.0 |
| Frontend | React, React DOM and React Is 19.3.1, TanStack Query 5.108.7, Recharts 3.11.3, Lucide React 1.89.0, Fontsource variable Inter and Space Grotesk 5.3.1 |
| Build and types | TypeScript 7.0.2, Vite 8.4.2, Vite React plugin 6.3.1, Node 24 type declarations, and matching React, React DOM, Express, Busboy and CORS declarations |

The Nmap XML adapter uses Saxes (ISC) and its xmlchars dependency (MIT). It reads previously generated output and has no runtime dependency on the Nmap executable.

The optional native helper uses pcap 2.5.0 (MIT or Apache-2.0), Serde and serde_json (MIT or Apache-2.0), and the operating system’s libpcap (BSD-style). `sensor/Cargo.lock` records the Rust dependency tree. For nDPI, confirm the license and component terms for the exact version before shipping an integration. [pcap license](https://docs.rs/crate/pcap/2.5.0) · [Serde license](https://github.com/serde-rs/serde) · [serde_json license](https://github.com/serde-rs/json) · [libpcap license](https://github.com/the-tcpdump-group/libpcap/blob/master/LICENSE) · [nDPI license terms](https://github.com/ntop/nDPI/blob/dev/README.license.md)

Reviewed the affected version ranges for Vite’s development-server advisories, Mongoose’s filter handling, and the TanStack supply-chain incident. The app uses client-side React, the TanStack Query package, and a loopback development server. The capture engine uses first-party Node APIs and custom protocol decoding. [Vite advisories](https://github.com/vitejs/vite/security/advisories) · [Mongoose advisories](https://github.com/Automattic/mongoose/security/advisories) · [TanStack incident report](https://tanstack.com/blog/npm-supply-chain-compromise-postmortem)
