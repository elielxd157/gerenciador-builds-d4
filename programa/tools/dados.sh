#!/bin/sh
# Publica só os dados da temporada: horários dos eventos, listas de chefes, catálogo e filtro. Não troca o programa nem obriga ninguém a atualizar:
# quem está com o programa aberto recebe em algumas horas, e os dados entram na próxima vez que ele abrir.
# Antes: atualize os arquivos de dados em web/ e, em web/temporada.js, o número da temporada e a data da conferência.
# Se um arquivo mudou de formato, isto não serve: aumente dataFormat em dados.go e em tools/assinar, e publique uma versão (tools/publicar.sh).
# Uso: sh tools/dados.sh [--ver | CARIMBO]. Com --ver, só prepara dist/dados.zip, sem enviar. Com o carimbo, envia o que já está em dist. RODAPE, se existir, entra no fim da mensagem do commit.
set -e
cd "$(dirname "$0")/.."
[ -f chave-da-versao.key ] || { echo "falta chave-da-versao.key: sem ela o programa das pessoas recusa os dados"; exit 1; }
case "$1" in 20*) d=$1 ;; *)
  d=$(TZ=America/Sao_Paulo date +%Y%m%d%H%M)
  sed -i "s/\\bv: \"20[0-9]\\{10\\}\"/v: \"$d\"/" web/temporada.js
  grep -q "v: \"$d\"" web/temporada.js || { echo "não consegui escrever a versão em web/temporada.js"; exit 1; }
  node --test test/*.test.js >/dev/null || { echo "os testes não passaram: node --test test/*.test.js"; exit 1; }
  mkdir -p dist
  go run ./tools/assinar dados
esac
[ "$1" != "--ver" ] || exit 0
grep -q "$d" dist/dados.json || { echo "dist/dados.json não é da versão $d"; exit 1; }
t=$(mktemp -d)
trap 'git worktree remove --force "$t/v" 2>/dev/null || true; rm -rf "$t"' EXIT
git worktree prune
git fetch -q origin versoes
git worktree add -q --detach "$t/v" FETCH_HEAD
was=$(grep -o 'versao[^0-9]*20[0-9]\{10\}' "$t/v/dados/dados.json" 2>/dev/null | grep -o '20[0-9]*$' || true)
[ -z "$was" ] || [ "$d" -gt "$was" ] || { echo "já existem os dados $was, iguais ou mais novos"; exit 1; }
mkdir -p "$t/v/dados"
cp dist/dados.zip "$t/v/dados/$d.zip"
cp dist/dados.json "$t/v/dados/"
# Ficam os três últimos, para não cortar quem está baixando
ls "$t"/v/dados/20*.zip | sort -r | tail -n +4 | xargs -r rm
git -C "$t/v" add -A
git -C "$t/v" commit -q -m "Dados da temporada, $d" ${RODAPE:+-m "$RODAPE"}
git -C "$t/v" push -q origin HEAD:refs/heads/versoes
echo "dados publicados: $d"
