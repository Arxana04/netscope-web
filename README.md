# NetScope

NetScope analyzes saved PCAP and PCAPNG files in a local workspace. The dashboard links capture statistics, an isometric topology, protocol metadata, explainable findings, and chronological replay.

## Run locally

Requires Node.js 24+ and a loopback MongoDB instance. The included Compose file starts MongoDB on `127.0.0.1:27017`.

```sh
npm ci
docker compose up -d --wait
npm run dev
```

Open [the development workspace](http://127.0.0.1:5173). The first startup in single-user mode queues the synthetic `office-network.pcap` sample. Use **Upload capture** to open your own file or select **Load sample**. The smaller `backend/test-fixtures/normal-browsing.pcap` works well for testing uploads.

To build and serve the production bundle on loopback:

```sh
npm run build
npm start
```

Open [the local production workspace](http://127.0.0.1:4310). The server and Vite proxy use loopback only. The browser uses bundled fonts and assets.

## Live monitoring

Open **Live Monitoring** in the sidebar and select an interface. Counters and cached-neighbor observations work without packet capture on supported macOS and Linux hosts. Enable **Passive packet metadata** for visible per-device traffic when the OS account already has capture permission. Optional gateway probes measure only the local hop. See the [live monitoring guide](docs/LIVE_MONITORING.md) for setup, source limitations, historical sessions, reports, and the local assistant.

## Configuration

The examples in [backend](backend/.env.example) and [frontend](frontend/.env.example) list the validated options. Defaults work with Compose. For optional local sign-in, copy the backend example to `backend/.env`, set `AUTH_MODE=local`, and set a random secret of at least 32 characters. Restart NetScope and create a local account. Existing single-user captures belong to the implicit local owner and will reappear when you switch back to single-user mode.

Capture files and replay indexes live in `backend/data` by default. Change `DATA_DIR` to use another local directory. See [privacy and storage](docs/PRIVACY.md) for retention and report behavior.

## Verify the build

```sh
npm run fixtures
npm test
npm run test:integration
npm run build
npm run audit:ci
```

The fixture generator writes synthetic frames directly to files. Unit tests cover parsing, decoders, rules, malformed input, report encoding, outbound network blocking, and OS counters during a controlled loopback transfer. The MongoDB-backed integration test creates and cleans up a dedicated test database and scratch directory. The CI workflow runs the same checks.

The overview golden fixture contains 17 packets and 4,043 wire bytes. The larger office fixture contains 13,176 packets. Both packet counts were cross-checked with `tcpdump -n -r`.

## Reference

- [Architecture and supported capture formats](docs/ARCHITECTURE.md)
- [Detection rules and thresholds](docs/DETECTIONS.md)
- [HTTP API](docs/API.md)
- [Hermes tools](docs/HERMES_TOOLS.md)
- [Postman collection](postman/NetScope.postman_collection.json) and [local environment](postman/NetScope.local.postman_environment.json)
- [Dependency verification](docs/DEPENDENCIES.md)
- [Network intelligence audit, configuration and verification](docs/INTELLIGENCE_ENGINE.md)
