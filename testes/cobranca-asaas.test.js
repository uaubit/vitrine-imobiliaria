// Testes da cobrança automática da taxa (Asaas simulado, sem conta real).
// Rodar: npm test   (node --test testes/)
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const RAIZ = path.join(__dirname, "..");
const TOKEN_WEBHOOK = "token-de-teste-webhook-asaas-0123456789";

// ---------- Asaas simulado ----------
let proximaExpiracao = null; // ISO; null = +3 dias
const statusCobrancas = new Map(); // pay_id -> status
let seqCobranca = 0;
const mockAsaas = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    const dados = corpo ? JSON.parse(corpo) : {};
    const responder = (status, obj) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    if (req.headers.access_token !== "chave-de-teste") return responder(401, { errors: [{ description: "chave inválida" }] });
    if (req.method === "POST" && req.url === "/v3/customers") {
      if (!dados.cpfCnpj) return responder(400, { errors: [{ description: "cpfCnpj obrigatório" }] });
      return responder(200, { id: "cus_teste1" });
    }
    if (req.method === "POST" && req.url === "/v3/payments") {
      const id = "pay_teste" + ++seqCobranca;
      statusCobrancas.set(id, "PENDING");
      return responder(200, { id, status: "PENDING", value: dados.value, invoiceUrl: "https://sandbox.exemplo/i/" + id });
    }
    const mQr = req.url.match(/^\/v3\/payments\/(.+)\/pixQrCode$/);
    if (req.method === "GET" && mQr)
      return responder(200, {
        encodedImage: "iVBORw0KGgo=",
        payload: "00020101021226880014br.gov.bcb.pix-teste-" + mQr[1],
        expirationDate: proximaExpiracao || new Date(Date.now() + 3 * 24 * 3600e3).toISOString(),
      });
    const mPag = req.url.match(/^\/v3\/payments\/(.+)$/);
    if (req.method === "GET" && mPag)
      return responder(200, { id: mPag[1], status: statusCobrancas.get(mPag[1]) || "PENDING", value: 9.9 });
    return responder(404, { errors: [{ description: "rota não simulada: " + req.url }] });
  });
});

// ---------- portal sob teste ----------
function subirPortal(envExtra) {
  return new Promise((resolve, reject) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "portal-teste-"));
    const porta = 20000 + Math.floor(Math.random() * 20000);
    const proc = spawn(process.execPath, ["server.js"], {
      cwd: RAIZ,
      env: { ...process.env, PORT: String(porta), DATA_DIR: dataDir, UPLOADS_DIR: path.join(dataDir, "uploads"), ...envExtra },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let saida = "";
    proc.stdout.on("data", (c) => {
      saida += c;
      if (saida.includes("Portal Rei do Imóvel")) resolve({ proc, base: `http://127.0.0.1:${porta}`, dataDir });
    });
    proc.stderr.on("data", (c) => (saida += c));
    proc.on("exit", () => reject(new Error("portal encerrou: " + saida)));
    setTimeout(() => reject(new Error("portal não subiu: " + saida)), 10000);
  });
}

async function chamar(base, rota, { method = "GET", body, cookie, headers = {} } = {}) {
  const r = await fetch(base + rota, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const dados = await r.json().catch(() => ({}));
  return { status: r.status, dados, cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
}

let mockPorta, portal, cookieCorretor;

before(async () => {
  await new Promise((r) => mockAsaas.listen(0, "127.0.0.1", r));
  mockPorta = mockAsaas.address().port;
  portal = await subirPortal({
    ASAAS_API_KEY: "chave-de-teste",
    ASAAS_WEBHOOK_TOKEN: TOKEN_WEBHOOK,
    ASAAS_API_URL: `http://127.0.0.1:${mockPorta}/v3`,
  });
});

after(() => {
  portal?.proc.kill();
  mockAsaas.close();
});

async function cadastrarCorretor(base, email) {
  const r = await chamar(base, "/api/cadastro", { method: "POST", body: {
    nome: "Corretora Teste", email, telefone: "(31) 99999-0000", tipo: "corretor",
    creci: "MG 123456", cpfCnpj: "529.982.247-25", senha: "senha-de-teste-1",
  } });
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  return r.cookie;
}

async function anunciar(base, cookie, titulo) {
  const r = await chamar(base, "/api/anunciante/imoveis", { method: "POST", cookie, body: {
    titulo, finalidade: "venda", tipo: "casa", preco: 300000, cidade: "Belo Horizonte", bairro: "Buritis",
  } });
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  return r.dados;
}

function webhook(base, evento, pagamento, token = TOKEN_WEBHOOK) {
  return chamar(base, "/api/webhooks/asaas", {
    method: "POST",
    headers: { "asaas-access-token": token },
    body: { id: evento.id, event: evento.tipo, payment: pagamento },
  });
}

test("cadastro de corretor exige CPF/CNPJ válido", async () => {
  const semDoc = await chamar(portal.base, "/api/cadastro", { method: "POST", body: {
    nome: "Sem Doc", email: "semdoc@teste.exemplo", telefone: "(31) 99999-0001",
    tipo: "corretor", creci: "MG 111", senha: "senha-de-teste-1",
  } });
  assert.equal(semDoc.status, 400);
  cookieCorretor = await cadastrarCorretor(portal.base, "corretora@teste.exemplo");
});

test("anúncio gera cobrança Pix automática com QR e copia-e-cola", async () => {
  const { imovel, pagamento, cobrancaAutomatica } = await anunciar(portal.base, cookieCorretor, "Casa teste cobrança");
  assert.equal(cobrancaAutomatica, true);
  assert.equal(imovel.status, "aguardando_pagamento");
  assert.equal(pagamento.metodo, "asaas_pix");
  assert.equal(pagamento.status, "aguardando");
  assert.ok(pagamento.asaasPaymentId.startsWith("pay_teste"));
  assert.ok(pagamento.pixPayload.includes("br.gov.bcb.pix"));
  assert.ok(pagamento.pixQrCodeImage);
  assert.ok(pagamento.expiraEm);
  portal.pagamento1 = pagamento;
  portal.imovel1 = imovel;
});

test("webhook com token errado é recusado e não confirma", async () => {
  const r = await webhook(portal.base,
    { id: "evt_errado", tipo: "PAYMENT_RECEIVED" },
    { id: portal.pagamento1.asaasPaymentId, externalReference: portal.pagamento1.id, status: "RECEIVED", value: 9.9 },
    "token-errado");
  assert.equal(r.status, 401);
});

test("webhook PAYMENT_RECEIVED confirma e manda p/ moderação; duplicado é idempotente", async () => {
  const corpo = { id: portal.pagamento1.asaasPaymentId, externalReference: portal.pagamento1.id, status: "RECEIVED", value: 9.9 };
  const r1 = await webhook(portal.base, { id: "evt_1", tipo: "PAYMENT_RECEIVED" }, corpo);
  assert.equal(r1.status, 200);
  const r2 = await webhook(portal.base, { id: "evt_1", tipo: "PAYMENT_RECEIVED" }, corpo);
  assert.equal(r2.dados.duplicado, true);
  // Mesmo pagamento, evento novo: continua confirmado uma vez só.
  await webhook(portal.base, { id: "evt_1b", tipo: "PAYMENT_CONFIRMED" }, corpo);

  const pagamentos = await chamar(portal.base, "/api/anunciante/pagamentos", { cookie: cookieCorretor });
  const p = pagamentos.dados.find((x) => x.id === portal.pagamento1.id);
  assert.equal(p.status, "confirmado");
  assert.equal(p.origemConfirmacao, "asaas_webhook");
  const imoveis = await chamar(portal.base, "/api/anunciante/imoveis", { cookie: cookieCorretor });
  assert.equal(imoveis.dados.find((i) => i.id === portal.imovel1.id).status, "pendente_moderacao");
});

test("webhook com valor divergente não confirma", async () => {
  const { pagamento } = await anunciar(portal.base, cookieCorretor, "Casa valor divergente");
  await webhook(portal.base, { id: "evt_valor", tipo: "PAYMENT_RECEIVED" },
    { id: pagamento.asaasPaymentId, externalReference: pagamento.id, status: "RECEIVED", value: 1.0 });
  const pagamentos = await chamar(portal.base, "/api/anunciante/pagamentos", { cookie: cookieCorretor });
  const p = pagamentos.dados.find((x) => x.id === pagamento.id);
  assert.equal(p.status, "aguardando");
  assert.ok(p.alertaValor);
});

test("cobrança vencida expira sem liberar; reemitir gera nova e verificar confirma", async () => {
  const { imovel, pagamento } = await anunciar(portal.base, cookieCorretor, "Casa expira e reemite");
  await webhook(portal.base, { id: "evt_overdue", tipo: "PAYMENT_OVERDUE" },
    { id: pagamento.asaasPaymentId, externalReference: pagamento.id, status: "OVERDUE", value: 9.9 });
  let pagamentos = await chamar(portal.base, "/api/anunciante/pagamentos", { cookie: cookieCorretor });
  assert.equal(pagamentos.dados.find((x) => x.id === pagamento.id).status, "expirado");
  let imoveis = await chamar(portal.base, "/api/anunciante/imoveis", { cookie: cookieCorretor });
  assert.equal(imoveis.dados.find((i) => i.id === imovel.id).status, "aguardando_pagamento");

  const reemissao = await chamar(portal.base, `/api/anunciante/pagamentos/${pagamento.id}/reemitir`,
    { method: "POST", cookie: cookieCorretor, body: {} });
  assert.equal(reemissao.status, 200, JSON.stringify(reemissao.dados));
  assert.equal(reemissao.dados.status, "aguardando");
  assert.notEqual(reemissao.dados.asaasPaymentId, pagamento.asaasPaymentId);
  assert.ok(reemissao.dados.pixPayload);

  statusCobrancas.set(reemissao.dados.asaasPaymentId, "RECEIVED");
  const verificacao = await chamar(portal.base, `/api/anunciante/pagamentos/${pagamento.id}/verificar`,
    { method: "POST", cookie: cookieCorretor });
  assert.equal(verificacao.dados.status, "confirmado");
  imoveis = await chamar(portal.base, "/api/anunciante/imoveis", { cookie: cookieCorretor });
  assert.equal(imoveis.dados.find((i) => i.id === imovel.id).status, "pendente_moderacao");
});

test("QR já vencido expira na leitura dos pagamentos", async () => {
  proximaExpiracao = new Date(Date.now() - 3600e3).toISOString();
  const { pagamento } = await anunciar(portal.base, cookieCorretor, "Casa QR vencido");
  proximaExpiracao = null;
  const pagamentos = await chamar(portal.base, "/api/anunciante/pagamentos", { cookie: cookieCorretor });
  assert.equal(pagamentos.dados.find((x) => x.id === pagamento.id).status, "expirado");
});

test("comprovante manual não vale p/ cobrança automática", async () => {
  const { pagamento } = await anunciar(portal.base, cookieCorretor, "Casa sem comprovante");
  const r = await chamar(portal.base, `/api/anunciante/pagamentos/${pagamento.id}/comprovante`,
    { method: "POST", cookie: cookieCorretor, body: { nota: "paguei" } });
  assert.equal(r.status, 409);
});

test("sem chave Asaas e sem Pix manual: modo seguro, direto p/ moderação", async () => {
  const portalSemChave = await subirPortal({ ASAAS_API_KEY: "", ASAAS_WEBHOOK_TOKEN: "" });
  try {
    const cookie = await cadastrarCorretor(portalSemChave.base, "semchave@teste.exemplo");
    const { imovel, pagamento, cobrancaAutomatica } = await anunciar(portalSemChave.base, cookie, "Casa modo seguro");
    assert.equal(cobrancaAutomatica, false);
    assert.equal(pagamento, null);
    assert.equal(imovel.status, "pendente_moderacao");
    const wh = await webhook(portalSemChave.base, { id: "evt_x", tipo: "PAYMENT_RECEIVED" }, { id: "pay_x", value: 9.9 });
    assert.equal(wh.status, 503);
  } finally {
    portalSemChave.proc.kill();
  }
});
