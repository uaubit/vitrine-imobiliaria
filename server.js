// Portal Grupo Reis Imobiliário — Node.js sem dependências.
// Site público + painel admin + cadastro de visitantes/anunciantes.
// Persistência JSON em data/db.json. Rodar: node server.js (PORT, padrão 8080)
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");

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
  { id: "cadastro", nome: "Cadastro realizado", ativo: true, assunto: "Bem-vindo(a) ao Portal Grupo Reis, {{nome}}", corpo: "Olá, {{nome}}! Seu cadastro no Portal Grupo Reis Imobiliário foi realizado com sucesso. Agora você vê fotos, descrição completa e vídeo dos imóveis. Grupo Reis Imobiliário — WhatsApp 0800 590 0466." },
  { id: "senha", nome: "Senha alterada", ativo: true, assunto: "Sua senha foi alterada — Portal Grupo Reis", corpo: "Olá, {{nome}}. A senha da sua conta no Portal Grupo Reis foi alterada. Se não foi você, fale conosco no WhatsApp 0800 590 0466." },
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
  casaPropriaVisitaVirtualTexto: "Entre na casa antes dela ser montada no seu lote. O vídeo do modelo 3D mostra a estrutura da casa IPS, modelo inovado, e percorre os ambientes por dentro. Medidas, acabamentos e condições do seu caso são conferidos no atendimento e formalizados em contrato — aqui não prometemos valor de entrada, contemplação nem prazo de entrega.",
  emailPlataforma: "resend", emailRemetente: "atendimento@gruporeisimobiliario.com.br", emailResponderPara: "atendimento@gruporeisimobiliario.com.br",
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
  db.leads ||= []; db.usuarios ||= []; db.pagamentos ||= []; db.administradores ||= [];
  db.carrossel ||= [
    { id: "c1", foto: "assets/hero-casa.jpg", titulo: "Seu próximo imóvel em Belo Horizonte e região", texto: "Casas, apartamentos, lotes e lojas para comprar ou alugar.", link: "#/imoveis", ordem: 1, visivel: true },
    { id: "c2", foto: "assets/demo-casa-piscina.jpg", titulo: "Anuncie seu imóvel no portal", texto: "Corretores e imobiliárias publicam por R$ 9,90 por anúncio.", link: "#/anuncie", ordem: 2, visivel: true },
    { id: "c3", foto: "assets/belo-horizonte.jpg", titulo: "Administração de aluguéis sem fiador", texto: "Sem fiador, com gestão completa e garantia definida em contrato.", link: "#/servicos", ordem: 3, visivel: true },
  ];
  db.emailTemplates ||= TEMPLATES_PADRAO;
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
  const t = db.emailTemplates.find((x) => x.id === templateId);
  if (!t || !t.ativo || !vars.email) return;
  const preencher = (s) => String(s || "").replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");
  db.emailOutbox.unshift({
    id: idNovo("EM-"), template: templateId, para: vars.email,
    assunto: preencher(t.assunto), corpo: preencher(t.corpo),
    status: "aguardando_envio", plataforma: db.config.emailPlataforma, imovelId,
    criadoEm: new Date().toISOString(),
  });
}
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
const usuarioPublico = (u) => u && ({ id: u.id, nome: u.nome, email: u.email, telefone: u.telefone, tipo: u.tipo, creci: u.creci, empresa: u.empresa, ativo: u.ativo, isento: !!u.isento });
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
    cabecalhosSeguranca(res);
    const ext = path.extname(caminho).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=86400" });
    res.end(dados);
  });
}
function tipoImagemReal(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

// ---------- rotas ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const rota = url.pathname, metodo = req.method;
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
      return json(res, 200, { ...pub, carrossel: db.carrossel.filter((c) => c.visivel).sort((a, b) => a.ordem - b.ordem) });
    }
    if (rota === "/api/leads" && metodo === "POST") {
      if (!rateLimit(req, "leads", 10, 3600e3)) return json(res, 429, { erro: "Muitos envios. Tente novamente mais tarde." });
      const b = await lerJSON(req);
      const lead = { id: idNovo("LD-"), nome: limparTexto(b.nome, 120), telefone: limparTexto(b.telefone, 30), email: limparTexto(b.email, 120), interesse: limparTexto(b.interesse, 80), imovel: limparTexto(b.imovel, 140), mensagem: limparTexto(b.mensagem, 1500), status: "novo", criadoEm: new Date().toISOString() };
      if (!lead.nome || !lead.telefone) return json(res, 400, { erro: "Informe nome e telefone/WhatsApp." });
      if (lead.telefone.replace(/\D/g, "").length < 8) return json(res, 400, { erro: "Informe um telefone/WhatsApp válido com DDD." });
      if (lead.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return json(res, 400, { erro: "Informe um e-mail válido ou deixe o campo vazio." });
      db.leads.unshift(lead); saveDB(db);
      return json(res, 201, { ok: true });
    }
    if (rota === "/api/health" && metodo === "GET") return json(res, 200, { ok: true });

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
      }
      const u = { id: idNovo("US-"), nome: limparTexto(b.nome, 120), email, telefone: limparTexto(b.telefone, 30), tipo, creci: limparTexto(b.creci, 40), empresa: limparTexto(b.empresa, 120), ativo: true, isento: false, ...novoHash(String(b.senha)), criadoEm: new Date().toISOString() };
      db.usuarios.push(u);
      enfileirarEmail("cadastro", { nome: u.nome, email: u.email });
      saveDB(db);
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

    // ===== anunciante (corretor/imobiliária) =====
    if (rota.startsWith("/api/anunciante/")) {
      if (!usuarioLogado || !["corretor", "imobiliaria", "anunciante"].includes(usuarioLogado.tipo))
        return json(res, 401, { erro: "Faça login como corretor, imobiliária ou anunciante para anunciar." });
      if (rota === "/api/anunciante/imoveis" && metodo === "GET")
        return json(res, 200, db.imoveis.filter((i) => i.anuncianteId === usuarioLogado.id));
      if (rota === "/api/anunciante/pagamentos" && metodo === "GET")
        return json(res, 200, db.pagamentos.filter((p) => p.usuarioId === usuarioLogado.id));
      const mComprovante = rota.match(/^\/api\/anunciante\/pagamentos\/(.+)\/comprovante$/);
      if (mComprovante && metodo === "POST") {
        const pagamento = db.pagamentos.find((p) => p.id === decodeURIComponent(mComprovante[1]) && p.usuarioId === usuarioLogado.id);
        if (!pagamento) return json(res, 404, { erro: "Pagamento não encontrado." });
        if (pagamento.status === "confirmado" || pagamento.status === "isento")
          return json(res, 409, { erro: "Este pagamento já foi confirmado." });
        const corpo = await lerJSON(req).catch(() => ({}));
        pagamento.status = "comprovante_enviado";
        pagamento.notaPagador = limparTexto(corpo.nota, 300);
        saveDB(db);
        return json(res, 200, pagamento);
      }
      if (rota === "/api/anunciante/imoveis" && metodo === "POST") {
        if (!rateLimit(req, "anuncio", 20, 3600e3)) return json(res, 429, { erro: "Muitos anúncios em pouco tempo." });
        const corpo = await lerJSON(req);
        // Modo seguro: sem chave Pix configurada no painel, não cobra nada —
        // o anúncio vai direto para a moderação até a chave ser cadastrada.
        const precisaPagar = ["corretor", "imobiliaria"].includes(usuarioLogado.tipo) && !usuarioLogado.isento &&
          numero(db.config.taxaPublicacao) > 0 && !!limparTexto(db.config.pixChave, 200);
        // Anunciante não escolhe código, destaque nem selo de exemplo.
        const imovel = validarImovel({ ...corpo, id: "", destaque: false, exemplo: false, anuncianteId: usuarioLogado.id, status: precisaPagar ? "aguardando_pagamento" : "pendente_moderacao" });
        if (!imovel.titulo) return json(res, 400, { erro: "Informe o título do imóvel." });
        if (!imovel.cidade) return json(res, 400, { erro: "Informe a cidade do imóvel." });
        db.imoveis.unshift(imovel);
        let pagamento = null;
        if (precisaPagar) {
          pagamento = { id: idNovo("PG-"), imovelId: imovel.id, usuarioId: usuarioLogado.id, valor: db.config.taxaPublicacao, status: "aguardando", criadoEm: new Date().toISOString() };
          db.pagamentos.unshift(pagamento);
        }
        saveDB(db);
        return json(res, 201, { imovel, pagamento, pixChave: db.config.pixChave, pixInstrucoes: db.config.pixInstrucoes, taxa: db.config.taxaPublicacao });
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
      return json(res, 200, { configurado: !!db.admin, logado: ehAdmin, exigeToken: !db.admin,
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
      if (!db.admin) return json(res, 409, { erro: "Admin ainda não configurado." });
      const login = limparTexto(b.usuario, 120);
      if (login === db.admin.usuario && confereSenha(b.senha, db.admin)) {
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
        pagamentosAguardando: db.pagamentos.filter((p) => ["aguardando", "comprovante_enviado"].includes(p.status)).length,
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
      if (rota === "/api/admin/pagamentos" && metodo === "GET")
        return json(res, 200, db.pagamentos.map((p) => ({ ...p, imovelTitulo: db.imoveis.find((i) => i.id === p.imovelId)?.titulo || p.imovelId, usuarioNome: db.usuarios.find((u) => u.id === p.usuarioId)?.nome || "" })));
      const mPag = rota.match(/^\/api\/admin\/pagamentos\/(.+)\/(confirmar|recusar|isentar)$/);
      if (mPag && metodo === "POST") {
        const p = db.pagamentos.find((x) => x.id === decodeURIComponent(mPag[1]));
        if (!p) return json(res, 404, { erro: "Pagamento não encontrado." });
        if (!["aguardando", "comprovante_enviado"].includes(p.status))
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
        if (db.administradores.some((a) => a.email === email) || email === db.admin.usuario)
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
      if (rota === "/api/admin/emails/outbox" && metodo === "GET") return json(res, 200, db.emailOutbox.slice(0, 200));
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
    if (rota === "/robots.txt" && metodo === "GET") {
      cabecalhosSeguranca(res); res.writeHead(200, { "Content-Type": "text/plain" });
      return res.end("User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: /sitemap.xml\n");
    }
    if (rota === "/sitemap.xml" && metodo === "GET") {
      const base = process.env.SITE_URL || "";
      const urls = ["/", ...db.imoveis.filter((i) => i.status === "ativo").map((i) => "/#/imovel/" + encodeURIComponent(i.id))];
      cabecalhosSeguranca(res); res.writeHead(200, { "Content-Type": "application/xml" });
      return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${base}${u}</loc></url>`).join("")}</urlset>`);
    }

    // ===== estáticos (lista branca) =====
    if (metodo !== "GET") { cabecalhosSeguranca(res); res.writeHead(405); return res.end("Método não permitido"); }
    if (rota === "/") return servirArquivo(req, res, path.join(ROOT, "index.html"));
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
  console.log(`Portal Grupo Reis em http://localhost:${PORT} | admin em /admin`);
  if (!db.admin) console.log("Admin não configurado: defina INSTALL_TOKEN e crie o acesso em /admin.");
});
