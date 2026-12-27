# volt-cache

Sub-millisecond local disk cache for Node.js CLIs and build tools.

## Why

CI pipelines waste minutes recomputing identical build artifacts across runs. volt-cache stores content-addressed entries locally with zero daemon setup.

## Features

- **Zero Daemon**: Works directly on the filesystem with atomic writes.
- **Content Addressed**: SHA-256 keys guarantee deterministic cache hits.
- **Tiny Footprint**: Under 40 KB with zero native addons.
- **Cross-Platform**: Tested on Linux, macOS, and Windows.

## Quick Start

```bash
$ npx volt-cache exec -- npm run build
# Cached 412 files in 18ms
```
