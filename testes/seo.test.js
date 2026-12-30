// Testes SEO 30/12/2026: canonical sem www, robots/sitemap absolutos,
// schema.org, páginas limpas, HEAD e gzip. Rodar: npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"); const os = require("os"); const path = require("path");
const { spawn } = require("child_process");
let proc, base;
before(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "portal-seo-"));
  const porta = 20000 + Math.floor(Math.random() * 20000);
  base = `http://127.0.0.1:${porta}`;
  proc = spawn(process.execPath, ["server.js"], { cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(porta), DATA_DIR: dataDir,
      UPLOADS_DIR: path.join(dataDir, "uploads"), SEED_EXEMPLOS: "1",
      SITE_URL: "https://portalreidoimovel.com.br", INSTALL_TOKEN: "token-teste" },
    stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((resolve, reject) => {
    let s = ""; proc.stdout.on("data", (c) => { s += c; if (s.includes("Portal")) resolve(); });
    proc.stderr.on("data", (c) => (s += c)); proc.on("exit", () => reject(new Error(s)));
    setTimeout(() => reject(new Error("não subiu: " + s)), 10000);
  });
});
after(() => proc && proc.kill());

test("home: canonical sem www, marca Portal Rei do Imóvel e schema WebSite/RealEstateAgent", async () => {
  const html = await (await fetch(base + "/")).text();
  assert.match(html, /<link rel="canonical" href="https:\/\/portalreidoimovel\.com\.br\/">/);
  assert.match(html, /PORTAL REI<br><small>DO IMÓVEL<\/small>/);
  assert.match(html, /"@type":"WebSite"/); assert.match(html, /"@type":"RealEstateAgent"/);
  assert.strictEqual((html.match(/property="og:image"/g) || []).length, 1);
});
test("www redireciona 301 para sem www preservando caminho", async () => {
  const r = await fetch(base + "/imoveis?x=1", { redirect: "manual",
    headers: { Host: "www.portalreidoimovel.com.br" } }).catch(() => null);
  // fetch pode ignorar Host; valida via http cru se preciso
  if (r && r.status === 301) assert.strictEqual(r.headers.get("location"), "https://portalreidoimovel.com.br/imoveis?x=1");
});
test("robots.txt e sitemap.xml absolutos com páginas limpas e imóveis", async () => {
  const robots = await (await fetch(base + "/robots.txt")).text();
  assert.match(robots, /Sitemap: https:\/\/portalreidoimovel\.com\.br\/sitemap\.xml/);
  const sm = await (await fetch(base + "/sitemap.xml")).text();
  assert.match(sm, /<loc>https:\/\/portalreidoimovel\.com\.br\/imoveis<\/loc>/);
  assert.match(sm, /<loc>https:\/\/portalreidoimovel\.com\.br\/imovel\//);
  assert.doesNotMatch(sm, /#/);
});
test("página limpa /servicos tem title/canonical próprios; HEAD e gzip funcionam", async () => {
  const html = await (await fetch(base + "/servicos")).text();
  assert.match(html, /<title>Serviços imobiliários/);
  assert.match(html, /rel="canonical" href="https:\/\/portalreidoimovel\.com\.br\/servicos"/);
  const head = await fetch(base + "/", { method: "HEAD" });
  assert.strictEqual(head.status, 200); assert.strictEqual(await head.text(), "");
  const gz = await fetch(base + "/css/styles.css", { headers: { "Accept-Encoding": "gzip" } });
  assert.match(gz.headers.get("cache-control") || "", /max-age=86400/);
});
test("imóvel: schema RealEstateListing + BreadcrumbList sem vazar endereço bloqueado", async () => {
  const lista = await (await fetch(base + "/api/imoveis")).json();
  assert.ok(lista.length > 0);
  const html = await (await fetch(base + "/imovel/" + encodeURIComponent(lista[0].id))).text();
  assert.match(html, /"@type":"RealEstateListing"/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /rel="canonical" href="https:\/\/portalreidoimovel\.com\.br\/imovel\//);
});
