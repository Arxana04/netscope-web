# Offline processing and retention

The browser sends captures to the NetScope API on loopback. Express streams the upload to a local capture directory and passes its path to a worker. The worker has no network dependency. The HTTP API, MongoDB connection, and Hermes plugin target loopback. Frontend code, fonts, and logo ship with the application. The intake never contacts a hosted LLM, an IP reputation service, or an external DNS resolver.

The local capture directory retains the original file, including payload bytes. NetScope’s decoded views and exports contain metadata and evidence references. Payload values such as HTTP authentication credentials are excluded from derived records. Filenames, domains, IP addresses and timestamps may still be sensitive.

Deleting a capture removes its raw file, metadata, analysis documents, local replay index, reports and bookmarks, plus stored comparisons that reference it. Previously downloaded files remain wherever they were saved. Treat the local data directory and MongoDB volume as private. Single-user mode gives applications on the same computer access through loopback. Optional local authentication adds ownership isolation.

HTML reports are self-contained and use a nonce-based Content Security Policy. Values are encoded before entering the document and rendered as text. The test suite checks hostile string handling and report script syntax, and rejects attempts to access socket, HTTP, DNS, TLS, or Fetch entry points during engine analysis.

Hermes tools expose scoped JSON. Keep Hermes inference, tool outputs and conversation storage local for offline investigations. Hermes provider configuration determines where agent context is processed.

Live monitoring starts after session-specific authorization. It reads local OS state and can optionally observe packets visible from the selected interface. The live collector saves derived metadata and timestamps and keeps neither raw packets nor payload dumps. Optional ICMP probes are limited to the selected interface’s configured on-link IPv4 gateway. The live assistant queries local stored observations. See [the live monitoring guide](LIVE_MONITORING.md) for source coverage and TTL settings.
