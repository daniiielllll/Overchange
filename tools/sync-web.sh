#!/bin/sh
# Copies the shared screen code into the web app.
set -e
S=app/src/main/assets
mkdir -p docs/js
cp $S/js/*.js docs/js/
cp $S/app.css $S/catalog.json docs/
