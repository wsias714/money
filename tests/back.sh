#!/usr/bin/env bash
# Replays Back across tabs in headless Chromium, on a fresh build with made-up data.
cd "$(dirname "$0")/.." && exec node tests/back.mjs
