#!/bin/sh
# Publica uma versão nova: compila, assina e envia o zip e o aviso (versao.json) para o ramo "versoes" do GitHub.
# Quem abrir o programa depois disso precisa atualizar para continuar, então publique só o que já foi testado.
# Antes: escreva em novidades.txt o que mudou, uma coisa por linha. Precisa de acesso de escrita e de chave-da-versao.key.
# Uso: sh tools/publicar.sh [CARIMBO]. Com o carimbo (AAAAMMDDhhmm), envia o que já está em dist em vez de compilar.
# RODAPE, se existir, entra no fim da mensagem do commit.
set -e
cd "$(dirname "$0")/.."
[ -f chave-da-versao.key ] || { echo "falta chave-da-versao.key: sem ela o programa das pessoas recusa a versão"; exit 1; }
d=${1:-$(TZ=America/Sao_Paulo date +%Y%m%d%H%M)}
v="$(echo "$d" | cut -c7-8)/$(echo "$d" | cut -c5-6) $(echo "$d" | cut -c9-10):$(echo "$d" | cut -c11-12)"
if [ -z "$1" ]; then
  mkdir -p dist
  GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui -X 'main.version=$v' -X main.stamp=$d" -o dist/GerenciadorBuildsD4.exe .
  go run ./tools/assinar "$d"
fi
grep -q "$d" dist/versao.json || { echo "dist/versao.json não é da versão $d"; exit 1; }
t=$(mktemp -d)
trap 'git worktree remove --force "$t/v" 2>/dev/null || true; git branch -qD versoes-nova 2>/dev/null || true; rm -rf "$t"' EXIT
git worktree prune
if git fetch -q origin versoes 2>/dev/null; then
  git worktree add -q --detach "$t/v" FETCH_HEAD
else # primeira versão
  git worktree add -q --detach "$t/v"
  git -C "$t/v" checkout -q --orphan versoes-nova
  git -C "$t/v" rm -rfq .
fi
was=$(grep -o '20[0-9]\{10\}' "$t/v/versao.json" 2>/dev/null | head -1 || true)
[ -z "$was" ] || [ "$d" -gt "$was" ] || { echo "já existe a versão $was, igual ou mais nova"; exit 1; }
mkdir "$t/v/$d"
cp dist/GerenciadorBuildsD4.zip "$t/v/$d/"
cp dist/GerenciadorBuildsD4.zip dist/versao.json "$t/v/"
# Ficam as três últimas pastas, para não cortar quem está baixando
ls -d "$t"/v/20[0-9]* | sort -r | tail -n +4 | xargs -r rm -r
git -C "$t/v" add -A
git -C "$t/v" commit -q -m "Versão $v" ${RODAPE:+-m "$RODAPE"}
git -C "$t/v" push -q origin HEAD:refs/heads/versoes
echo "publicada: $v"
