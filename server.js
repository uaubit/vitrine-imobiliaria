// Portal Rei do Imóvel — Node.js sem dependências.
// Site público + painel admin + cadastro de visitantes/anunciantes.
// Persistência JSON em data/db.json. Rodar: node server.js (PORT, padrão 8080)
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");
const zlib = require("zlib");

const ROOT = __dirname;
// Carrega .env simples (KEY=VALUE), sem sobrescrever variáveis já definidas.
try {
  for (const linha of fs.readFileSync(path.join(ROOT, ".env"), "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch { /* sem .env */ }

const PORT = process.env.PORT || 8080;
const PRODUCAO = process.env.NODE_ENV === "production";
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const UPLOADS = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.join(ROOT, "uploads");

// ---------- banco ----------
const TEMPLATES_PADRAO = [
  { id: "cadastro", nome: "Cadastro realizado", ativo: true, assunto: "Bem-vindo(a) ao Portal Rei do Imóvel, {{nome}}", corpo: "Olá, {{nome}}! Seu cadastro no Portal Rei do Imóvel foi realizado com sucesso. Agora você vê fotos, descrição completa e vídeo dos imóveis." },
  { id: "senha", nome: "Senha alterada", ativo: true, assunto: "Sua senha foi alterada — Portal Rei do Imóvel", corpo: "Olá, {{nome}}. A senha da sua conta no Portal Rei do Imóvel foi alterada. Se não foi você, fale conosco no WhatsApp 0800 590 0466." },
  { id: "recuperar-senha", nome: "Recuperar senha", ativo: true, assunto: "Redefina sua senha — Portal Rei do Imóvel", corpo: "Olá, {{nome}}. Recebemos um pedido para redefinir a senha da sua conta no Portal Rei do Imóvel.\n\nClique no link abaixo e escolha uma nova senha (válido por {{validade}} e de uso único):\n{{link}}\n\nSe não foi você que pediu, ignore este e-mail: sua senha continua a mesma." },
  { id: "novo-imovel", nome: "Novo imóvel", ativo: true, assunto: "Novo imóvel no portal: {{imovel_titulo}}", corpo: "Olá, {{nome}}! Novo imóvel publicado: {{imovel_titulo}} ({{imovel_bairro}}, {{imovel_cidade}}) por {{imovel_preco}}. Veja no portal ou chame no WhatsApp 0800 590 0466." },
  { id: "novo-aluguel", nome: "Novo imóvel para alugar", ativo: true, assunto: "Para alugar: {{imovel_titulo}}", corpo: "Olá, {{nome}}! Novo imóvel para alugar: {{imovel_titulo}} ({{imovel_bairro}}, {{imovel_cidade}}) por {{imovel_preco}}/mês. Sem fiador; condições de garantia apresentadas no atendimento." },
  { id: "imovel-venda", nome: "Imóvel à venda", ativo: true, assunto: "À venda: {{imovel_titulo}}", corpo: "Olá, {{nome}}! Imóvel à venda: {{imovel_titulo}} ({{imovel_bairro}}, {{imovel_cidade}}) por {{imovel_preco}}." },
  { id: "destaque", nome: "Novo destaque", ativo: true, assunto: "Destaque do portal: {{imovel_titulo}}", corpo: "Olá, {{nome}}! Novo destaque: {{imovel_titulo}} ({{imovel_bairro}}, {{imovel_cidade}}) por {{imovel_preco}}." },
];
const CONFIG_PADRAO = {
  nome: "Grupo Reis Imobiliário", whatsapp: "558005900466", whatsappExibicao: "0800 590 0466",
  email: "atendimento@gruporeisimobiliario.com.br", cidade: "Belo Horizonte – MG e região metropolitana",
  heroTitulo: "Seu próximo imóvel em Belo Horizonte e região",
  heroSubtitulo: "Casas, apartamentos, lotes e lojas para comprar ou alugar, com atendimento próximo e transparente do Grupo Reis Imobiliário.",
  taxaPublicacao: 9.9, pixChave: "", pixInstrucoes: "Pague via Pix e envie o comprovante no WhatsApp 0800 590 0466. A publicação é liberada após a confirmação do pagamento e a moderação.",
  carrosselAtivo: true, carrosselVelocidade: 5,
  casaPropriaTitulo: "Projeto Casa Própria",
  casaPropriaTexto: "O Projeto Casa Própria é o programa do Grupo Reis Imobiliário para quem tem um lote e quer construir a casa própria com organização e acompanhamento, sem depender de financiamento bancário de 30 anos.\n\nComo funciona: as condições completas são apresentadas pela nossa equipe no atendimento e formalizadas em contrato antes de qualquer assinatura. Quando a modalidade envolver consórcio, ele é administrado por administradora autorizada pelo Banco Central — o Grupo Reis faz o atendimento, a captação e a construção conforme o contrato.\n\nA casa é a nossa casa IPS, modelo inovado, montada pela equipe do Grupo Reis no lote do participante. Para isso, o participante precisa ter o lote e providenciar o radier (a base da casa) conforme a especificação que a nossa equipe passa.\n\nComo contratar: fale com a nossa equipe pelo WhatsApp ou pelo formulário desta página. Valores de entrada e prazos de entrega são definidos em contrato, caso a caso — por isso não prometemos número fechado aqui.",
  casaPropriaVideo: "",
  casaPropriaVisitaVirtualVideo: "",
  casaPropriaVisitaVirtualTexto: "Assista ao vídeo e entenda o projeto: como a casa IPS, modelo inovado, é montada no seu lote e como tudo funciona, do atendimento à construção. Medidas, acabamentos e condições do seu caso são conferidos no atendimento e formalizados em contrato — aqui não prometemos valor de entrada, contemplação nem prazo de entrega.",
  emailPlataforma: "resend", emailRemetente: "contato@portalreidoimovel.com.br", emailResponderPara: "contato@portalreidoimovel.com.br",
};
function seedImoveis() {
  try {
    const src = fs.readFileSync(path.join(ROOT, "js", "data.js"), "utf8");
    const ctx = {}; vm.createContext(ctx);
    vm.runInContext(src + "\n;this.__IMOVEIS = IMOVEIS;", ctx);
    return ctx.__IMOVEIS;
  } catch { return []; }
}
function loadDB() {
  let db = null;
  if (fs.existsSync(DB_FILE)) {
    try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
    catch {
      // Não apaga o arquivo corrompido: guarda cópia para recuperação manual.
      try { fs.renameSync(DB_FILE, DB_FILE + ".corrompido-" + Date.now()); } catch { /* segue */ }
      db = null;
    }
  }
  // Produção nasce com a vitrine limpa: imóveis de exemplo só entram com
  // SEED_EXEMPLOS=1 (demonstração local), nunca fingindo ser anúncio real.
  if (!db) db = { imoveis: process.env.SEED_EXEMPLOS === "1" ? seedImoveis() : [], leads: [], admin: null };
  if (db.admin && (!db.admin.salt || !db.admin.hash)) db.admin = null; // admin vazio/corrompido não trava o 1º acesso
  db.config = { ...CONFIG_PADRAO, ...(db.config || {}) };
  // 30/12/2026: seção virou "Vídeo de apresentação da Casa Própria" (Eudes);
  // só troca se o texto gravado ainda for o padrão antigo, sem apagar edição do painel.
  if (db.config.casaPropriaVisitaVirtualTexto === "Entre na casa antes dela ser montada no seu lote. O vídeo do modelo 3D mostra a estrutura da casa IPS, modelo inovado, e percorre os ambientes por dentro. Medidas, acabamentos e condições do seu caso são conferidos no atendimento e formalizados em contrato — aqui não prometemos valor de entrada, contemplação nem prazo de entrega.") db.config.casaPropriaVisitaVirtualTexto = CONFIG_PADRAO.casaPropriaVisitaVirtualTexto;
  db.leads ||= []; db.usuarios ||= []; db.pagamentos ||= []; db.administradores ||= [];
  db.webhooksProcessados ||= []; // ids de eventos Asaas já tratados (idempotência)
  db.integracaoPendentes ||= []; // leads aguardando envio ao sistema Grupo Reis
  db.recuperacoesSenha ||= []; // tokens de recuperação (só o hash, uso único)
  db.carrossel ||= [
    { id: "c1", foto: "assets/hero-casa.jpg", titulo: "Seu próximo imóvel em Belo Horizonte e região", texto: "Casas, apartamentos, lotes e lojas para comprar ou alugar.", link: "#/imoveis", ordem: 1, visivel: true },
    { id: "c2", foto: "assets/demo-casa-piscina.jpg", titulo: "Anuncie seu imóvel no portal", texto: "Corretores e imobiliárias publicam por R$ 9,90 por anúncio.", link: "#/anuncie", ordem: 2, visivel: true },
    { id: "c3", foto: "assets/belo-horizonte.jpg", titulo: "Administração de aluguéis sem fiador", texto: "Sem fiador, com gestão completa e garantia definida em contrato.", link: "#/servicos", ordem: 3, visivel: true },
  ];
  db.emailTemplates ||= TEMPLATES_PADRAO;
  // Marca atual do portal nos modelos já guardados (nome antigo sai dos e-mails).
  for (const t of db.emailTemplates) {
    t.assunto = String(t.assunto || "").replace(/Portal Grupo Reis( Imobiliário)?/g, "Portal Rei do Imóvel");
    t.corpo = String(t.corpo || "").replace(/Portal Grupo Reis( Imobiliário)?/g, "Portal Rei do Imóvel")
      .replace(/\s*Grupo Reis Imobiliário — WhatsApp 0800 590 0466\.?/g, "");
  }
  db.emailOutbox ||= [];
  for (const i of db.imoveis) {
    i.fotos ||= i.foto ? [i.foto] : [];
    i.foto = i.fotos[0] || i.foto || "";
    i.videoYoutube ||= ""; i.videoVisitaVirtual ||= ""; i.paredeCadastro = i.paredeCadastro !== false;
    i.fotosLivres = Number(i.fotosLivres ?? 2);
    i.exemplo = !!i.exemplo; i.anuncianteId ||= null;
    i.endereco ||= ""; i.status ||= "ativo";
  }
  saveDB(db);
  return db;
}
function saveDB(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
let db = loadDB();

const hashSenha = (senha, salt) => crypto.scryptSync(senha, salt, 64).toString("hex");
const novoHash = (senha) => { const salt = crypto.randomBytes(16).toString("hex"); return { salt, hash: hashSenha(senha, salt) }; };
const confereSenha = (senha, reg) => {
  if (!reg || !reg.salt || !reg.hash) return false;
  const calculado = Buffer.from(hashSenha(String(senha || ""), reg.salt), "hex");
  const guardado = Buffer.from(String(reg.hash), "hex");
  return calculado.length === guardado.length && crypto.timingSafeEqual(calculado, guardado);
};
const senhaAdminForte = (s) => String(s || "").length >= 12 && /[A-Za-z]/.test(s) && /\d/.test(s);
if (process.env.ADMIN_PASSWORD && !db.admin) {
  // Só cria o primeiro admin; nunca sobrescreve senha já definida a cada boot.
  // Para redefinir depois, use o INSTALL_TOKEN em /admin ("Esqueci minha senha").
  if (senhaAdminForte(process.env.ADMIN_PASSWORD)) {
    db.admin = { usuario: process.env.ADMIN_USER || "admin", ...novoHash(process.env.ADMIN_PASSWORD) };
    saveDB(db);
  } else {
    console.error("ADMIN_PASSWORD fraca (mín. 12 caracteres, letras e números): admin não criado.");
  }
}

// ---------- sessões / rate limit ----------
const sessoes = new Map(); // token -> {tipo:'admin'|'usuario', id, usuario, expira}
function novaSessao(dados) {
  const token = crypto.randomBytes(32).toString("hex");
  sessoes.set(token, { ...dados, expira: Date.now() + 12 * 3600 * 1000 });
  return token;
}
function sessaoDoReq(req) {
  const m = (req.headers.cookie || "").match(/gr_sessao=([a-f0-9]+)/);
  if (!m) return null;
  const s = sessoes.get(m[1]);
  if (!s || s.expira < Date.now()) { sessoes.delete(m[1]); return null; }
  return { ...s, token: m[1] };
}
const limites = new Map();
function rateLimit(req, chave, max, janelaMs) {
  // X-Forwarded-For só é confiável atrás de proxy próprio (TRUST_PROXY=1);
  // sem isso, qualquer um forjaria o cabeçalho e furaria o limite de login.
  const ip = (process.env.TRUST_PROXY === "1" && req.headers["x-forwarded-for"]
    ? req.headers["x-forwarded-for"]
    : req.socket.remoteAddress || "?").toString().split(",")[0].trim();
  const k = chave + "|" + ip, agora = Date.now();
  const arr = (limites.get(k) || []).filter((t) => agora - t < janelaMs);
  if (arr.length >= max) { limites.set(k, arr); return false; }
  arr.push(agora); limites.set(k, arr); return true;
}

// Limpeza periódica de sessões vencidas e contadores antigos.
setInterval(() => {
  const agora = Date.now();
  for (const [token, s] of sessoes) if (s.expira < agora) sessoes.delete(token);
  for (const [k, arr] of limites) {
    const recentes = arr.filter((t) => agora - t < 3600e3);
    if (recentes.length) limites.set(k, recentes); else limites.delete(k);
  }
}, 10 * 60e3).unref();

// ---------- utilidades ----------
function cabecalhosSeguranca(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self'; base-uri 'self'; form-action 'self'");
  if (PRODUCAO) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
}
function json(res, status, obj, headers = {}) {
  cabecalhosSeguranca(res);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(obj));
}
function cookieSessao(req, token) {
  const seguro = PRODUCAO || req.headers["x-forwarded-proto"] === "https" || process.env.COOKIE_SECURE === "1";
  return `gr_sessao=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${seguro ? "; Secure" : ""}`;
}
function lerCorpo(req, limite = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let tam = 0; const partes = [];
    req.on("data", (c) => { tam += c.length; if (tam > limite) reject(new Error("corpo grande")); else partes.push(c); });
    req.on("end", () => resolve(Buffer.concat(partes).toString("utf8")));
    req.on("error", reject);
  });
}
const lerJSON = async (req) => {
  let t;
  try { t = await lerCorpo(req); }
  catch { const e = new Error("Envio muito grande."); e.status = 413; throw e; }
  if (!t) return {};
  try { return JSON.parse(t); }
  catch { const e = new Error("Dados inválidos."); e.status = 400; throw e; }
};
const erroValidacao = (msg) => { const e = new Error(msg); e.status = 400; return e; };
const limparTexto = (v, max = 500) => String(v ?? "").trim().slice(0, max);
const numero = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const idNovo = (p) => p + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();

function enfileirarEmail(templateId, vars, imovelId = null) {
  // Banco antigo pode não ter template novo (ex.: recuperar-senha): usa o padrão.
  const t = db.emailTemplates.find((x) => x.id === templateId) ||
    TEMPLATES_PADRAO.find((x) => x.id === templateId);
  if (!t || !t.ativo || !vars.email) return;
  const preencher = (s) => String(s || "").replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
  db.emailOutbox.unshift({
    id: idNovo("EM-"), template: templateId, para: vars.email,
    assunto: preencher(t.assunto), corpo: preencher(t.corpo),
    status: "aguardando_envio", plataforma: db.config.emailPlataforma, imovelId,
    criadoEm: new Date().toISOString(),
  });
  agendarEnvioEmails();
}

// ---------- identidade visual dos e-mails automáticos ----------
// Todos os e-mails da fila saem com o mesmo molde: cabeçalho preto/dourado
// "PORTAL REI DO IMÓVEL", corpo legível e rodapé bem visível com nome do
// portal, e-mail de atendimento e WhatsApp. HTML de tabelas + CSS inline
// (Gmail/Outlook) e versão em texto puro com o mesmo rodapé.
const escaparHtmlEmail = (s) => String(s ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const urlPortal = () => (process.env.SITE_URL || "https://portalreidoimovel.com.br").replace(/\/$/, "");
function rodapeEmailTexto() {
  const atendimento = db.config.email || "atendimento@gruporeisimobiliario.com.br";
  const whats = db.config.whatsappExibicao || "0800 590 0466";
  return `\n\n—\nPORTAL REI DO IMÓVEL\nAtendimento: ${atendimento}\nWhatsApp: ${whats}\n${urlPortal()}`;
}
function emailTexto(item) {
  const corpo = String(item.corpo || "").trim();
  return corpo.includes("PORTAL REI DO IMÓVEL") ? corpo : corpo + rodapeEmailTexto();
}
function emailHtml(item) {
  const atendimento = db.config.email || "atendimento@gruporeisimobiliario.com.br";
  const whatsNumero = String(db.config.whatsapp || "558005900466").replace(/\D/g, "");
  const whats = db.config.whatsappExibicao || "0800 590 0466";
  const rotuloBotao = item.template === "recuperar-senha" ? "Redefinir minha senha" : "Abrir no portal";
  const paragrafos = String(item.corpo || "").trim().split(/\n{2,}/).map((bloco) => {
    const linhas = bloco.split("\n").map((linha) => linha.trim()).filter(Boolean);
    return linhas.map((linha) => {
      if (/^https?:\/\/\S+$/.test(linha)) {
        const url = escaparHtmlEmail(linha);
        return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px auto 10px;"><tr><td align="center" bgcolor="#c9a227" style="border-radius:8px;"><a href="${url}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#111111;text-decoration:none;">${rotuloBotao}</a></td></tr></table>`
          + `<p style="margin:0 0 18px;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#777777;word-break:break-all;">Se o botão não funcionar, copie e cole no navegador:<br><a href="${url}" target="_blank" style="color:#8a6d1a;">${url}</a></p>`;
      }
      const comLinks = escaparHtmlEmail(linha).replace(/(https?:\/\/[^\s<]+)/g,
        '<a href="$1" target="_blank" style="color:#8a6d1a;font-weight:bold;">$1</a>');
      return `<p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65;color:#222222;">${comLinks}</p>`;
    }).join("");
  }).join("");
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaparHtmlEmail(item.assunto)}</title></head>
<body style="margin:0;padding:0;background-color:#f2efe9;">
<div style="display:none;max-height:0;overflow:hidden;">${escaparHtmlEmail(item.assunto)} — Portal Rei do Imóvel</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f2efe9;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3dcc8;">
<tr><td align="center" bgcolor="#0d0d0d" style="background-color:#0d0d0d;padding:30px 24px 24px;border-bottom:4px solid #c9a227;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:34px;line-height:1.1;letter-spacing:3px;color:#d8b84a;font-weight:bold;">PORTAL REI</div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.3;letter-spacing:7px;color:#f5e6b8;margin-top:4px;">DO IMÓVEL</div>
</td></tr>
<tr><td style="padding:32px 34px 10px;">${paragrafos}</td></tr>
<tr><td align="center" bgcolor="#0d0d0d" style="background-color:#0d0d0d;padding:28px 24px;border-top:4px solid #c9a227;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:2px;color:#d8b84a;font-weight:bold;">Portal Rei do Imóvel</div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.9;color:#f2f2f2;margin-top:12px;">
Atendimento: <a href="mailto:${escaparHtmlEmail(atendimento)}" style="color:#f5e6b8;font-weight:bold;text-decoration:none;">${escaparHtmlEmail(atendimento)}</a><br>
WhatsApp: <a href="https://wa.me/${whatsNumero}" target="_blank" style="color:#f5e6b8;font-weight:bold;text-decoration:none;">${escaparHtmlEmail(whats)}</a><br>
<a href="${urlPortal()}" target="_blank" style="color:#f5e6b8;font-weight:bold;text-decoration:none;">portalreidoimovel.com.br</a>
</div>
<div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#9a9a9a;margin-top:14px;">Você recebeu este e-mail automático do Portal Rei do Imóvel.</div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

// ---------- envio real de e-mails (Resend) ----------
// Pronto para ligar: basta RESEND_API_KEY no .env do servidor (chave nunca em
// código). Sem chave, os e-mails ficam na fila (outbox) como antes.
// RESEND_API_URL sobrescreve a base (testes). Remetente/responder-para vêm da
// configuração do painel (e-mail transacional com domínio autenticado).
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const RESEND_BASE = (process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/$/, "");
let enviandoEmails = false;
function agendarEnvioEmails() {
  if (!RESEND_API_KEY || enviandoEmails) return;
  setImmediate(() => processarOutbox().catch((e) => console.error("outbox:", e.message)));
}
async function processarOutbox() {
  if (!RESEND_API_KEY || enviandoEmails) return;
  enviandoEmails = true;
  try {
    // Repete enquanto houver item novo enfileirado durante o envio.
    while (db.emailOutbox.some((e) => e.status === "aguardando_envio" && (e.tentativas || 0) < 3)) {
    for (const item of [...db.emailOutbox].reverse()) {
      if (item.status !== "aguardando_envio" || (item.tentativas || 0) >= 3) continue;
      item.tentativas = (item.tentativas || 0) + 1;
      try {
        const controle = new AbortController();
        const timer = setTimeout(() => controle.abort(), 15000);
        let r;
        try {
          r = await fetch(RESEND_BASE + "/emails", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + RESEND_API_KEY },
            body: JSON.stringify({
              from: `Portal Rei do Imóvel <${db.config.emailRemetente || "contato@portalreidoimovel.com.br"}>`,
              to: [item.para],
              reply_to: db.config.emailResponderPara || "contato@portalreidoimovel.com.br",
              subject: item.assunto,
              text: emailTexto(item),
              html: emailHtml(item),
            }),
            signal: controle.signal,
          });
        } finally { clearTimeout(timer); }
        const dados = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(dados?.message || `Resend respondeu ${r.status}.`);
        item.status = "enviado";
        item.enviadoEm = new Date().toISOString();
        item.plataformaId = dados.id || "";
        delete item.erroEnvio;
        // Link de recuperação é segredo: depois de enviado, não fica na fila.
        if (item.template === "recuperar-senha")
          item.corpo = item.corpo.replace(/token=[A-Za-z0-9_-]+/g, "token=•••");
      } catch (e) {
        item.erroEnvio = e.message;
        if (item.tentativas >= 3) item.status = "erro_envio";
      }
      saveDB(db);
    }
    }
  } finally { enviandoEmails = false; }
}
// Reprocessa a fila de tempos em tempos (ex.: chave ligada depois do boot).
setInterval(agendarEnvioEmails, 60e3).unref();
const varsImovel = (i, u = {}) => ({
  nome: u.nome || "", email: u.email || "", imovel_titulo: i.titulo, imovel_bairro: i.bairro,
  imovel_cidade: i.cidade, imovel_preco: "R$ " + Number(i.preco || 0).toLocaleString("pt-BR"),
});

// Foto só de endereço web ou upload do próprio portal, sem aspas/parênteses:
// a URL entra em style="background-image:url('...')" na página, então um
// endereço com ' ou ) quebraria o CSS (injeção de estilo por anunciante).
const fotoSegura = (f) =>
  /^(https?:\/\/|\/uploads\/|assets\/)[^\s'"()<>\\]+$/i.test(f);
// Link de slide: página do portal ou endereço web (nunca javascript: etc.).
const linkSeguro = (l) => /^(#\/|https?:\/\/|\/(?!\/))[^\s'"<>]*$/i.test(l);
// Vídeo só do YouTube, normalizado para o link de assistir.
function normalizarVideo(v) {
  const texto = limparTexto(v, 300);
  if (!texto) return "";
  const m = texto.match(/(?:youtube\.com\/(?:watch\?[^#]*\bv=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([\w-]{6,20})/);
  if (!m) throw erroValidacao("Link de vídeo inválido. Cole o link do YouTube (youtube.com/watch?v=… ou youtu.be/…).");
  return "https://www.youtube.com/watch?v=" + m[1];
}

function validarImovel(b, existente) {
  const fotos = (Array.isArray(b.fotos) ? b.fotos : String(b.fotos || b.foto || "").split(/\r?\n/))
    .map((f) => limparTexto(f, 600)).filter((f) => f && fotoSegura(f)).slice(0, 20);
  const statusOk = ["ativo", "vendido", "alugado", "inativo", "aguardando_pagamento", "pendente_moderacao", "rejeitado"];
  return {
    id: existente?.id || limparTexto(b.id, 30) || idNovo("GR-"),
    titulo: limparTexto(b.titulo, 140),
    finalidade: ["venda", "aluguel"].includes(b.finalidade) ? b.finalidade : "venda",
    tipo: ["casa", "apartamento", "lote", "loja", "cobertura", "condominio", "galpao", "sitio", "outro"].includes(b.tipo) ? b.tipo : "casa",
    preco: numero(b.preco), cidade: limparTexto(b.cidade, 80), bairro: limparTexto(b.bairro, 80),
    endereco: limparTexto(b.endereco, 200),
    quartos: numero(b.quartos), banheiros: numero(b.banheiros), vagas: numero(b.vagas), area: numero(b.area),
    fotos, foto: fotos[0] || "", videoYoutube: normalizarVideo(b.videoYoutube),
    videoVisitaVirtual: normalizarVideo(b.videoVisitaVirtual),
    descricao: limparTexto(b.descricao, 4000), destaque: !!b.destaque, exemplo: !!b.exemplo,
    paredeCadastro: b.paredeCadastro !== false && b.paredeCadastro !== "false",
    fotosLivres: Math.max(0, Math.min(20, numero(b.fotosLivres ?? 2))),
    anuncianteId: existente?.anuncianteId ?? b.anuncianteId ?? null,
    refSistema: existente?.refSistema ?? (limparTexto(b.refSistema, 80) || null),
    status: statusOk.includes(b.status) ? b.status : (existente?.status || "ativo"),
    criadoEm: existente?.criadoEm || new Date().toISOString(),
  };
}
// Parede de cadastro aplicada no servidor: visitante não recebe o conteúdo bloqueado.
// A visita virtual (vídeo longo) é sempre só para cadastrados: sem login, o link
// nem sai do servidor — vai apenas o aviso de que ela existe (temVisitaVirtual).
// Anúncio antigo sem campo próprio reaproveita o vídeo do imóvel como visita.
function imovelPublico(i, logado) {
  const base = { ...i };
  delete base.anuncianteId;
  delete base.refSistema; // referência interna da integração, nunca pública
  const visita = i.videoVisitaVirtual || i.videoYoutube || "";
  if (logado) return { ...base, videoVisitaVirtual: visita, temVisitaVirtual: !!visita, visitaVirtualBloqueada: false, bloqueado: false };
  const travaVisita = { videoVisitaVirtual: "", temVisitaVirtual: !!visita, visitaVirtualBloqueada: !!visita };
  if (!i.paredeCadastro) return { ...base, ...travaVisita, bloqueado: false };
  const livres = i.fotos.slice(0, i.fotosLivres);
  return {
    ...base, ...travaVisita, fotos: livres, foto: livres[0] || "", totalFotos: i.fotos.length,
    descricao: i.descricao.slice(0, 160) + (i.descricao.length > 160 ? "…" : ""),
    videoYoutube: "", endereco: "", quartos: 0, banheiros: 0, vagas: 0, area: 0, bloqueado: true,
  };
}
// CPF/CNPJ nunca sai do servidor: para fora vai só se está preenchido.
const usuarioPublico = (u) => u && ({ id: u.id, nome: u.nome, email: u.email, telefone: u.telefone, tipo: u.tipo, creci: u.creci, empresa: u.empresa, ativo: u.ativo, isento: !!u.isento, temCpfCnpj: !!u.cpfCnpj });
// Administradores do painel: principal (db.admin, nível geral) + equipe (db.administradores).
const NIVEIS_ADMIN = ["geral", "editor", "moderador"];
const adminPublico = (a) => a && ({ id: a.id, nome: a.nome, email: a.email, nivel: a.nivel, ativo: a.ativo, criadoEm: a.criadoEm });
// Permissões por área, conferidas no servidor (esconder no menu é só cortesia).
const PERMISSOES_ADMIN = {
  resumo: NIVEIS_ADMIN,
  imoveis: ["geral", "editor"],
  pagamentos: ["geral"],
  moderacao: ["geral", "moderador"],
  usuarios: ["geral"],
  administradores: ["geral"],
  carrossel: ["geral", "editor"],
  emails: ["geral", "editor"],
  leads: NIVEIS_ADMIN,
  config: ["geral"],
  senha: NIVEIS_ADMIN, // cada um troca a própria senha
};
const podeAdmin = (sessao, area) => sessao?.tipo === "admin" && (PERMISSOES_ADMIN[area] || []).includes(sessao.nivel || "geral");
function areaAdminDaRota(rota) {
  if (rota === "/api/admin/resumo") return "resumo";
  if (rota.startsWith("/api/admin/imoveis")) return "imoveis";
  if (rota.startsWith("/api/admin/pagamentos")) return "pagamentos";
  if (rota.startsWith("/api/admin/moderacao")) return "moderacao";
  if (rota.startsWith("/api/admin/administradores")) return "administradores";
  if (rota.startsWith("/api/admin/usuarios")) return "usuarios";
  if (rota.startsWith("/api/admin/carrossel")) return "carrossel";
  if (rota.startsWith("/api/admin/emails")) return "emails";
  if (rota.startsWith("/api/admin/leads")) return "leads";
  if (rota.startsWith("/api/admin/config")) return "config";
  if (rota === "/api/admin/senha") return "senha";
  return null;
}
// Taxa de publicação em aberto deste imóvel (existe cobrança e nenhuma
// foi confirmada/isenta): anúncio assim não pode ir para a vitrine.
const taxaEmAberto = (imovelId) => {
  const pagamentos = db.pagamentos.filter((p) => p.imovelId === imovelId);
  return pagamentos.length > 0 &&
    !pagamentos.some((p) => p.status === "confirmado" || p.status === "isento");
};
// ---------- integração sistema Grupo Reis ↔ portal (01/01/2027) ----------
// Chave compartilhada só no .env dos servidores (INTEGRACAO_SISTEMA_PORTAL_CHAVE).
// Sem chave, os endpoints de integração ficam fechados (503) e nenhum lead é
// enviado — o portal continua funcionando sozinho.
const INTEGRACAO_CHAVE = process.env.INTEGRACAO_SISTEMA_PORTAL_CHAVE || "";
const SISTEMA_URL = (process.env.SISTEMA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
function integracaoAutorizada(req) {
  if (!INTEGRACAO_CHAVE) return false;
  const informada = String(req.headers["x-integracao-chave"] || "");
  return informada.length === INTEGRACAO_CHAVE.length &&
    crypto.timingSafeEqual(Buffer.from(informada), Buffer.from(INTEGRACAO_CHAVE));
}
// Lead/cadastro do portal cai no Funil de Leads do sistema (origem Portal,
// dedupe lá por refPortal). Não trava o visitante: fila com reenvio.
function enfileirarLeadSistema(payload) {
  if (!INTEGRACAO_CHAVE) return;
  if (db.integracaoPendentes.some((p) => p.payload.refPortal === payload.refPortal)) return;
  db.integracaoPendentes.push({ id: idNovo("IN-"), payload, tentativas: 0, criadoEm: new Date().toISOString() });
  saveDB(db);
  processarIntegracaoPendentes();
}
let processandoIntegracao = false;
async function processarIntegracaoPendentes() {
  if (processandoIntegracao || !INTEGRACAO_CHAVE || !db.integracaoPendentes.length) return;
  processandoIntegracao = true;
  try {
    for (const item of [...db.integracaoPendentes]) {
      try {
        const r = await fetch(SISTEMA_URL + "/integracao/portal-lead", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-integracao-chave": INTEGRACAO_CHAVE },
          body: JSON.stringify(item.payload),
          signal: AbortSignal.timeout(8000),
        });
        if (r.ok) db.integracaoPendentes = db.integracaoPendentes.filter((p) => p.id !== item.id);
        else item.tentativas++;
      } catch { item.tentativas++; }
    }
    saveDB(db);
  } finally { processandoIntegracao = false; }
}
setInterval(processarIntegracaoPendentes, 60e3).unref();

// ---------- cobrança automática da taxa (Asaas) ----------
// Preparado em 30/12/2026, SEM chave: só liga quando ASAAS_API_KEY existir no
// .env do servidor (conta nova, após a Junta aprovar). Sem chave, vale o modo
// seguro de antes: chave Pix manual do painel ou, sem ela, direto p/ moderação.
// ASAAS_ENV=sandbox|producao (padrão sandbox: chave de produção só com
// ASAAS_ENV=producao explícito). ASAAS_API_URL sobrescreve a base (testes).
const ASAAS_API_KEY = process.env.ASAAS_API_KEY || "";
const ASAAS_WEBHOOK_TOKEN = process.env.ASAAS_WEBHOOK_TOKEN || "";
const ASAAS_BASE = (process.env.ASAAS_API_URL ||
  (process.env.ASAAS_ENV === "producao" ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3")).replace(/\/$/, "");
const cobrancaAutomaticaAtiva = () => !!ASAAS_API_KEY;

// CPF/CNPJ com dígito verificador (o Asaas exige cpfCnpj p/ criar o pagador).
function cpfCnpjValido(bruto) {
  const d = String(bruto || "").replace(/\D/g, "");
  if (/^(\d)\1+$/.test(d)) return "";
  const digito = (base, pesos) => {
    const soma = base.split("").reduce((s, n, i) => s + Number(n) * pesos[i], 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  if (d.length === 11) {
    if (digito(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]) !== Number(d[9])) return "";
    if (digito(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) !== Number(d[10])) return "";
    return d;
  }
  if (d.length === 14) {
    if (digito(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) !== Number(d[12])) return "";
    if (digito(d.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) !== Number(d[13])) return "";
    return d;
  }
  return "";
}

async function asaasFetch(caminho, opcoes = {}) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 15000);
  try {
    const r = await fetch(ASAAS_BASE + caminho, {
      method: opcoes.method || "GET",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "portal-grupo-reis",
        access_token: ASAAS_API_KEY,
      },
      body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
      signal: controle.signal,
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) {
      const detalhe = dados?.errors?.map((e) => e.description).filter(Boolean).join("; ");
      const e = new Error(detalhe || `Asaas respondeu ${r.status}.`);
      e.status = 502;
      throw e;
    }
    return dados;
  } finally { clearTimeout(timer); }
}

async function garantirClienteAsaas(usuario) {
  if (usuario.asaasCustomerId) return usuario.asaasCustomerId;
  if (!cpfCnpjValido(usuario.cpfCnpj)) {
    const e = new Error("Informe seu CPF/CNPJ para gerar a cobrança da taxa.");
    e.codigo = "sem_cpf_cnpj";
    throw e;
  }
  const cliente = await asaasFetch("/customers", { method: "POST", body: {
    name: usuario.empresa || usuario.nome,
    cpfCnpj: usuario.cpfCnpj,
    email: usuario.email,
    mobilePhone: String(usuario.telefone || "").replace(/\D/g, "") || undefined,
    externalReference: usuario.id,
    notificationDisabled: true, // quem avisa é o portal, não o Asaas
  } });
  usuario.asaasCustomerId = cliente.id;
  return cliente.id;
}

// Gera (ou regenera) a cobrança Pix de um pagamento e guarda QR + copia-e-cola.
async function criarCobrancaAsaas(pagamento, usuario, imovel) {
  const customer = await garantirClienteAsaas(usuario);
  const vencimento = new Date(Date.now() + 3 * 24 * 3600e3).toISOString().slice(0, 10);
  const cobranca = await asaasFetch("/payments", { method: "POST", body: {
    customer,
    billingType: "PIX",
    value: Number(pagamento.valor),
    dueDate: vencimento,
    description: `Taxa de publicação de anúncio ${imovel.id} — Portal Rei do Imóvel`,
    externalReference: pagamento.id,
  } });
  const qr = await asaasFetch(`/payments/${encodeURIComponent(cobranca.id)}/pixQrCode`);
  if (pagamento.asaasPaymentId && pagamento.asaasPaymentId !== cobranca.id) {
    pagamento.historicoCobrancas ||= [];
    pagamento.historicoCobrancas.push({ asaasPaymentId: pagamento.asaasPaymentId, substituidaEm: new Date().toISOString() });
  }
  pagamento.metodo = "asaas_pix";
  pagamento.asaasPaymentId = cobranca.id;
  pagamento.asaasStatus = cobranca.status || "PENDING";
  pagamento.pixPayload = qr.payload || "";
  pagamento.pixQrCodeImage = qr.encodedImage || "";
  pagamento.invoiceUrl = cobranca.invoiceUrl || "";
  pagamento.expiraEm = qr.expirationDate || (vencimento + "T23:59:59.000Z");
  pagamento.status = "aguardando";
  delete pagamento.erroCobranca;
  return pagamento;
}

// Confirmação automática (webhook ou verificação): idempotente — confirmar de
// novo não muda nada. Pagamento confirmado manda o anúncio p/ a moderação
// (regra atual mantida: pagamento + moderação antes da vitrine).
function confirmarPagamento(pagamento, origem) {
  if (["confirmado", "isento"].includes(pagamento.status)) return false;
  pagamento.status = "confirmado";
  pagamento.confirmadoEm = new Date().toISOString();
  pagamento.origemConfirmacao = origem;
  const i = db.imoveis.find((x) => x.id === pagamento.imovelId);
  if (i?.status === "aguardando_pagamento") i.status = "pendente_moderacao";
  return true;
}

// Cobrança Pix vencida sem pagamento vira "expirado" (não libera o anúncio;
// o corretor reemite). Conferido na leitura, sem depender de tarefa agendada.
function expirarPagamentosVencidos() {
  const agora = Date.now();
  let mudou = false;
  for (const p of db.pagamentos) {
    if (p.status === "aguardando" && p.metodo === "asaas_pix" && p.expiraEm && Date.parse(p.expiraEm) < agora) {
      p.status = "expirado";
      p.asaasStatus = p.asaasStatus || "OVERDUE";
      mudou = true;
    }
  }
  if (mudou) saveDB(db);
}

// ---------- recuperação de senha (visitante/anunciante) ----------
// Token aleatório de uso único; no banco fica só o hash (SHA-256). Validade
// padrão de 60 min (RECUPERACAO_SENHA_MINUTOS no .env ajusta; testes usam 0).
const RECUPERACAO_MINUTOS = Number(process.env.RECUPERACAO_SENHA_MINUTOS ?? 60);
const hashTokenRecuperacao = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
function limparRecuperacoes() {
  const agora = Date.now();
  db.recuperacoesSenha = db.recuperacoesSenha.filter((r) =>
    !r.usadoEm && Date.parse(r.expiraEm) > agora - 24 * 3600e3);
}
const urlDoSite = (req) =>
  (process.env.SITE_URL || `http://${req.headers.host || "localhost:" + PORT}`).replace(/\/$/, "");

const tokenInstalacaoOk = (informado) => {
  const esperado = process.env.INSTALL_TOKEN || "";
  const dado = String(informado || "");
  return !!esperado && dado.length === esperado.length &&
    crypto.timingSafeEqual(Buffer.from(dado), Buffer.from(esperado));
};

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon" };
function servirArquivo(req, res, caminho) {
  fs.readFile(caminho, (err, dados) => {
    if (err) { cabecalhosSeguranca(res); res.writeHead(404); return res.end("Não encontrado"); }
    const ext = path.extname(caminho).toLowerCase();
    const cache = ext === ".html" ? "no-cache"
      : caminho.includes(path.sep + "uploads" + path.sep) ? "public, max-age=604800"
      : "public, max-age=86400, stale-while-revalidate=604800";
    responderTexto(req, res, 200, MIME[ext] || "application/octet-stream", dados, cache);
  });
}
function tipoImagemReal(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

// ---------- compartilhamento (Open Graph por imóvel) ----------
// O link compartilhado é /imovel/<código> (sem #): o servidor entrega o
// index.html já com og:title/og:description/og:image daquele imóvel, para o
// WhatsApp/redes mostrarem foto e resumo bonitos. Sem foto (ou foto atrás da
// parede de cadastro), usa a imagem padrão do portal.
const FOTO_PADRAO_OG = "assets/hero-casa.jpg";
const escaparHtml = (v) => String(v ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function urlAbsoluta(req, caminho) {
  if (/^https?:\/\//i.test(caminho)) return caminho;
  const limpo = String(caminho || "").replace(/^\//, "");
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "") + "/" + limpo;
  const proto = process.env.TRUST_PROXY === "1" && req.headers["x-forwarded-proto"]
    ? String(req.headers["x-forwarded-proto"]).split(",")[0].trim() : "http";
  return `${proto}://${req.headers.host || "localhost:" + PORT}/${limpo}`;
}
const precoTexto = (i) => Number(i.preco) > 0
  ? "R$ " + Number(i.preco).toLocaleString("pt-BR") + (i.finalidade === "aluguel" ? "/mês" : "")
  : "Sob consulta";
const PAGINAS_SEO = {
  "/": { titulo: "Portal Rei do Imóvel — Imóveis em Belo Horizonte e região | Grupo Reis",
    descricao: "Portal Rei do Imóvel, do Grupo Reis Imobiliário: casas, apartamentos, lotes e lojas para comprar e alugar em Belo Horizonte e região metropolitana. Anuncie seu imóvel." },
  "/imoveis": { titulo: "Imóveis à venda e para alugar em Belo Horizonte e região | Portal Rei do Imóvel",
    descricao: "Veja casas, apartamentos, lotes e lojas à venda e para alugar em Belo Horizonte e região metropolitana no Portal Rei do Imóvel, do Grupo Reis Imobiliário." },
  "/servicos": { titulo: "Serviços imobiliários em Belo Horizonte | Grupo Reis Imobiliário",
    descricao: "Administração de aluguéis, venda de imóveis e lotes e divulgação de anúncios em Belo Horizonte e região, com atendimento do Grupo Reis Imobiliário." },
  "/anuncie": { titulo: "Anuncie seu imóvel | Portal Rei do Imóvel",
    descricao: "Proprietários, corretores e imobiliárias: anuncie seu imóvel no Portal Rei do Imóvel e alcance quem procura comprar ou alugar em Belo Horizonte e região." },
  "/contato": { titulo: "Contato | Portal Rei do Imóvel — Grupo Reis Imobiliário",
    descricao: "Fale com o Grupo Reis Imobiliário pelo WhatsApp 0800 590 0466: imóveis para comprar e alugar e administração de aluguéis em Belo Horizonte e região." },
  "/projeto-casa-propria": { titulo: "Projeto Casa Própria | Grupo Reis Imobiliário",
    descricao: "Conheça o Projeto Casa Própria do Grupo Reis Imobiliário e a casa IPS, modelo inovado, para construir no seu lote em Belo Horizonte e região." },
  "/privacidade": { titulo: "Privacidade (LGPD) | Portal Rei do Imóvel",
    descricao: "Como o Portal Rei do Imóvel, do Grupo Reis Imobiliário, coleta, usa e protege os dados enviados por visitantes e anunciantes." },
};
const slugSeo = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
// Páginas por cidade/bairro só existem quando há imóvel ativo lá (sem página fina).
function locaisSeo() {
  const cidades = new Map();
  for (const i of db.imoveis.filter((x) => x.status === "ativo" && x.cidade)) {
    const cs = slugSeo(i.cidade); if (!cs) continue;
    if (!cidades.has(cs)) cidades.set(cs, { cidade: i.cidade, bairros: new Map() });
    const bs = slugSeo(i.bairro);
    if (bs && i.bairro) cidades.get(cs).bairros.set(bs, i.bairro);
  }
  return cidades;
}
function metaPagina(req, caminho) {
  const base = { imagem: urlAbsoluta(req, FOTO_PADRAO_OG), url: urlAbsoluta(req, caminho.replace(/^\//, "")) };
  if (PAGINAS_SEO[caminho]) return { ...PAGINAS_SEO[caminho], ...base, caminho };
  const m = caminho.match(/^\/imoveis\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/);
  if (m) {
    const loc = locaisSeo().get(m[1]);
    if (loc && (!m[2] || loc.bairros.has(m[2]))) {
      const onde = m[2] ? `${loc.bairros.get(m[2])}, ${loc.cidade}` : loc.cidade;
      return { ...base, caminho,
        titulo: `Imóveis à venda e para alugar em ${onde} | Portal Rei do Imóvel`,
        descricao: `Casas, apartamentos, lotes e lojas à venda e para alugar em ${onde} no Portal Rei do Imóvel, do Grupo Reis Imobiliário. Veja os anúncios disponíveis.` };
    }
  }
  return null;
}
function metaCompartilhamento(req, imovel) {
  if (!imovel) return metaPagina(req, "/");
  const fotoPublica = imovel.paredeCadastro && Number(imovel.fotosLivres ?? 2) < 1
    ? "" : (imovel.fotos?.[0] || imovel.foto || "");
  const resumo = String(imovel.descricao || "").replace(/\s+/g, " ").trim().slice(0, 140);
  return {
    titulo: `${imovel.titulo} — ${imovel.bairro}, ${imovel.cidade} | Grupo Reis Imobiliário`,
    descricao: `${imovel.finalidade === "aluguel" ? "Para alugar" : "À venda"} · ${precoTexto(imovel)} · ${imovel.bairro}, ${imovel.cidade}.${resumo ? " " + resumo : ""}`.slice(0, 200),
    imagem: urlAbsoluta(req, fotoPublica || FOTO_PADRAO_OG),
    url: urlAbsoluta(req, "imovel/" + encodeURIComponent(imovel.id)),
    caminho: "/imovel/" + encodeURIComponent(imovel.id), imovel,
  };
}
// Dados estruturados schema.org (sem vazar o que a parede de cadastro esconde).
function jsonLdSeo(req, meta) {
  const raiz = urlAbsoluta(req, "");
  const org = { "@type": "RealEstateAgent", "@id": raiz + "#organizacao", name: "Grupo Reis Imobiliário",
    url: raiz, logo: urlAbsoluta(req, "assets/logo-gri.jpg"), telephone: "+55-800-590-0466",
    email: "atendimento@gruporeisimobiliario.com.br",
    address: { "@type": "PostalAddress", addressLocality: "Belo Horizonte", addressRegion: "MG", addressCountry: "BR" },
    areaServed: "Belo Horizonte e região metropolitana" };
  const grafo = [org,
    { "@type": "WebSite", "@id": raiz + "#site", url: raiz, name: "Portal Rei do Imóvel",
      inLanguage: "pt-BR", publisher: { "@id": raiz + "#organizacao" } }];
  const migalhas = [{ "@type": "ListItem", position: 1, name: "Início", item: raiz }];
  if (meta.imovel) {
    const i = meta.imovel, pub = imovelPublico(i, false);
    migalhas.push({ "@type": "ListItem", position: 2, name: "Imóveis", item: urlAbsoluta(req, "imoveis") },
      { "@type": "ListItem", position: 3, name: i.titulo, item: meta.url });
    const tipoRes = { casa: "House", apartamento: "Apartment", cobertura: "Apartment", condominio: "House" }[i.tipo] || "Residence";
    const residencia = { "@type": tipoRes, name: i.titulo,
      address: { "@type": "PostalAddress", addressLocality: i.cidade, addressRegion: "MG", addressCountry: "BR",
        ...(pub.endereco ? { streetAddress: pub.endereco } : {}) } };
    if (pub.quartos) residencia.numberOfBedrooms = pub.quartos;
    if (pub.banheiros) residencia.numberOfBathroomsTotal = pub.banheiros;
    if (pub.area) residencia.floorSize = { "@type": "QuantitativeValue", value: pub.area, unitCode: "MTK" };
    grafo.push({ "@type": "RealEstateListing", "@id": meta.url + "#anuncio", url: meta.url,
      name: i.titulo, description: meta.descricao, image: meta.imagem, inLanguage: "pt-BR",
      datePosted: i.criadoEm || undefined, mainEntity: residencia,
      offers: { "@type": "Offer", url: meta.url, priceCurrency: "BRL",
        ...(Number(i.preco) > 0 ? { price: Number(i.preco) } : {}),
        availability: i.status === "ativo" ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
        seller: { "@id": raiz + "#organizacao" } } });
  } else if (meta.caminho && meta.caminho !== "/") {
    migalhas.push({ "@type": "ListItem", position: 2, name: meta.titulo.split("|")[0].trim(), item: meta.url });
    grafo.push({ "@type": "WebPage", "@id": meta.url + "#pagina", url: meta.url, name: meta.titulo,
      description: meta.descricao, inLanguage: "pt-BR", isPartOf: { "@id": raiz + "#site" } });
  }
  if (migalhas.length > 1)
    grafo.push({ "@type": "BreadcrumbList", itemListElement: migalhas });
  return JSON.stringify({ "@context": "https://schema.org", "@graph": grafo }).replace(/</g, "\\u003c");
}
function responderTexto(req, res, status, tipo, corpo, cache = "no-cache") {
  cabecalhosSeguranca(res);
  const buf = Buffer.isBuffer(corpo) ? corpo : Buffer.from(corpo);
  const compressivel = /text\/|javascript|xml|json/.test(tipo) && buf.length > 512;
  if (compressivel && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    const gz = zlib.gzipSync(buf);
    res.writeHead(status, { "Content-Type": tipo, "Cache-Control": cache,
      "Content-Encoding": "gzip", "Vary": "Accept-Encoding", "Content-Length": gz.length });
    return res.end(gz);
  }
  res.writeHead(status, { "Content-Type": tipo, "Cache-Control": cache, "Content-Length": buf.length });
  res.end(buf);
}
function servirIndex(req, res, meta, status = 200) {
  fs.readFile(path.join(ROOT, "index.html"), "utf8", (err, html) => {
    if (err) { cabecalhosSeguranca(res); res.writeHead(500); return res.end("Erro interno"); }
    const tags = [
      `<link rel="canonical" href="${escaparHtml(meta.url)}">`,
      `<meta property="og:title" content="${escaparHtml(meta.titulo)}">`,
      `<meta property="og:description" content="${escaparHtml(meta.descricao)}">`,
      `<meta property="og:type" content="${meta.imovel ? "article" : "website"}">`,
      `<meta property="og:site_name" content="Portal Rei do Imóvel">`,
      `<meta property="og:locale" content="pt_BR">`,
      `<meta property="og:image" content="${escaparHtml(meta.imagem)}">`,
      `<meta property="og:url" content="${escaparHtml(meta.url)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${escaparHtml(meta.titulo)}">`,
      `<meta name="twitter:description" content="${escaparHtml(meta.descricao)}">`,
      `<meta name="twitter:image" content="${escaparHtml(meta.imagem)}">`,
      `<script type="application/ld+json">${jsonLdSeo(req, meta)}</script>`,
    ].join("\n");
    const pagina = html
      .replace(/<title>[^<]*<\/title>/, `<title>${escaparHtml(meta.titulo)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/,
        `<meta name="description" content="${escaparHtml(meta.descricao)}">`)
      .replace(/<link rel="canonical"[^>]*>\n/, "")
      .replace(/<meta property="og:[^>]*>\n?/g, "")
      .replace(/<meta name="twitter:[^>]*>\n?/g, "")
      .replace("<!--SEO_JSONLD-->", tags);
    responderTexto(req, res, status, "text/html; charset=utf-8", pagina);
  });
}

// ---------- rotas ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const rota = url.pathname, metodo = req.method;
  // Canonical: sem www (301 preservando caminho e query).
  const hostReq = String(req.headers.host || "").toLowerCase();
  if (hostReq.startsWith("www.")) {
    cabecalhosSeguranca(res);
    res.writeHead(301, { Location: "https://" + hostReq.slice(4) + url.pathname + url.search });
    return res.end();
  }
  if (metodo === "HEAD") { const fim = res.end.bind(res); res.end = () => fim(); }
  const sessao = sessaoDoReq(req);
  const ehAdmin = sessao?.tipo === "admin";
  const usuarioLogado = sessao?.tipo === "usuario" ? db.usuarios.find((u) => u.id === sessao.id && u.ativo) : null;
  try {
    // ===== público =====
    if (rota === "/api/imoveis" && metodo === "GET") {
      const logado = ehAdmin || !!usuarioLogado;
      return json(res, 200, db.imoveis.filter((i) => ["ativo", "vendido", "alugado"].includes(i.status)).map((i) => imovelPublico(i, logado)));
    }
    const mPub = rota.match(/^\/api\/imoveis\/(.+)$/);
    if (mPub && metodo === "GET") {
      const i = db.imoveis.find((x) => x.id === decodeURIComponent(mPub[1]) && ["ativo", "vendido", "alugado"].includes(x.status));
      if (!i) return json(res, 404, { erro: "Imóvel não encontrado." });
      return json(res, 200, imovelPublico(i, ehAdmin || !!usuarioLogado));
    }
    if (rota === "/api/config" && metodo === "GET") {
      const { emailPlataforma, emailRemetente, emailResponderPara, ...pub } = db.config;
      // Só o fato de a cobrança automática estar ligada — nunca a chave.
      return json(res, 200, { ...pub, cobrancaAutomatica: cobrancaAutomaticaAtiva(), carrossel: db.carrossel.filter((c) => c.visivel).sort((a, b) => a.ordem - b.ordem) });
    }
    if (rota === "/api/leads" && metodo === "POST") {
      if (!rateLimit(req, "leads", 10, 3600e3)) return json(res, 429, { erro: "Muitos envios. Tente novamente mais tarde." });
      const b = await lerJSON(req);
      const lead = { id: idNovo("LD-"), nome: limparTexto(b.nome, 120), telefone: limparTexto(b.telefone, 30), email: limparTexto(b.email, 120), interesse: limparTexto(b.interesse, 80), imovel: limparTexto(b.imovel, 140), mensagem: limparTexto(b.mensagem, 1500), status: "novo", criadoEm: new Date().toISOString() };
      if (!lead.nome || !lead.telefone) return json(res, 400, { erro: "Informe nome e telefone/WhatsApp." });
      if (lead.telefone.replace(/\D/g, "").length < 8) return json(res, 400, { erro: "Informe um telefone/WhatsApp válido com DDD." });
      if (lead.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return json(res, 400, { erro: "Informe um e-mail válido ou deixe o campo vazio." });
      db.leads.unshift(lead); saveDB(db);
      enfileirarLeadSistema({ refPortal: lead.id, nome: lead.nome, telefone: lead.telefone, email: lead.email, interesse: lead.interesse || lead.imovel, mensagem: lead.mensagem });
      return json(res, 201, { ok: true });
    }
    if (rota === "/api/health" && metodo === "GET") return json(res, 200, { ok: true });

    // ===== integração com o sistema Grupo Reis (chave interna) =====
    if (rota.startsWith("/api/integracao/")) {
      if (!INTEGRACAO_CHAVE) return json(res, 503, { erro: "Integração não configurada." });
      if (!integracaoAutorizada(req)) return json(res, 401, { erro: "Chave de integração inválida." });
      if (rota === "/api/integracao/imoveis" && metodo === "POST") {
        const b = await lerJSON(req);
        const refSistema = limparTexto(b.refSistema, 80);
        if (!refSistema) return json(res, 400, { erro: "Informe refSistema." });
        if (!limparTexto(b.titulo, 140) || !limparTexto(b.cidade, 80))
          return json(res, 400, { erro: "Informe título e cidade do imóvel." });
        const existente = db.imoveis.find((x) => x.refSistema === refSistema);
        // Publicação vinda do sistema sempre passa pela moderação do painel.
        const imovel = validarImovel({ ...b, refSistema, exemplo: false, status: "pendente_moderacao" }, existente);
        if (existente) db.imoveis[db.imoveis.indexOf(existente)] = imovel;
        else db.imoveis.unshift(imovel);
        saveDB(db);
        return json(res, existente ? 200 : 201, { ok: true, id: imovel.id, status: imovel.status, atualizado: !!existente });
      }
      if (rota === "/api/integracao/imoveis" && metodo === "GET") {
        return json(res, 200, db.imoveis.map((i) => ({
          id: i.id, refSistema: i.refSistema || null, status: i.status, titulo: i.titulo,
          finalidade: i.finalidade, tipo: i.tipo, preco: i.preco, cidade: i.cidade, bairro: i.bairro,
          endereco: i.endereco, quartos: i.quartos, banheiros: i.banheiros, vagas: i.vagas,
          area: i.area, fotos: i.fotos, descricao: i.descricao, destaque: !!i.destaque,
        })));
      }
      if (rota === "/api/integracao/imoveis/remover" && metodo === "POST") {
        const b = await lerJSON(req);
        const refSistema = limparTexto(b.refSistema, 80);
        const antes = db.imoveis.length;
        db.imoveis = db.imoveis.filter((x) => x.refSistema !== refSistema);
        saveDB(db);
        return json(res, 200, { ok: true, removido: db.imoveis.length < antes });
      }
      return json(res, 404, { erro: "Rota de integração não encontrada." });
    }

    // ===== webhook do Asaas (confirmação automática da taxa) =====
    if (rota === "/api/webhooks/asaas" && metodo === "POST") {
      if (!ASAAS_WEBHOOK_TOKEN) return json(res, 503, { erro: "Webhook não configurado." });
      const informado = String(req.headers["asaas-access-token"] || "");
      const tokenOk = informado.length === ASAAS_WEBHOOK_TOKEN.length &&
        crypto.timingSafeEqual(Buffer.from(informado), Buffer.from(ASAAS_WEBHOOK_TOKEN));
      if (!tokenOk) return json(res, 401, { erro: "Token inválido." });
      const corpo = await lerJSON(req).catch(() => ({}));
      const eventoId = limparTexto(corpo.id, 120);
      if (eventoId && db.webhooksProcessados.includes(eventoId))
        return json(res, 200, { ok: true, duplicado: true });
      const cobranca = corpo.payment || {};
      const pagamento = db.pagamentos.find((p) =>
        (cobranca.id && p.asaasPaymentId === cobranca.id) ||
        (cobranca.externalReference && p.id === cobranca.externalReference));
      if (pagamento) {
        pagamento.asaasStatus = limparTexto(cobranca.status, 40) || pagamento.asaasStatus;
        if (["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"].includes(corpo.event)) {
          // Só confirma se o valor bate com a taxa cobrada (centavo a centavo).
          if (Math.abs(Number(cobranca.value) - Number(pagamento.valor)) < 0.005)
            confirmarPagamento(pagamento, "asaas_webhook");
          else pagamento.alertaValor = `Webhook ${corpo.event} com valor ${cobranca.value} ≠ taxa ${pagamento.valor}.`;
        } else if (corpo.event === "PAYMENT_OVERDUE") {
          if (pagamento.status === "aguardando") pagamento.status = "expirado";
        } else if (["PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED"].includes(corpo.event)) {
          pagamento.status = "estornado";
          const i = db.imoveis.find((x) => x.id === pagamento.imovelId);
          // Ainda não foi p/ vitrine: volta a aguardar pagamento. Se já está
          // no ar, não tira sozinho — fica o alerta p/ o admin decidir.
          if (i?.status === "pendente_moderacao") i.status = "aguardando_pagamento";
          if (i?.status === "ativo") pagamento.alertaValor = "Estorno/chargeback com anúncio já na vitrine: revisar no painel.";
        }
      }
      if (eventoId) {
        db.webhooksProcessados.push(eventoId);
        if (db.webhooksProcessados.length > 500) db.webhooksProcessados = db.webhooksProcessados.slice(-500);
      }
      saveDB(db);
      // 200 mesmo p/ evento/cobrança desconhecidos: evita fila de reenvio.
      return json(res, 200, { ok: true });
    }

    // ===== cadastro / login de usuários =====
    if (rota === "/api/cadastro" && metodo === "POST") {
      if (!rateLimit(req, "cadastro", 10, 3600e3)) return json(res, 429, { erro: "Muitos cadastros. Tente novamente mais tarde." });
      const b = await lerJSON(req);
      const email = limparTexto(b.email, 120).toLowerCase();
      if (!limparTexto(b.nome, 120) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(res, 400, { erro: "Informe nome e e-mail válido." });
      if (String(b.senha || "").length < 8) return json(res, 400, { erro: "A senha precisa ter pelo menos 8 caracteres." });
      if (db.usuarios.some((u) => u.email === email)) return json(res, 409, { erro: "Já existe cadastro com esse e-mail. Faça login." });
      const tipo = ["cliente", "corretor", "imobiliaria", "anunciante"].includes(b.tipo) ? b.tipo : "cliente";
      if (tipo === "corretor" || tipo === "imobiliaria") {
        if (limparTexto(b.telefone, 30).replace(/\D/g, "").length < 10)
          return json(res, 400, { erro: "Informe seu WhatsApp com DDD para publicarmos seus imóveis." });
        if (limparTexto(b.creci, 40).length < 3)
          return json(res, 400, { erro: tipo === "imobiliaria" ? "Informe o CRECI-J da imobiliária para publicar imóveis no portal." : "Informe seu CRECI para publicar imóveis no portal." });
        if (tipo === "imobiliaria" && limparTexto(b.empresa, 120).length < 2)
          return json(res, 400, { erro: "Informe o nome da imobiliária." });
        // CPF/CNPJ é exigido p/ gerar a cobrança da taxa no Asaas.
        if (!cpfCnpjValido(b.cpfCnpj))
          return json(res, 400, { erro: tipo === "imobiliaria" ? "Informe um CNPJ válido da imobiliária (necessário p/ a cobrança da taxa de publicação)." : "Informe um CPF válido (necessário p/ a cobrança da taxa de publicação)." });
      } else if (b.cpfCnpj && !cpfCnpjValido(b.cpfCnpj)) {
        return json(res, 400, { erro: "CPF/CNPJ inválido. Confira os números ou deixe o campo vazio." });
      }
      const u = { id: idNovo("US-"), nome: limparTexto(b.nome, 120), email, telefone: limparTexto(b.telefone, 30), tipo, creci: limparTexto(b.creci, 40), empresa: limparTexto(b.empresa, 120), cpfCnpj: cpfCnpjValido(b.cpfCnpj), ativo: true, isento: false, ...novoHash(String(b.senha)), criadoEm: new Date().toISOString() };
      db.usuarios.push(u);
      enfileirarEmail("cadastro", { nome: u.nome, email: u.email });
      saveDB(db);
      enfileirarLeadSistema({ refPortal: u.id, nome: u.nome, telefone: u.telefone, email: u.email, interesse: "Cadastro no portal (" + u.tipo + ")", mensagem: "" });
      const token = novaSessao({ tipo: "usuario", id: u.id, usuario: u.email });
      return json(res, 201, { ok: true, usuario: usuarioPublico(u) }, { "Set-Cookie": cookieSessao(req, token) });
    }
    if (rota === "/api/login" && metodo === "POST") {
      if (!rateLimit(req, "login-usuario", 15, 15 * 60e3)) return json(res, 429, { erro: "Muitas tentativas. Aguarde alguns minutos." });
      const b = await lerJSON(req);
      const u = db.usuarios.find((x) => x.email === limparTexto(b.email, 120).toLowerCase());
      if (!u || !u.ativo || !confereSenha(b.senha, u)) return json(res, 401, { erro: "E-mail ou senha incorretos." });
      const token = novaSessao({ tipo: "usuario", id: u.id, usuario: u.email });
      return json(res, 200, { ok: true, usuario: usuarioPublico(u) }, { "Set-Cookie": cookieSessao(req, token) });
    }
    if (rota === "/api/logout" && metodo === "POST") {
      if (sessao) sessoes.delete(sessao.token);
      return json(res, 200, { ok: true }, { "Set-Cookie": "gr_sessao=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" });
    }
    if (rota === "/api/eu" && metodo === "GET") return json(res, 200, { usuario: usuarioPublico(usuarioLogado), admin: ehAdmin });

    // Esqueci minha senha: resposta sempre neutra (não revela se o e-mail
    // tem cadastro). Com cadastro ativo, envia link de uso único por e-mail.
    if (rota === "/api/recuperar-senha" && metodo === "POST") {
      if (!rateLimit(req, "recuperar-senha", 5, 3600e3))
        return json(res, 429, { erro: "Muitos pedidos. Aguarde um pouco e tente novamente." });
      const b = await lerJSON(req).catch(() => ({}));
      const email = limparTexto(b.email, 120).toLowerCase();
      const respostaNeutra = { ok: true, mensagem: "Se esse e-mail tiver cadastro no portal, enviamos um link para redefinir a senha. Confira sua caixa de entrada (e o spam)." };
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(res, 200, respostaNeutra);
      if (!rateLimit(req, "recuperar-senha-email:" + email, 3, 3600e3))
        return json(res, 200, respostaNeutra); // mesmo silêncio p/ não vazar existência
      const u = db.usuarios.find((x) => x.email === email && x.ativo);
      if (u) {
        limparRecuperacoes();
        // Pedido novo invalida os links anteriores ainda não usados.
        for (const r of db.recuperacoesSenha) if (r.usuarioId === u.id && !r.usadoEm) r.usadoEm = new Date().toISOString();
        const token = crypto.randomBytes(32).toString("hex");
        db.recuperacoesSenha.push({
          id: idNovo("RS-"), usuarioId: u.id, tokenHash: hashTokenRecuperacao(token),
          expiraEm: new Date(Date.now() + RECUPERACAO_MINUTOS * 60e3).toISOString(),
          usadoEm: null, criadoEm: new Date().toISOString(),
        });
        enfileirarEmail("recuperar-senha", {
          nome: u.nome, email: u.email,
          link: `${urlDoSite(req)}/#/redefinir-senha?token=${token}`,
          validade: RECUPERACAO_MINUTOS >= 60 ? Math.round(RECUPERACAO_MINUTOS / 60) + " hora(s)" : RECUPERACAO_MINUTOS + " minutos",
        });
        saveDB(db);
      }
      return json(res, 200, respostaNeutra);
    }
    if (rota === "/api/redefinir-senha" && metodo === "POST") {
      if (!rateLimit(req, "redefinir-senha", 10, 15 * 60e3))
        return json(res, 429, { erro: "Muitas tentativas. Aguarde alguns minutos." });
      const b = await lerJSON(req).catch(() => ({}));
      if (String(b.senha || "").length < 8)
        return json(res, 400, { erro: "A nova senha precisa ter pelo menos 8 caracteres." });
      const registro = db.recuperacoesSenha.find((r) => r.tokenHash === hashTokenRecuperacao(b.token || ""));
      if (!registro || registro.usadoEm || Date.parse(registro.expiraEm) <= Date.now())
        return json(res, 400, { erro: "Link inválido, expirado ou já utilizado. Peça um novo em “Esqueci minha senha”." });
      const u = db.usuarios.find((x) => x.id === registro.usuarioId && x.ativo);
      if (!u) return json(res, 400, { erro: "Link inválido, expirado ou já utilizado. Peça um novo em “Esqueci minha senha”." });
      registro.usadoEm = new Date().toISOString();
      for (const r of db.recuperacoesSenha) if (r.usuarioId === u.id && !r.usadoEm) r.usadoEm = registro.usadoEm;
      Object.assign(u, novoHash(String(b.senha)));
      enfileirarEmail("senha", { nome: u.nome, email: u.email });
      saveDB(db);
      // Senha trocada encerra as sessões abertas dessa conta.
      for (const [tokenSessao, s] of sessoes) if (s.tipo === "usuario" && s.id === u.id) sessoes.delete(tokenSessao);
      return json(res, 200, { ok: true, mensagem: "Senha redefinida. Agora é só entrar com a nova senha." });
    }

    // ===== anunciante (corretor/imobiliária) =====
    if (rota.startsWith("/api/anunciante/")) {
      if (!usuarioLogado || !["corretor", "imobiliaria", "anunciante"].includes(usuarioLogado.tipo))
        return json(res, 401, { erro: "Faça login como corretor, imobiliária ou anunciante para anunciar." });
      if (rota === "/api/anunciante/imoveis" && metodo === "GET")
        return json(res, 200, db.imoveis.filter((i) => i.anuncianteId === usuarioLogado.id));
      if (rota === "/api/anunciante/pagamentos" && metodo === "GET") {
        expirarPagamentosVencidos();
        return json(res, 200, db.pagamentos.filter((p) => p.usuarioId === usuarioLogado.id));
      }
      // Conta antiga sem CPF/CNPJ: informa aqui p/ destravar a cobrança.
      if (rota === "/api/anunciante/cpf-cnpj" && metodo === "PUT") {
        const corpo = await lerJSON(req).catch(() => ({}));
        const cpfCnpj = cpfCnpjValido(corpo.cpfCnpj);
        if (!cpfCnpj) return json(res, 400, { erro: "Informe um CPF ou CNPJ válido." });
        usuarioLogado.cpfCnpj = cpfCnpj;
        delete usuarioLogado.asaasCustomerId; // cliente Asaas nasce com o documento certo
        saveDB(db);
        return json(res, 200, { ok: true, usuario: usuarioPublico(usuarioLogado) });
      }
      const mComprovante = rota.match(/^\/api\/anunciante\/pagamentos\/(.+)\/comprovante$/);
      if (mComprovante && metodo === "POST") {
        const pagamento = db.pagamentos.find((p) => p.id === decodeURIComponent(mComprovante[1]) && p.usuarioId === usuarioLogado.id);
        if (!pagamento) return json(res, 404, { erro: "Pagamento não encontrado." });
        if (pagamento.status === "confirmado" || pagamento.status === "isento")
          return json(res, 409, { erro: "Este pagamento já foi confirmado." });
        if (pagamento.metodo === "asaas_pix")
          return json(res, 409, { erro: "Este pagamento é automático: pague o Pix da cobrança e toque em “Já paguei — verificar pagamento”. Não precisa enviar comprovante." });
        const corpo = await lerJSON(req).catch(() => ({}));
        pagamento.status = "comprovante_enviado";
        pagamento.notaPagador = limparTexto(corpo.nota, 300);
        saveDB(db);
        return json(res, 200, pagamento);
      }
      // Reemitir cobrança Pix automática (expirada, recusada ou com erro).
      const mReemitir = rota.match(/^\/api\/anunciante\/pagamentos\/(.+)\/reemitir$/);
      if (mReemitir && metodo === "POST") {
        if (!cobrancaAutomaticaAtiva())
          return json(res, 409, { erro: "A cobrança automática ainda não está ativa. Fale com a equipe no WhatsApp " + db.config.whatsappExibicao + "." });
        expirarPagamentosVencidos();
        const pagamento = db.pagamentos.find((p) => p.id === decodeURIComponent(mReemitir[1]) && p.usuarioId === usuarioLogado.id);
        if (!pagamento) return json(res, 404, { erro: "Pagamento não encontrado." });
        if (["confirmado", "isento"].includes(pagamento.status))
          return json(res, 409, { erro: "Este pagamento já foi confirmado." });
        // Cobrança ainda válida: devolve a mesma, sem gerar outra à toa.
        if (pagamento.status === "aguardando" && pagamento.pixPayload && !pagamento.erroCobranca)
          return json(res, 200, pagamento);
        const corpo = await lerJSON(req).catch(() => ({}));
        if (corpo.cpfCnpj) {
          const cpfCnpj = cpfCnpjValido(corpo.cpfCnpj);
          if (!cpfCnpj) return json(res, 400, { erro: "Informe um CPF ou CNPJ válido." });
          usuarioLogado.cpfCnpj = cpfCnpj;
          delete usuarioLogado.asaasCustomerId;
        }
        const imovel = db.imoveis.find((i) => i.id === pagamento.imovelId);
        try {
          await criarCobrancaAsaas(pagamento, usuarioLogado, imovel || { id: pagamento.imovelId });
        } catch (e) {
          pagamento.erroCobranca = e.message;
          saveDB(db);
          return json(res, e.codigo === "sem_cpf_cnpj" ? 400 : 502, { erro: e.message, pagamento });
        }
        saveDB(db);
        return json(res, 200, pagamento);
      }
      // "Já paguei": confere direto no Asaas (rede de segurança se o webhook atrasar).
      const mVerificar = rota.match(/^\/api\/anunciante\/pagamentos\/(.+)\/verificar$/);
      if (mVerificar && metodo === "POST") {
        const pagamento = db.pagamentos.find((p) => p.id === decodeURIComponent(mVerificar[1]) && p.usuarioId === usuarioLogado.id);
        if (!pagamento) return json(res, 404, { erro: "Pagamento não encontrado." });
        if (["confirmado", "isento"].includes(pagamento.status)) return json(res, 200, pagamento);
        if (!cobrancaAutomaticaAtiva() || !pagamento.asaasPaymentId)
          return json(res, 409, { erro: "Não há cobrança automática para verificar neste pagamento." });
        const cobranca = await asaasFetch(`/payments/${encodeURIComponent(pagamento.asaasPaymentId)}`);
        pagamento.asaasStatus = cobranca.status || pagamento.asaasStatus;
        if (["RECEIVED", "CONFIRMED"].includes(cobranca.status) &&
            Math.abs(Number(cobranca.value) - Number(pagamento.valor)) < 0.005)
          confirmarPagamento(pagamento, "asaas_verificacao");
        else expirarPagamentosVencidos();
        saveDB(db);
        return json(res, 200, pagamento);
      }
      if (rota === "/api/anunciante/imoveis" && metodo === "POST") {
        if (!rateLimit(req, "anuncio", 20, 3600e3)) return json(res, 429, { erro: "Muitos anúncios em pouco tempo." });
        const corpo = await lerJSON(req);
        // Modo seguro: sem cobrança automática (Asaas) e sem chave Pix manual
        // no painel, não cobra nada — o anúncio vai direto p/ a moderação.
        const precisaPagar = ["corretor", "imobiliaria"].includes(usuarioLogado.tipo) && !usuarioLogado.isento &&
          numero(db.config.taxaPublicacao) > 0 &&
          (cobrancaAutomaticaAtiva() || !!limparTexto(db.config.pixChave, 200));
        // Anunciante não escolhe código, destaque nem selo de exemplo.
        const imovel = validarImovel({ ...corpo, id: "", destaque: false, exemplo: false, anuncianteId: usuarioLogado.id, status: precisaPagar ? "aguardando_pagamento" : "pendente_moderacao" });
        if (!imovel.titulo) return json(res, 400, { erro: "Informe o título do imóvel." });
        if (!imovel.cidade) return json(res, 400, { erro: "Informe a cidade do imóvel." });
        db.imoveis.unshift(imovel);
        let pagamento = null;
        if (precisaPagar) {
          pagamento = { id: idNovo("PG-"), imovelId: imovel.id, usuarioId: usuarioLogado.id, valor: db.config.taxaPublicacao, status: "aguardando", metodo: cobrancaAutomaticaAtiva() ? "asaas_pix" : "pix_manual", criadoEm: new Date().toISOString() };
          db.pagamentos.unshift(pagamento);
          if (cobrancaAutomaticaAtiva()) {
            // Se o Asaas falhar (ou faltar CPF/CNPJ de conta antiga), o anúncio
            // não se perde: fica aguardando e o corretor reemite a cobrança.
            try { await criarCobrancaAsaas(pagamento, usuarioLogado, imovel); }
            catch (e) { pagamento.erroCobranca = e.message; }
          }
        }
        saveDB(db);
        return json(res, 201, { imovel, pagamento, cobrancaAutomatica: cobrancaAutomaticaAtiva(), pixChave: db.config.pixChave, pixInstrucoes: db.config.pixInstrucoes, taxa: db.config.taxaPublicacao });
      }
      return json(res, 404, { erro: "Rota não encontrada." });
    }

    // ===== upload (admin ou anunciante) =====
    if (rota === "/api/upload" && metodo === "POST") {
      const podeEnviarFoto = (ehAdmin && podeAdmin(sessao, "imoveis")) ||
        (usuarioLogado && ["corretor", "imobiliaria", "anunciante"].includes(usuarioLogado.tipo));
      if (!podeEnviarFoto) return json(res, 401, { erro: "Faça login como anunciante/corretor/imobiliária ou no painel para enviar fotos." });
      if (!rateLimit(req, "upload", 60, 3600e3)) return json(res, 429, { erro: "Muitos uploads. Aguarde." });
      const b = await lerJSON(req);
      const m = String(b.dadosBase64 || "").match(/^data:image\/[a-z+]+;base64,(.+)$/);
      if (!m) return json(res, 400, { erro: "Envie uma imagem PNG, JPG ou WebP." });
      const buf = Buffer.from(m[1], "base64");
      if (buf.length > 5 * 1024 * 1024) return json(res, 413, { erro: "Imagem acima de 5 MB." });
      const ext = tipoImagemReal(buf);
      if (!ext) return json(res, 400, { erro: "Arquivo não é uma imagem PNG, JPG ou WebP válida." });
      fs.mkdirSync(UPLOADS, { recursive: true });
      const nome = crypto.randomBytes(12).toString("hex") + "." + ext;
      fs.writeFileSync(path.join(UPLOADS, nome), buf);
      return json(res, 201, { url: "/uploads/" + nome });
    }

    // ===== admin: autenticação =====
    if (rota === "/api/admin/status" && metodo === "GET")
      return json(res, 200, { configurado: !!db.admin, equipe: db.administradores.some((a) => a.ativo), logado: ehAdmin, exigeToken: !db.admin,
        nome: ehAdmin ? (sessao.nome || sessao.usuario) : null, nivel: ehAdmin ? (sessao.nivel || "geral") : null });
    if (rota === "/api/admin/setup" && metodo === "POST") {
      if (!rateLimit(req, "setup", 5, 3600e3)) return json(res, 429, { erro: "Muitas tentativas." });
      if (db.admin) return json(res, 409, { erro: "Admin já configurado. Faça login." });
      const b = await lerJSON(req);
      if (!process.env.INSTALL_TOKEN) return json(res, 503, { erro: "Defina INSTALL_TOKEN no servidor para criar o admin (ou ADMIN_USER/ADMIN_PASSWORD)." });
      if (!tokenInstalacaoOk(b.token)) return json(res, 403, { erro: "Token de instalação inválido." });
      if (!senhaAdminForte(b.senha)) return json(res, 400, { erro: "Senha do admin: mínimo 12 caracteres, com letras e números." });
      db.admin = { usuario: limparTexto(b.usuario, 40) || "admin", ...novoHash(String(b.senha)) };
      saveDB(db);
      const token = novaSessao({ tipo: "admin", id: "principal", usuario: db.admin.usuario, nome: db.admin.usuario, nivel: "geral" });
      return json(res, 201, { ok: true }, { "Set-Cookie": cookieSessao(req, token) });
    }
    if (rota === "/api/admin/login" && metodo === "POST") {
      if (!rateLimit(req, "login-admin", 10, 15 * 60e3)) return json(res, 429, { erro: "Muitas tentativas. Aguarde alguns minutos." });
      const b = await lerJSON(req);
      const login = limparTexto(b.usuario, 120);
      // Equipe (db.administradores) pode entrar mesmo antes do 1º acesso do
      // principal; o setup do principal continua exigindo o INSTALL_TOKEN.
      if (db.admin && login === db.admin.usuario && confereSenha(b.senha, db.admin)) {
        const token = novaSessao({ tipo: "admin", id: "principal", usuario: db.admin.usuario, nome: db.admin.usuario, nivel: "geral" });
        return json(res, 200, { ok: true, nivel: "geral" }, { "Set-Cookie": cookieSessao(req, token) });
      }
      const adm = db.administradores.find((a) => a.email === login.toLowerCase());
      if (!adm || !adm.ativo || !confereSenha(b.senha, adm))
        return json(res, 401, { erro: "Usuário ou senha incorretos." });
      const token = novaSessao({ tipo: "admin", id: adm.id, usuario: adm.email, nome: adm.nome, nivel: adm.nivel });
      return json(res, 200, { ok: true, nivel: adm.nivel }, { "Set-Cookie": cookieSessao(req, token) });
    }
    // Redefinir o acesso do admin principal (senha esquecida): exige o
    // INSTALL_TOKEN do servidor — o mesmo código do primeiro acesso.
    if (rota === "/api/admin/redefinir-acesso" && metodo === "POST") {
      if (!rateLimit(req, "redefinir-acesso", 5, 3600e3)) return json(res, 429, { erro: "Muitas tentativas." });
      const b = await lerJSON(req);
      if (!process.env.INSTALL_TOKEN) return json(res, 503, { erro: "Defina INSTALL_TOKEN no servidor para redefinir o acesso." });
      if (!tokenInstalacaoOk(b.token)) return json(res, 403, { erro: "Token de instalação inválido." });
      if (!senhaAdminForte(b.senha)) return json(res, 400, { erro: "Senha do admin: mínimo 12 caracteres, com letras e números." });
      db.admin = { usuario: limparTexto(b.usuario, 40) || db.admin?.usuario || "admin", ...novoHash(String(b.senha)) };
      saveDB(db);
      for (const [token, s] of sessoes) if (s.tipo === "admin") sessoes.delete(token); // revoga sessões antigas
      const token = novaSessao({ tipo: "admin", id: "principal", usuario: db.admin.usuario, nome: db.admin.usuario, nivel: "geral" });
      return json(res, 200, { ok: true }, { "Set-Cookie": cookieSessao(req, token) });
    }
    if (rota === "/api/admin/logout" && metodo === "POST") {
      if (sessao) sessoes.delete(sessao.token);
      return json(res, 200, { ok: true }, { "Set-Cookie": "gr_sessao=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" });
    }

    // ===== admin: gestão =====
    if (rota.startsWith("/api/admin/")) {
      if (!ehAdmin) return json(res, 401, { erro: "Faça login para continuar." });
      const area = areaAdminDaRota(rota);
      if (!area || !podeAdmin(sessao, area))
        return json(res, 403, { erro: "Seu nível de acesso não permite esta área do painel." });
      if (rota === "/api/admin/resumo" && metodo === "GET") return json(res, 200, {
        imoveis: db.imoveis.length, ativos: db.imoveis.filter((i) => i.status === "ativo").length,
        leads: db.leads.length, leadsNovos: db.leads.filter((l) => l.status === "novo").length,
        usuarios: db.usuarios.length,
        pagamentosAguardando: db.pagamentos.filter((p) => ["aguardando", "comprovante_enviado", "expirado"].includes(p.status)).length,
        moderacao: db.imoveis.filter((i) => i.status === "pendente_moderacao").length,
        receita: db.pagamentos.filter((p) => p.status === "confirmado").reduce((s, p) => s + p.valor, 0),
        emailsNaFila: db.emailOutbox.filter((e) => e.status === "aguardando_envio").length,
      });
      if (rota === "/api/admin/imoveis" && metodo === "GET") return json(res, 200, db.imoveis);
      if (rota === "/api/admin/imoveis" && metodo === "POST") {
        const imovel = validarImovel(await lerJSON(req));
        if (!imovel.titulo) return json(res, 400, { erro: "Informe o título do imóvel." });
        if (db.imoveis.some((i) => i.id === imovel.id)) return json(res, 409, { erro: "Já existe imóvel com esse código." });
        if (["ativo", "vendido", "alugado"].includes(imovel.status) && taxaEmAberto(imovel.id))
          return json(res, 409, { erro: "Este anúncio tem taxa de publicação em aberto. Confirme ou isente o pagamento e aprove na moderação." });
        db.imoveis.unshift(imovel); saveDB(db); return json(res, 201, imovel);
      }
      const mImovel = rota.match(/^\/api\/admin\/imoveis\/(.+)$/);
      if (mImovel && metodo === "PUT") {
        const idx = db.imoveis.findIndex((i) => i.id === decodeURIComponent(mImovel[1]));
        if (idx < 0) return json(res, 404, { erro: "Imóvel não encontrado." });
        const atualizado = validarImovel(await lerJSON(req), db.imoveis[idx]);
        if (["ativo", "vendido", "alugado"].includes(atualizado.status) &&
            !["ativo", "vendido", "alugado"].includes(db.imoveis[idx].status) &&
            taxaEmAberto(atualizado.id))
          return json(res, 409, { erro: "Este anúncio tem taxa de publicação em aberto. Confirme ou isente o pagamento e aprove na moderação." });
        db.imoveis[idx] = atualizado;
        saveDB(db); return json(res, 200, db.imoveis[idx]);
      }
      if (mImovel && metodo === "DELETE") {
        const antes = db.imoveis.length;
        db.imoveis = db.imoveis.filter((i) => i.id !== decodeURIComponent(mImovel[1]));
        if (db.imoveis.length === antes) return json(res, 404, { erro: "Imóvel não encontrado." });
        saveDB(db); return json(res, 200, { ok: true });
      }
      // moderação (lista própria: moderador não acessa a área de imóveis)
      if (rota === "/api/admin/moderacao" && metodo === "GET")
        return json(res, 200, db.imoveis.filter((i) => i.status === "pendente_moderacao"));
      const mMod = rota.match(/^\/api\/admin\/moderacao\/(.+)\/(aprovar|rejeitar)$/);
      if (mMod && metodo === "POST") {
        const i = db.imoveis.find((x) => x.id === decodeURIComponent(mMod[1]));
        if (!i) return json(res, 404, { erro: "Imóvel não encontrado." });
        // Só decide quem está na moderação: aguardando pagamento não aprova.
        if (i.status !== "pendente_moderacao")
          return json(res, 409, { erro: i.status === "aguardando_pagamento"
            ? "Este anúncio ainda aguarda a confirmação do pagamento da taxa."
            : "Este anúncio não está aguardando moderação." });
        i.status = mMod[2] === "aprovar" ? "ativo" : "rejeitado";
        if (i.status === "ativo" && !i.exemplo) {
          const eventos = ["novo-imovel", i.finalidade === "aluguel" ? "novo-aluguel" : "imovel-venda"];
          if (i.destaque) eventos.push("destaque");
          for (const u of db.usuarios) {
            if (!u.ativo || u.id === i.anuncianteId) continue;
            for (const evento of eventos) {
              const jaTem = db.emailOutbox.some((e) => e.template === evento && e.imovelId === i.id && e.para === u.email);
              if (!jaTem) enfileirarEmail(evento, varsImovel(i, u), i.id);
            }
          }
        }
        saveDB(db); return json(res, 200, i);
      }
      // pagamentos
      if (rota === "/api/admin/pagamentos" && metodo === "GET") {
        expirarPagamentosVencidos();
        return json(res, 200, db.pagamentos.map((p) => ({ ...p, imovelTitulo: db.imoveis.find((i) => i.id === p.imovelId)?.titulo || p.imovelId, usuarioNome: db.usuarios.find((u) => u.id === p.usuarioId)?.nome || "" })));
      }
      const mPag = rota.match(/^\/api\/admin\/pagamentos\/(.+)\/(confirmar|recusar|isentar)$/);
      if (mPag && metodo === "POST") {
        const p = db.pagamentos.find((x) => x.id === decodeURIComponent(mPag[1]));
        if (!p) return json(res, 404, { erro: "Pagamento não encontrado." });
        // Expirado também resolve na mão (reserva): confirmar/isentar libera
        // p/ moderação mesmo se a cobrança automática venceu sem pagar.
        if (!["aguardando", "comprovante_enviado", "expirado"].includes(p.status))
          return json(res, 409, { erro: "Este pagamento já foi resolvido (" + p.status + "). Para tirar o anúncio do ar, mude o status do imóvel." });
        const i = db.imoveis.find((x) => x.id === p.imovelId);
        if (mPag[2] === "confirmar") { p.status = "confirmado"; if (i?.status === "aguardando_pagamento") i.status = "pendente_moderacao"; }
        if (mPag[2] === "isentar") { p.status = "isento"; if (i?.status === "aguardando_pagamento") i.status = "pendente_moderacao"; }
        if (mPag[2] === "recusar") p.status = "recusado";
        p.resolvidoEm = new Date().toISOString();
        saveDB(db); return json(res, 200, p);
      }
      // usuários
      if (rota === "/api/admin/usuarios" && metodo === "GET") return json(res, 200, db.usuarios.map(usuarioPublico));
      const mUsu = rota.match(/^\/api\/admin\/usuarios\/(.+)$/);
      if (mUsu && metodo === "PUT") {
        const u = db.usuarios.find((x) => x.id === decodeURIComponent(mUsu[1]));
        if (!u) return json(res, 404, { erro: "Usuário não encontrado." });
        const b = await lerJSON(req);
        if (b.ativo !== undefined) u.ativo = !!b.ativo;
        if (b.isento !== undefined) u.isento = !!b.isento;
        saveDB(db); return json(res, 200, usuarioPublico(u));
      }
      // administradores da equipe (só nível geral; permissão conferida acima)
      if (rota === "/api/admin/administradores" && metodo === "GET")
        return json(res, 200, db.administradores.map(adminPublico));
      if (rota === "/api/admin/administradores" && metodo === "POST") {
        const b = await lerJSON(req);
        const nome = limparTexto(b.nome, 120), email = limparTexto(b.email, 120).toLowerCase();
        if (!nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
          return json(res, 400, { erro: "Informe nome e e-mail válido (o e-mail é o login)." });
        if (!NIVEIS_ADMIN.includes(b.nivel)) return json(res, 400, { erro: "Nível inválido: geral, editor ou moderador." });
        if (!senhaAdminForte(b.senha)) return json(res, 400, { erro: "Senha inicial: mínimo 12 caracteres, com letras e números." });
        if (db.administradores.some((a) => a.email === email) || email === db.admin?.usuario)
          return json(res, 409, { erro: "Já existe administrador com esse login." });
        const adm = { id: idNovo("AD-"), nome, email, nivel: b.nivel, ativo: true, ...novoHash(String(b.senha)), criadoEm: new Date().toISOString() };
        db.administradores.push(adm); saveDB(db);
        return json(res, 201, adminPublico(adm));
      }
      const mAdm = rota.match(/^\/api\/admin\/administradores\/(.+)$/);
      if (mAdm && metodo === "PUT") {
        const adm = db.administradores.find((a) => a.id === decodeURIComponent(mAdm[1]));
        if (!adm) return json(res, 404, { erro: "Administrador não encontrado." });
        const b = await lerJSON(req);
        if (b.nome !== undefined && limparTexto(b.nome, 120)) adm.nome = limparTexto(b.nome, 120);
        if (b.nivel !== undefined) {
          if (!NIVEIS_ADMIN.includes(b.nivel)) return json(res, 400, { erro: "Nível inválido: geral, editor ou moderador." });
          adm.nivel = b.nivel;
        }
        if (b.ativo !== undefined) adm.ativo = !!b.ativo;
        if (b.senha !== undefined && b.senha !== "") {
          if (!senhaAdminForte(b.senha)) return json(res, 400, { erro: "Nova senha: mínimo 12 caracteres, com letras e números." });
          Object.assign(adm, novoHash(String(b.senha)));
        }
        saveDB(db);
        // Mudança de nível/ativação/senha vale já: encerra as sessões dessa pessoa.
        for (const [token, s] of sessoes) if (s.tipo === "admin" && s.id === adm.id) sessoes.delete(token);
        return json(res, 200, adminPublico(adm));
      }
      if (mAdm && metodo === "DELETE") {
        const antes = db.administradores.length;
        db.administradores = db.administradores.filter((a) => a.id !== decodeURIComponent(mAdm[1]));
        if (db.administradores.length === antes) return json(res, 404, { erro: "Administrador não encontrado." });
        saveDB(db);
        for (const [token, s] of sessoes) if (s.tipo === "admin" && s.id === decodeURIComponent(mAdm[1])) sessoes.delete(token);
        return json(res, 200, { ok: true });
      }
      // carrossel
      if (rota === "/api/admin/carrossel" && metodo === "GET") return json(res, 200, db.carrossel);
      if (rota === "/api/admin/carrossel" && metodo === "POST") {
        const b = await lerJSON(req);
        const item = { id: idNovo("C-"), foto: limparTexto(b.foto, 600), titulo: limparTexto(b.titulo, 140), texto: limparTexto(b.texto, 300), link: limparTexto(b.link, 300) || "#/imoveis", ordem: numero(b.ordem), visivel: b.visivel !== false };
        if (item.foto && !fotoSegura(item.foto)) return json(res, 400, { erro: "Foto do slide inválida: use um endereço https:// de imagem." });
        if (!linkSeguro(item.link)) return json(res, 400, { erro: "Link do slide inválido: use #/pagina ou https://…" });
        db.carrossel.push(item); saveDB(db); return json(res, 201, item);
      }
      const mCar = rota.match(/^\/api\/admin\/carrossel\/(.+)$/);
      if (mCar && metodo === "PUT") {
        const item = db.carrossel.find((c) => c.id === decodeURIComponent(mCar[1]));
        if (!item) return json(res, 404, { erro: "Slide não encontrado." });
        const b = await lerJSON(req);
        for (const campo of ["foto", "titulo", "texto", "link"]) if (b[campo] !== undefined) item[campo] = limparTexto(b[campo], 600);
        if (item.foto && !fotoSegura(item.foto)) return json(res, 400, { erro: "Foto do slide inválida: use um endereço https:// de imagem." });
        if (item.link && !linkSeguro(item.link)) return json(res, 400, { erro: "Link do slide inválido: use #/pagina ou https://…" });
        if (b.ordem !== undefined) item.ordem = numero(b.ordem);
        if (b.visivel !== undefined) item.visivel = !!b.visivel;
        saveDB(db); return json(res, 200, item);
      }
      if (mCar && metodo === "DELETE") {
        db.carrossel = db.carrossel.filter((c) => c.id !== decodeURIComponent(mCar[1]));
        saveDB(db); return json(res, 200, { ok: true });
      }
      // e-mails
      if (rota === "/api/admin/emails/templates" && metodo === "GET") return json(res, 200, db.emailTemplates);
      const mTpl = rota.match(/^\/api\/admin\/emails\/templates\/(.+)$/);
      if (mTpl && metodo === "PUT") {
        const t = db.emailTemplates.find((x) => x.id === decodeURIComponent(mTpl[1]));
        if (!t) return json(res, 404, { erro: "Template não encontrado." });
        const b = await lerJSON(req);
        if (b.assunto !== undefined) t.assunto = limparTexto(b.assunto, 200);
        if (b.corpo !== undefined) t.corpo = limparTexto(b.corpo, 4000);
        if (b.ativo !== undefined) t.ativo = !!b.ativo;
        saveDB(db); return json(res, 200, t);
      }
      if (rota === "/api/admin/emails/outbox" && metodo === "GET")
        // O link de recuperação é segredo do usuário: no painel vai mascarado.
        return json(res, 200, db.emailOutbox.slice(0, 200).map((e) =>
          e.template === "recuperar-senha"
            ? { ...e, corpo: String(e.corpo || "").replace(/token=[A-Za-z0-9_-]+/g, "token=•••") }
            : e));
      // leads
      if (rota === "/api/admin/leads" && metodo === "GET") return json(res, 200, db.leads);
      const mLead = rota.match(/^\/api\/admin\/leads\/(.+)$/);
      if (mLead && metodo === "PUT") {
        const lead = db.leads.find((l) => l.id === decodeURIComponent(mLead[1]));
        if (!lead) return json(res, 404, { erro: "Lead não encontrado." });
        const b = await lerJSON(req);
        if (["novo", "contatado", "qualificado", "visita", "proposta", "fechado", "perdido"].includes(b.status)) lead.status = b.status;
        saveDB(db); return json(res, 200, lead);
      }
      if (mLead && metodo === "DELETE") {
        if (!podeAdmin(sessao, "config")) return json(res, 403, { erro: "Só o administrador geral exclui leads." });
        db.leads = db.leads.filter((l) => l.id !== decodeURIComponent(mLead[1]));
        saveDB(db); return json(res, 200, { ok: true });
      }
      // config / senha
      if (rota === "/api/admin/config" && metodo === "GET") return json(res, 200, db.config);
      if (rota === "/api/admin/config" && metodo === "PUT") {
        const b = await lerJSON(req);
        // Valida tudo antes de mexer na configuração em memória: valor
        // inválido não pode ficar na memória e ser gravado no próximo save.
        if (b.casaPropriaVideo !== undefined) normalizarVideo(b.casaPropriaVideo);
        if (b.casaPropriaVisitaVirtualVideo !== undefined) normalizarVideo(b.casaPropriaVisitaVirtualVideo);
        const configNova = { ...db.config };
        for (const campo of Object.keys(CONFIG_PADRAO)) {
          if (b[campo] === undefined) continue;
          if (campo === "taxaPublicacao" || campo === "carrosselVelocidade") configNova[campo] = numero(b[campo]);
          else if (campo === "carrosselAtivo") configNova[campo] = !!b[campo];
          else configNova[campo] = limparTexto(b[campo], campo === "casaPropriaTexto" ? 4000 : campo === "casaPropriaVisitaVirtualTexto" ? 2000 : 600);
        }
        const whatsappDigitos = String(configNova.whatsapp || "").replace(/\D/g, "");
        if (whatsappDigitos.length < 10 || whatsappDigitos.length > 15)
          return json(res, 400, { erro: "WhatsApp inválido: informe DDI + DDD + número (ex.: 558005900466)." });
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(configNova.email || ""))
          return json(res, 400, { erro: "Informe um e-mail de contato válido." });
        if (configNova.taxaPublicacao > 1000)
          return json(res, 400, { erro: "Taxa de publicação inválida (em reais; 9.9 = R$ 9,90)." });
        if (configNova.carrosselVelocidade < 2 || configNova.carrosselVelocidade > 30)
          return json(res, 400, { erro: "Tempo do carrossel inválido: use de 2 a 30 segundos por slide." });
        configNova.casaPropriaVideo = normalizarVideo(configNova.casaPropriaVideo);
        configNova.casaPropriaVisitaVirtualVideo = normalizarVideo(configNova.casaPropriaVisitaVirtualVideo);
        configNova.whatsapp = whatsappDigitos;
        db.config = configNova;
        saveDB(db); return json(res, 200, db.config);
      }
      if (rota === "/api/admin/senha" && metodo === "POST") {
        const b = await lerJSON(req);
        const registro = sessao.id === "principal" || !sessao.id
          ? db.admin
          : db.administradores.find((a) => a.id === sessao.id);
        if (!registro || !confereSenha(b.atual, registro)) return json(res, 401, { erro: "Senha atual incorreta." });
        if (!senhaAdminForte(b.nova)) return json(res, 400, { erro: "Nova senha: mínimo 12 caracteres, com letras e números." });
        if (String(b.nova) === String(b.atual)) return json(res, 400, { erro: "A nova senha precisa ser diferente da atual." });
        Object.assign(registro, novoHash(String(b.nova)));
        saveDB(db);
        for (const [token, s] of sessoes)
          if (s.tipo === "admin" && (s.id === sessao.id || (!s.id && sessao.id === "principal"))) sessoes.delete(token);
        return json(res, 200, { ok: true, relogin: true }, { "Set-Cookie": "gr_sessao=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0" });
      }
      return json(res, 404, { erro: "Rota não encontrada." });
    }

    // ===== SEO básico =====
    if (rota === "/robots.txt" && (metodo === "GET" || metodo === "HEAD")) {
      return responderTexto(req, res, 200, "text/plain; charset=utf-8",
        "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: " +
        urlAbsoluta(req, "sitemap.xml") + "\n", "public, max-age=86400");
    }
    if (rota === "/sitemap.xml" && (metodo === "GET" || metodo === "HEAD")) {
      const entradas = Object.keys(PAGINAS_SEO).map((u) => ({ u }));
      for (const [cs, loc] of locaisSeo()) {
        entradas.push({ u: "/imoveis/" + cs });
        for (const bs of loc.bairros.keys()) entradas.push({ u: `/imoveis/${cs}/${bs}` });
      }
      for (const i of db.imoveis.filter((x) => x.status === "ativo"))
        entradas.push({ u: "/imovel/" + encodeURIComponent(i.id), mod: (i.criadoEm || "").slice(0, 10) });
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
        entradas.map((e) => `<url><loc>${escaparHtml(urlAbsoluta(req, e.u.replace(/^\//, "")))}</loc>` +
          (e.mod ? `<lastmod>${e.mod}</lastmod>` : "") + `</url>`).join("") + `</urlset>\n`;
      return responderTexto(req, res, 200, "application/xml; charset=utf-8", xml, "public, max-age=3600");
    }

    // ===== estáticos (lista branca) =====
    if (metodo !== "GET" && metodo !== "HEAD") { cabecalhosSeguranca(res); res.writeHead(405); return res.end("Método não permitido"); }
    const metaLimpa = metaPagina(req, rota);
    if (metaLimpa) return servirIndex(req, res, metaLimpa);
    const mPaginaImovel = rota.match(/^\/imovel\/(.+)$/);
    if (mPaginaImovel) {
      const i = db.imoveis.find((x) => x.id === decodeURIComponent(mPaginaImovel[1]) &&
        ["ativo", "vendido", "alugado"].includes(x.status));
      // Não encontrado: entrega o portal (a tela avisa) com status 404.
      return servirIndex(req, res, metaCompartilhamento(req, i || null), i ? 200 : 404);
    }
    if (rota === "/admin") return servirArquivo(req, res, path.join(ROOT, "admin.html"));
    const permitido = /^\/(css|js|assets)\/[A-Za-z0-9._-]+$/.test(rota) ||
      /^\/uploads\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(rota);
    if (!permitido) { cabecalhosSeguranca(res); res.writeHead(404); return res.end("Não encontrado"); }
    const caminho = rota.startsWith("/uploads/")
      ? path.normalize(path.join(UPLOADS, path.basename(rota)))
      : path.normalize(path.join(ROOT, rota));
    if (!caminho.startsWith(ROOT + path.sep) && !caminho.startsWith(UPLOADS + path.sep)) { cabecalhosSeguranca(res); res.writeHead(403); return res.end("Acesso negado"); }
    return servirArquivo(req, res, caminho);
  } catch (e) {
    if (e && e.status) return json(res, e.status, { erro: e.message });
    console.error(e);
    return json(res, 500, { erro: "Erro interno. Tente novamente." });
  }
});

// Em produção escuta só no localhost (Nginx faz o proxy); HOST=0.0.0.0 libera.
const HOST = process.env.HOST || (PRODUCAO ? "127.0.0.1" : undefined);
server.listen(PORT, HOST, () => {
  console.log(`Portal Rei do Imóvel em http://localhost:${PORT} | admin em /admin`);
  if (!db.admin) console.log("Admin não configurado: defina INSTALL_TOKEN e crie o acesso em /admin.");
});
