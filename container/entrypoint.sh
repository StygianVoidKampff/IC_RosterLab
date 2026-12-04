#!/bin/sh
set -eu
mkdir -p /app/private
chown -R node:node /app/private
exec gosu node "$@"
