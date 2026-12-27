#!/bin/bash
# 腦洞安裝精靈（Mac）
cd "$(dirname "$0")" || exit 1
VERSION=v24.24.0
HOME2="$HOME/Library/Application Support/brainhole-setup"
NODE="$HOME2/node-$VERSION/bin/node"
if [ "$(uname -m)" = arm64 ]; then
  ARCH=arm64
  SHA=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
else
  ARCH=x64
  SHA=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
fi
get_node() {
  local name="node-$VERSION-darwin-$ARCH"
  mkdir -p "$HOME2" &&
    curl -fsSL "https://nodejs.org/dist/$VERSION/$name.tar.gz" -o "$HOME2/node.tgz" &&
    echo "$SHA  $HOME2/node.tgz" | shasum -a 256 -c - >/dev/null &&
    rm -rf "$HOME2/$name" "$HOME2/node-$VERSION" &&
    tar -xzf "$HOME2/node.tgz" -C "$HOME2" &&
    mv "$HOME2/$name" "$HOME2/node-$VERSION" &&
    rm -f "$HOME2/node.tgz"
}
if [ ! -x "$NODE" ]; then
  echo
  echo "  正在準備安裝精靈，第一次大約要 1 分鐘，請稍等…"
  if ! get_node; then
    echo "  沒有下載成功。請確認網路連線後，再打開一次「開始安裝-Mac」。"
    read -r -p "  按 Enter 關閉"
    exit 1
  fi
fi
"$NODE" setup/setup.mjs || read -r -p "  按 Enter 關閉"
