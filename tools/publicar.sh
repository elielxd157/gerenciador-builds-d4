#!/bin/sh
# Publica uma versão nova no GitHub: compila, assina e cria a versão com o zip e o aviso (versao.json).
# Quem abrir o programa depois disso precisa atualizar para continuar, então publique só o que já foi testado.
# Antes: escreva em novidades.txt o que mudou, uma coisa por linha. Precisa do gh com acesso e de chave-da-versao.key.
set -e
cd "$(dirname "$0")/.."
repo=$(sed -n 's/^var repo = "\(.*\)"$/\1/p' rede.go)
[ -n "$repo" ] || { echo "falta o repositório em rede.go"; exit 1; }
[ -f chave-da-versao.key ] || { echo "falta chave-da-versao.key: sem ela o programa das pessoas recusa a versão"; exit 1; }
d=${1:-$(TZ=America/Sao_Paulo date +%Y%m%d%H%M)}
v="$(echo "$d" | cut -c7-8)/$(echo "$d" | cut -c5-6) $(echo "$d" | cut -c9-10):$(echo "$d" | cut -c11-12)"
if [ -z "$1" ]; then # com o carimbo dado, publica o que já está em dist
  mkdir -p dist
  GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui -X 'main.version=$v' -X main.stamp=$d" -o dist/GerenciadorBuildsD4.exe .
  go run ./tools/assinar "$d"
fi
grep -q "$d" dist/versao.json || { echo "dist/versao.json não é da versão $d"; exit 1; }
gh release create "v$d" dist/GerenciadorBuildsD4.zip dist/versao.json --repo "$repo" --title "Versão $v" --notes-file novidades.txt --latest
