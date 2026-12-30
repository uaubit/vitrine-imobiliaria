// Atalho do painel 30/12/2026: 5 toques na logo sem recarregar no meio
// (o clique normal segurava a navegação) + link visível no rodapé.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"); const path = require("path");
const ler = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

test("rodapé tem link visível Área do administrador para /admin", () => {
  assert.match(ler("index.html"), /<a href="\/admin">Área do administrador<\/a>/);
});

test("logo: clique não navega de imediato; 5 toques abrem /admin", () => {
  const app = ler("js/app.js");
  const trecho = app.slice(app.indexOf('getElementById("marcaLogo")'));
  // preventDefault em todo clique (antes só no 5º, e a página recarregava)
  assert.match(trecho, /addEventListener\("click", \(e\) => \{\s*e\.preventDefault\(\);/);
  assert.match(trecho, /toquesLogo >= 5\) \{ toquesLogo = 0; location\.href = "\/admin"; return; \}/);
  // clique normal ainda leva à home, só que após a janela dos toques
  assert.match(trecho, /timerLogo = setTimeout\(/);
  assert.match(trecho, /location\.href = "\/";/);
});
