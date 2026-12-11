# Dependency verification

The manifest versions were checked with `npm show` before installation. The lockfile records the exact resolved dependency tree. `npm run audit:ci` checks that tree against npm advisories.

| Workspace | Verified direct runtime dependencies |
|---|---|
| Shared | Zod 4.6.7 |
| Backend | Express 5.3.0, Mongoose 9.13.3, Busboy 1.6.0, Helmet 8.3.1, CORS 2.8.6 |
| Frontend | React, React DOM and React Is 19.3.1, TanStack Query 5.108.7, Recharts 3.11.3, Lucide React 1.89.0, Fontsource variable Inter and Space Grotesk 5.3.1 |
| Build and types | TypeScript 7.0.2, Vite 8.4.2, Vite React plugin 6.3.1, Node 24 type declarations, and matching React, React DOM, Express, Busboy and CORS declarations |

Reviewed the affected version ranges for Vite’s development-server advisories, Mongoose’s filter handling, and the TanStack supply-chain incident. The app uses client-side React, the TanStack Query package, and a loopback development server. The capture engine uses first-party Node APIs and custom protocol decoding. [Vite advisories](https://github.com/vitejs/vite/security/advisories) · [Mongoose advisories](https://github.com/Automattic/mongoose/security/advisories) · [TanStack incident report](https://tanstack.com/blog/npm-supply-chain-compromise-postmortem)
