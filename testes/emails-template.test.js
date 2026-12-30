// Template visual dos e-mails automáticos: cabeçalho preto/dourado, rodapé
// legível (Portal Rei do Imóvel, atendimento, WhatsApp), HTML + texto puro.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const RAIZ = path.join(__dirname, "..");
const enviados = [];
const mockResend = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    enviados.push(JSON.parse(corpo || "{}"));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ id: "email_teste_" + enviados.length }));
  });
});

let portal;
before(async () => {
  await new Promise((r) => mockResend.listen(0, "127.0.0.1", r));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "portal-emails-"));
  const porta = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: RAIZ,
    env: { ...process.env, PORT: String(porta), DATA_DIR: dataDir,
      UPLOADS_DIR: path.join(dataDir, "uploads"),
      SITE_URL: "https://portalreidoimovel.com.br",
      RESEND_API_KEY: "chave-resend-teste",
      RESEND_API_URL: `http://127.0.0.1:${mockResend.address().port}` },
    stdio: ["ignore", "pipe", "pipe"],
  });
  portal = { proc, base: `http://127.0.0.1:${porta}` };
  await new Promise((resolve, reject) => {
    let saida = "";
    proc.stdout.on("data", (c) => { saida += c; if (saida.includes("Portal")) resolve(); });
    proc.stderr.on("data", (c) => (saida += c));
    proc.on("exit", () => reject(new Error(saida)));
    setTimeout(() => reject(new Error("não subiu: " + saida)), 10000);
  });
});
after(() => { portal?.proc.kill(); mockResend.close(); });

async function esperar(condicao) {
  for (let i = 0; i < 50; i++) {
    if (condicao()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("tempo esgotado");
}

test("e-mails automáticos saem com template do Portal Rei do Imóvel", async () => {
  const cadastro = await fetch(portal.base + "/api/cadastro", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nome: "Teste <b>Html</b>", email: "teste@exemplo.com",
      tipo: "cliente", senha: "senha-teste-123" }),
  });
  assert.equal(cadastro.status, 201);
  await fetch(portal.base + "/api/recuperar-senha", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste@exemplo.com" }),
  });
  await esperar(() => enviados.length >= 2);

  for (const email of enviados) {
    assert.match(email.from, /Portal Rei do Imóvel <contato@portalreidoimovel\.com\.br>/);
    assert.doesNotMatch(email.subject, /Grupo Reis/);
    // HTML: cabeçalho, rodapé legível, atendimento e WhatsApp clicáveis.
    assert.match(email.html, /PORTAL REI/);
    assert.match(email.html, /DO IMÓVEL/);
    assert.doesNotMatch(email.html, /BELO HORIZONTE E REGIÃO/i, "sem a frase removida a pedido do Eudes");
    assert.doesNotMatch(email.text, /Belo Horizonte e região/i);
    assert.match(email.html, />Portal Rei do Imóvel</);
    assert.match(email.html, /mailto:atendimento@gruporeisimobiliario\.com\.br/);
    assert.match(email.html, /https:\/\/wa\.me\/558005900466/);
    assert.match(email.html, /0800 590 0466/);
    assert.doesNotMatch(email.html, /<b>Html<\/b>/, "nome escapado no HTML");
    // Texto puro com o mesmo rodapé.
    assert.match(email.text, /PORTAL REI DO IMÓVEL/);
    assert.match(email.text, /atendimento@gruporeisimobiliario\.com\.br/);
    assert.match(email.text, /WhatsApp: 0800 590 0466/);
  }
  const recuperacao = enviados.find((e) => /Redefina sua senha/.test(e.subject));
  assert.ok(recuperacao, "e-mail de recuperação enviado");
  assert.match(recuperacao.html, /Redefinir minha senha/);
  assert.match(recuperacao.html, /redefinir-senha\?token=/);
  assert.match(recuperacao.text, /redefinir-senha\?token=/);
});
