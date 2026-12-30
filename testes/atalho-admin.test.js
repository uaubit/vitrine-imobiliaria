// Atalho escondido do painel 30/12/2026: 5 toques na logo ou toque longo
// levam ao /admin; NENHUM link visível nas páginas públicas (pedido do
// Eudes 13:47). Simulação realista de celular: cada toque = pointerdown,
// pointerup e click, com relógio/timers falsos controlados pelo teste.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"); const path = require("path"); const vm = require("vm");
const ler = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

function montarPortal(pathname = "/") {
  let agora = 1_000_000, seq = 0;
  const timers = new Map();
  const ouvintes = {};
  const marca = { addEventListener: (ev, fn) => { (ouvintes[ev] ||= []).push(fn); } };
  const location = { pathname, hash: "", href: pathname };
  const ctx = {
    document: { getElementById: (id) => (id === "marcaLogo" ? marca : null) },
    location,
    window: { scrollTo: () => { ctx.__rolou = true; } },
    Date: { now: () => agora },
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, quando: agora + ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
  };
  vm.createContext(ctx);
  vm.runInContext(ler("js/atalho-admin.js"), ctx);
  const disparar = (ev) => (ouvintes[ev] || []).forEach((fn) => fn({ preventDefault() {} }));
  const avancar = (ms) => {
    const fim = agora + ms;
    for (;;) {
      const prox = [...timers.entries()].filter(([, t]) => t.quando <= fim)
        .sort((a, b) => a[1].quando - b[1].quando)[0];
      if (!prox) break;
      agora = prox[1].quando; timers.delete(prox[0]); prox[1].fn();
    }
    agora = fim;
  };
  const toque = () => { disparar("pointerdown"); avancar(80); disparar("pointerup"); disparar("click"); };
  return { location, ctx, disparar, avancar, toque };
}

test("páginas públicas não têm link visível para /admin", () => {
  assert.doesNotMatch(ler("index.html"), /href="\/admin"/);
  assert.doesNotMatch(ler("index.html"), /Área do administrador/);
});

test("assets versionados (?v=) furam o cache do JS antigo no celular", () => {
  assert.match(ler("index.html"), /js\/atalho-admin\.js\?v=[\w]+/);
  assert.match(ler("index.html"), /js\/app\.js\?v=[\w]+/);
  assert.match(ler("index.html"), /css\/styles\.css\?v=[\w]+/);
});

test("5 toques rápidos na logo abrem /admin", () => {
  const p = montarPortal();
  for (let i = 0; i < 5; i++) { p.toque(); p.avancar(250); }
  assert.equal(p.location.href, "/admin");
});

test("5 toques espaçados (900ms) também abrem /admin — regressão dos 700ms", () => {
  const p = montarPortal();
  for (let i = 0; i < 5; i++) { p.toque(); p.avancar(900); }
  assert.equal(p.location.href, "/admin");
});

test("toque longo (segurar a logo) abre /admin", () => {
  const p = montarPortal();
  p.disparar("pointerdown"); p.avancar(950);
  assert.equal(p.location.href, "/admin");
  p.disparar("pointerup"); p.disparar("click"); // soltar depois não desfaz
  assert.equal(p.location.href, "/admin");
});

test("clique normal na logo continua indo para a home", () => {
  const p = montarPortal("/imoveis");
  p.toque(); p.avancar(2000);
  assert.equal(p.location.href, "/");
});

test("4 toques não abrem o painel", () => {
  const p = montarPortal();
  for (let i = 0; i < 4; i++) { p.toque(); p.avancar(300); }
  p.avancar(5000);
  assert.notEqual(p.location.href, "/admin");
});
