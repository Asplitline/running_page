#!/usr/bin/env bash
# 佳明 token 的缓存加解密。公开仓库的 Actions Cache 能被 fork PR 读到,只允许密文进缓存。
#   open: 解密缓存得到 token 文件;无缓存或解不开时用 Secret 重建
#   seal: 把(可能已轮换的)token 文件加密,供缓存步骤保存
# 密钥就是 GARMIN_SECRET_STRING_CN 本身:更换 Secret 后旧密文自然解不开,会自动改用新 Secret。
set -euo pipefail
umask 077

token_dir=.garmin_token
token_file=$token_dir/garmin_tokens.json
sealed_file=.garmin_token_sealed/token.enc

if [[ -z "${GARMIN_SECRET_STRING_CN:-}" ]]; then
  echo "::error::GARMIN_SECRET_STRING_CN 未配置,无法认证"
  exit 1
fi
export GARMIN_SECRET_STRING_CN

crypt() {
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 \
    -pass env:GARMIN_SECRET_STRING_CN "$@"
}

is_token_file() {
  python3 -I -c 'import json, sys; sys.exit(not json.load(open(sys.argv[1])).get("di_refresh_token"))' \
    "$1" 2>/dev/null
}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

case "${1:-}" in
  open)
    mkdir -p "$token_dir"
    # CBC 不带完整性校验,错误密钥偶尔也能"解密成功",所以还要核对内容
    if [[ -s "$sealed_file" ]]; then
      if crypt -d -in "$sealed_file" -out "$work/token.tar" 2>/dev/null \
        && tar -xf "$work/token.tar" -C "$work" 2>/dev/null \
        && is_token_file "$work/garmin_tokens.json"; then
        rm "$work/token.tar"
        cp "$work"/*.json "$token_dir/"
        echo "token 文件已从加密缓存恢复"
        exit 0
      fi
      echo "::notice::加密缓存解不开(通常是 Secret 已更新),改用当前 Secret"
    fi
    rm -f "$token_dir"/*.json
    printf '%s' "$GARMIN_SECRET_STRING_CN" > "$token_file"
    echo "已用 Secret 写出 token 文件"
    ;;
  seal)
    if [[ ! -s "$token_file" ]]; then
      echo "没有 token 文件,跳过缓存"
      exit 0
    fi
    mkdir -p "$(dirname "$sealed_file")"
    files=(garmin_tokens.json)
    [[ -f "$token_dir/garmin_token_audit.json" ]] && files+=(garmin_token_audit.json)
    tar -cf "$work/token.tar" -C "$token_dir" "${files[@]}"
    crypt -salt -in "$work/token.tar" -out "$sealed_file"
    echo "sealed=true" >> "${GITHUB_OUTPUT:-/dev/null}"
    ;;
  *)
    echo "用法: $0 open|seal" >&2
    exit 2
    ;;
esac
