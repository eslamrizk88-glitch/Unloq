#!/bin/sh
set -eu
cd "$(dirname "$0")"
node scripts/check.js
exec node server.js
