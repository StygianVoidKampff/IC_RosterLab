# Emmotes server-call reference

The read-only adapter in `dashboard/local/game-server-sync.mjs` adapts the discovery, boilerplate and account-read protocol from [Emmotes/ic_servercalls](https://github.com/Emmotes/ic_servercalls), commit `255d9159262e9416942cf9e222a790f2d2ce7ccc`.

Copyright (c) 2024 Emmote (@Emmotes). Licensed under MIT; see LICENSE alongside this file.

Only server discovery, user details, and filtered definitions are implemented. The upstream application's game-changing features are not bundled. Credentials travel in HTTPS POST bodies to validated Idle Champions server hosts, never in URLs, logs, exports, or browser responses.

Further Emmotes tools: https://github.com/Emmotes/emmotes.github.io/tree/main/docs
