#!/usr/bin/env bash
# Run ONCE. Creates the permanent signing key and prints it as base64 for the GitHub secret DEBUG_KEYSTORE_BASE64.
# KEEP eatmate-debug.keystore SAFE (backup it). If you lose it, phones must uninstall the app before they can update.
set -e
keytool -genkeypair -v -keystore eatmate-debug.keystore -storepass android -keypass android \
  -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 36500 -dname "CN=EatMate,O=EatMate Bollima,C=PH"
echo; echo "=== Copy everything between the lines into GitHub > Settings > Secrets > DEBUG_KEYSTORE_BASE64 ==="
base64 -w0 eatmate-debug.keystore 2>/dev/null || base64 eatmate-debug.keystore | tr -d '\n'
echo; echo "=== end ==="
