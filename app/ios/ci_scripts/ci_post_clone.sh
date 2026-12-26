#!/bin/bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# Install Node 22 if missing (Xcode Cloud macOS images do not bundle Node by default).
if ! command -v node >/dev/null 2>&1; then
  HOMEBREW_NO_AUTO_UPDATE=1 brew install node@22
  NODE22_BIN="$(brew --prefix node@22)/bin"
  export PATH="$NODE22_BIN:$PATH"
fi

# Install Bun 1.3.5 to match packageManager in app/package.json.
if ! command -v bun >/dev/null 2>&1; then
  curl -fsSL https://bun.sh/install | bash -s "bun-v1.3.5"
fi
export PATH="$HOME/.bun/bin:$PATH"

# Install JS dependencies (including patched react-native-readium & foliate-js).
cd "$CI_PRIMARY_REPOSITORY_PATH/app"
bun install --frozen-lockfile

# Point Xcode's React Native build phase at the resolved Node binary.
NODE_BIN="$(command -v node)"
printf 'export NODE_BINARY=%s\n' "$NODE_BIN" > "$CI_PRIMARY_REPOSITORY_PATH/app/ios/.xcode.env.local"

# Install CocoaPods if missing and install iOS pods (applies readium_post_install patches).
if ! command -v pod >/dev/null 2>&1; then
  HOMEBREW_NO_AUTO_UPDATE=1 brew install cocoapods
fi

cd "$CI_PRIMARY_REPOSITORY_PATH/app/ios"
LANG=en_US.UTF-8 pod install --repo-update
