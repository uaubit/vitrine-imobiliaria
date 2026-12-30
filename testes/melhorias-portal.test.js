// Testes das melhorias de 30/12/2026: recuperação de senha (token de uso
// único + envio Resend simulado), página de favoritos e compartilhamento
// Open Graph por imóvel (/imovel/<código>). Rodar: npm test
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const RAIZ = path.join(__dirname, "..");

// ---------- Resend simulado ----------
const emailsEnviados = [];
const mockResend = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    if (req.headers.authorization !== "Bearer chave-resend-teste") {
      res.writeHead(401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ message: "chave inválida" }));
    }
    if (req.method === "POST" && req.url === "/emails") {
      emailsEnviados.push(JSON.parse(corpo || "{}"));
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ id: "email_teste_" + emailsEnviados.length }));
    }
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "rota não simulada" }));
  });
});

function subirPortal(envExtra) {
  return new Promise((resolve, reject) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "portal-melhorias-"));
    const porta = 20000 + Math.floor(Math.random() * 20000);
    const proc = spawn(process.execPath, ["server.js"], {
      cwd: RAIZ,
      env: { ...process.env, PORT: String(porta), DATA_DIR: dataDir,
        UPLOADS_DIR: path.join(dataDir, "uploads"), SEED_EXEMPLOS: "1",
        SITE_URL: "https://portal.exemplo", INSTALL_TOKEN: "token-instalacao-teste",
        ...envExtra },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let saida = "";
    proc.stdout.on("data", (c) => {
      saida += c;
      if (saida.includes("Portal Grupo Reis")) resolve({ proc, base: `http://127.0.0.1:${porta}`, dataDir });
    });
    proc.stderr.on("data", (c) => (saida += c));
    proc.on("exit", () => reject(new Error("portal encerrou: " + saida)));
    setTimeout(() => reject(new Error("portal não subiu: " + saida)), 10000);
  });
}

async function chamar(base, rota, { method = "GET", body, cookie } = {}) {
  const r = await fetch(base + rota, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  return { status: r.status, dados, cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
}
const lerDB = (portal) => JSON.parse(fs.readFileSync(path.join(portal.dataDir, "db.json"), "utf8"));
async function esperar(condicao, rotulo) {
  for (let i = 0; i < 50; i++) {
    if (condicao()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("tempo esgotado esperando: " + rotulo);
}

let portal, cookieUsuario;
const EMAIL = "visitante@teste.exemplo";

before(async () => {
  await new Promise((r) => mockResend.listen(0, "127.0.0.1", r));
  portal = await subirPortal({
    RESEND_API_KEY: "chave-resend-teste",
    RESEND_API_URL: `http://127.0.0.1:${mockResend.address().port}`,
  });
  const cadastro = await chamar(portal.base, "/api/cadastro", { method: "POST", body: {
    nome: "Visitante Teste", email: EMAIL, telefone: "(31) 99999-0002",
    tipo: "cliente", senha: "senha-antiga-1",
  } });
  assert.equal(cadastro.status, 201, JSON.stringify(cadastro.dados));
  cookieUsuario = cadastro.cookie;
});

after(() => { portal?.proc.kill(); mockResend.close(); });

// ---------- recuperação de senha ----------
test("pedido de recuperação é neutro e não vaza se o e-mail existe", async () => {
  const inexistente = await chamar(portal.base, "/api/recuperar-senha",
    { method: "POST", body: { email: "ninguem@teste.exemplo" } });
  const existente = await chamar(portal.base, "/api/recuperar-senha",
    { method: "POST", body: { email: EMAIL } });
  assert.equal(inexistente.status, 200);
  assert.equal(existente.status, 200);
  assert.deepEqual(existente.dados, inexistente.dados);
  const db = lerDB(portal);
  assert.equal(db.emailOutbox.filter((e) => e.template === "recuperar-senha").length, 1);
  assert.equal(db.emailOutbox.find((e) => e.template === "recuperar-senha").para, EMAIL);
  // No banco fica só o hash do token, nunca o token em si.
  assert.equal(db.recuperacoesSenha.length, 1);
  assert.match(db.recuperacoesSenha[0].tokenHash, /^[a-f0-9]{64}$/);
});

test("e-mail de recuperação sai pelo Resend com link de uso único", async () => {
  await esperar(() => emailsEnviados.some((e) => e.to?.includes(EMAIL) && /redefinir-senha\?token=/.test(e.text || "")),
    "e-mail de recuperação no Resend simulado");
  const email = emailsEnviados.find((e) => /redefinir-senha\?token=/.test(e.text || ""));
  assert.match(email.subject, /Redefina sua senha/);
  assert.match(email.from, /atendimento@gruporeisimobiliario\.com\.br/);
  portal.tokenRecuperacao = email.text.match(/token=([a-f0-9]{64})/)[1];
  assert.ok(portal.tokenRecuperacao);
  // Depois de enviado, o token não fica guardado na fila.
  await esperar(() => lerDB(portal).emailOutbox
    .find((e) => e.template === "recuperar-senha")?.status === "enviado", "outbox marcada enviada");
  const item = lerDB(portal).emailOutbox.find((e) => e.template === "recuperar-senha");
  assert.ok(!item.corpo.includes(portal.tokenRecuperacao), "token mascarado na fila após envio");
});

test("token errado não redefine; token válido redefine uma única vez", async () => {
  const errado = await chamar(portal.base, "/api/redefinir-senha",
    { method: "POST", body: { token: "f".repeat(64), senha: "senha-nova-123" } });
  assert.equal(errado.status, 400);

  const curta = await chamar(portal.base, "/api/redefinir-senha",
    { method: "POST", body: { token: portal.tokenRecuperacao, senha: "curta" } });
  assert.equal(curta.status, 400);

  const ok = await chamar(portal.base, "/api/redefinir-senha",
    { method: "POST", body: { token: portal.tokenRecuperacao, senha: "senha-nova-123" } });
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));

  const reutilizado = await chamar(portal.base, "/api/redefinir-senha",
    { method: "POST", body: { token: portal.tokenRecuperacao, senha: "outra-senha-456" } });
  assert.equal(reutilizado.status, 400);

  const loginAntigo = await chamar(portal.base, "/api/login",
    { method: "POST", body: { email: EMAIL, senha: "senha-antiga-1" } });
  assert.equal(loginAntigo.status, 401);
  const loginNovo = await chamar(portal.base, "/api/login",
    { method: "POST", body: { email: EMAIL, senha: "senha-nova-123" } });
  assert.equal(loginNovo.status, 200);
  // Sessão aberta antes da troca foi encerrada.
  const eu = await chamar(portal.base, "/api/eu", { cookie: cookieUsuario });
  assert.equal(eu.dados.usuario, null);
});

test("token expirado não redefine a senha", async () => {
  const portalExpirado = await subirPortal({ RECUPERACAO_SENHA_MINUTOS: "0",
    RESEND_API_KEY: "chave-resend-teste",
    RESEND_API_URL: `http://127.0.0.1:${mockResend.address().port}` });
  try {
    const antes = emailsEnviados.length;
    await chamar(portalExpirado.base, "/api/cadastro", { method: "POST", body: {
      nome: "Expirado Teste", email: "expirado@teste.exemplo", tipo: "cliente", senha: "senha-antiga-1",
    } });
    await chamar(portalExpirado.base, "/api/recuperar-senha",
      { method: "POST", body: { email: "expirado@teste.exemplo" } });
    await esperar(() => emailsEnviados.slice(antes)
      .some((e) => e.to?.includes("expirado@teste.exemplo") && /token=/.test(e.text || "")),
      "e-mail do token expirado");
    const email = emailsEnviados.slice(antes).find((e) => /token=/.test(e.text || ""));
    const token = email.text.match(/token=([a-f0-9]{64})/)[1];
    const r = await chamar(portalExpirado.base, "/api/redefinir-senha",
      { method: "POST", body: { token, senha: "senha-nova-123" } });
    assert.equal(r.status, 400);
    assert.match(r.dados.erro, /expirado|inválido/);
  } finally { portalExpirado.proc.kill(); }
});

test("painel nunca mostra o token de recuperação na fila de e-mails", async () => {
  const setup = await chamar(portal.base, "/api/admin/setup", { method: "POST", body: {
    token: "token-instalacao-teste", usuario: "admin", senha: "senha-admin-teste1",
  } });
  assert.equal(setup.status, 201, JSON.stringify(setup.dados));
  const outbox = await chamar(portal.base, "/api/admin/emails/outbox", { cookie: setup.cookie });
  assert.equal(outbox.status, 200);
  assert.ok(!JSON.stringify(outbox.dados).includes(portal.tokenRecuperacao));
  portal.cookieAdmin = setup.cookie;
});

// ---------- Open Graph por imóvel ----------
test("link limpo /imovel/<código> traz og:title, og:description e og:image do imóvel", async () => {
  const r = await fetch(portal.base + "/imovel/GR-EXEMPLO-1");
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<meta property="og:title" content="Casa 4 quartos com quintal[^"]*Buritis, Belo Horizonte \| Grupo Reis Imobiliário">/);
  assert.match(html, /<meta property="og:description" content="À venda · R\$ 890\.000 · Buritis, Belo Horizonte\./);
  assert.match(html, /<meta property="og:image" content="https:\/\/portal\.exemplo\/assets\/hero-casa\.jpg">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/portal\.exemplo\/imovel\/GR-EXEMPLO-1">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
});

test("imóvel sem foto (ou foto atrás da parede) usa a imagem padrão no og:image", async () => {
  const semFoto = await chamar(portal.base, "/api/admin/imoveis", { method: "POST", cookie: portal.cookieAdmin, body: {
    titulo: "Lote sem foto teste", finalidade: "venda", tipo: "lote", preco: 150000,
    cidade: "Contagem", bairro: "Centro", fotos: [], status: "ativo",
  } });
  assert.equal(semFoto.status, 201, JSON.stringify(semFoto.dados));
  let html = await (await fetch(portal.base + "/imovel/" + semFoto.dados.id)).text();
  assert.match(html, /<meta property="og:image" content="https:\/\/portal\.exemplo\/assets\/hero-casa\.jpg">/);
  assert.match(html, /og:title" content="Lote sem foto teste — Centro, Contagem/);

  const parede = await chamar(portal.base, "/api/admin/imoveis", { method: "POST", cookie: portal.cookieAdmin, body: {
    titulo: "Casa foto travada teste", finalidade: "venda", tipo: "casa", preco: 400000,
    cidade: "Belo Horizonte", bairro: "Savassi", fotos: ["https://exemplo.com/foto-secreta.jpg"],
    paredeCadastro: true, fotosLivres: 0, status: "ativo",
  } });
  assert.equal(parede.status, 201, JSON.stringify(parede.dados));
  html = await (await fetch(portal.base + "/imovel/" + parede.dados.id)).text();
  assert.ok(!html.includes("foto-secreta"), "foto atrás da parede não vaza no compartilhamento");
  assert.match(html, /og:image" content="https:\/\/portal\.exemplo\/assets\/hero-casa\.jpg"/);
});

test("imóvel inexistente no link limpo responde 404 com o portal", async () => {
  const r = await fetch(portal.base + "/imovel/NAO-EXISTE");
  assert.equal(r.status, 404);
  assert.match(await r.text(), /Grupo Reis/);
});

// ---------- favoritos (tela) ----------
test("página de favoritos existe: menu, rota, listar/remover e estado vazio", async () => {
  const index = await (await fetch(portal.base + "/")).text();
  assert.match(index, /href="#\/favoritos" id="linkFavoritos"/);
  const app = await (await fetch(portal.base + "/js/app.js")).text();
  assert.match(app, /function paginaFavoritos\(\)/);
  assert.match(app, /caminho === "\/favoritos"\) paginaFavoritos\(\)/);
  assert.match(app, /data-remover-fav/); // botão remover explícito
  assert.match(app, /Nenhum favorito ainda/); // estado vazio amigável
  assert.match(app, /gr_favoritos/); // persiste no navegador
  assert.match(app, /atualizarContadorFavoritos/); // contador no menu
  // Compartilhar no detalhe: WhatsApp com link limpo + copiar link.
  assert.match(app, /Compartilhar no WhatsApp/);
  assert.match(app, /location\.origin\}\/imovel\//);
  // Esqueci minha senha + página de redefinir.
  assert.match(app, /Esqueci minha senha/);
  assert.match(app, /function paginaRedefinirSenha/);
  assert.match(app, /caminho === "\/redefinir-senha"/);
});
