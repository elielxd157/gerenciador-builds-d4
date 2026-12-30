"use strict";
const test = require("node:test"), fs = require("fs"), path = require("path"), vm = require("node:vm");
// As telas dividem o mesmo espaço de nomes: o mesmo nome em dois arquivos derruba um deles inteiro
test("nenhum nome repetido entre os arquivos da página", () => {
  const web = path.join(__dirname, "../web"), files = [...fs.readFileSync(path.join(web, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((f) => !f.startsWith("ocr/"));
  new vm.Script(files.map((f) => fs.readFileSync(path.join(web, f), "utf8").replace(/^"use strict";/, "")).join("\n;\n"));
});
