// ============================================================
// Portal Grupo Reis Imobiliário — servidor (Node.js, sem dependências)
// - Serve o site público e o painel administrativo (/admin)
// - API REST: imóveis, leads, configurações, login admin, upload de fotos
// - Persistência: arquivo JSON em data/db.json (criado na 1ª execução,
//   semeado com os imóveis de exemplo de js/data.js)
// - Admin inicial: variáveis de ambiente ADMIN_USER / ADMIN_PASSWORD,
//   ou tela de primeiro acesso em /admin se nenhuma senha existir.
// Rodar:  node server.js   (porta: variável PORT, padrão 8080)
// ============================================================
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");

const ROOT = __dirname;
const PORT = process.env.PORT || 8080;
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const UPLOADS = path.join(ROOT, "uploads");

// ---------- banco de dados (JSON) ----------
function seedImoveis() {
  try {
    const src = fs.readFileSync(path.join(ROOT, "js", "data.js"), "utf8");
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(src + "\n;this.__IMOVEIS = IMOVEIS;", ctx);
    return ctx.__IMOVEIS.map((i) => ({ ...i, status: "ativo" }));
  } catch { return []; }
}
function loadDB() {
  if (fs.existsSync(DB_FILE)) {
    try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch { /* recria */ }
  }
  const db = {
    imoveis: seedImoveis(),
    leads: [],
    config: {
      nome: "Grupo Reis Imobiliário",
      whatsapp: "558005900466",
      whatsappExibicao: "0800 590 0466",
      email: "atendimento@gruporeisimobiliario.com.br",
      cidade: "Belo Horizonte – MG e região metropolitana",
      heroTitulo: "Seu próximo imóvel em Belo Horizonte e região",
      heroSubtitulo: "Casas, apartamentos, lotes e lojas para comprar ou alugar, com atendimento próximo e transparente do Grupo Reis Imobiliário.",
    },
    admin: null, // { usuario, salt, hash } — criado no 1º acesso ou via env
  };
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

// admin via variáveis de ambiente (tem prioridade e não grava senha pura)
function hashSenha(senha, salt) {
  return crypto.scryptSync(senha, salt, 64).toString("hex");
}
if (process.env.ADMIN_PASSWORD) {
  const salt = crypto.randomBytes(16).toString("hex");
  db.admin = {
    usuario: process.env.ADMIN_USER || "admin",
    salt, hash: hashSenha(process.env.ADMIN_PASSWORD, salt),
  };
  saveDB(db);
}

// ---------- sessões ----------
const sessoes = new Map(); // token -> { usuario, expira }
function novaSessao(usuario) {
  const token = crypto.randomBytes(32).toString("hex");
  sessoes.set(token, { usuario, expira: Date.now() + 1000 * 60 * 60 * 12 });
  return token;
}
function sessaoDoReq(req) {
  const cookie = req.headers.cookie || "";
  const m = cookie.match(/gr_sessao=([a-f0-9]+)/);
  if (!m) return null;
  const s = sessoes.get(m[1]);
  if (!s || s.expira < Date.now()) { sessoes.delete(m[1]); return null; }
  return s;
}

// ---------- utilidades HTTP ----------
function json(res, status, obj, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(obj));
}
function lerCorpo(req, limite = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let tam = 0; const partes = [];
    req.on("data", (c) => { tam += c.length; if (tam > limite) reject(new Error("corpo grande demais")); else partes.push(c); });
    req.on("end", () => resolve(Buffer.concat(partes).toString("utf8")));
    req.on("error", reject);
  });
}
async function lerJSON(req) {
  const txt = await lerCorpo(req);
  return txt ? JSON.parse(txt) : {};
}
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json" };
function servirArquivo(res, caminho) {
  fs.readFile(caminho, (err, dados) => {
    if (err) { res.writeHead(404); return res.end("Não encontrado"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(caminho).toLowerCase()] || "application/octet-stream" });
    res.end(dados);
  });
}
const limparTexto = (v, max = 500) => String(v ?? "").trim().slice(0, max);
const numero = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };

function validarImovel(b, existente) {
  const finalidades = ["venda", "aluguel"];
  const tipos = ["casa", "apartamento", "lote", "loja", "cobertura"];
  const status = ["ativo", "vendido", "alugado", "inativo"];
  return {
    id: existente?.id || limparTexto(b.id, 30) || "GR-" + Date.now().toString(36).toUpperCase(),
    titulo: limparTexto(b.titulo, 140),
    finalidade: finalidades.includes(b.finalidade) ? b.finalidade : "venda",
    tipo: tipos.includes(b.tipo) ? b.tipo : "casa",
    preco: numero(b.preco),
    cidade: limparTexto(b.cidade, 80),
    bairro: limparTexto(b.bairro, 80),
    quartos: numero(b.quartos), banheiros: numero(b.banheiros),
    vagas: numero(b.vagas), area: numero(b.area),
    foto: limparTexto(b.foto, 600),
    descricao: limparTexto(b.descricao, 2000),
    destaque: !!b.destaque,
    status: status.includes(b.status) ? b.status : "ativo",
  };
}

// ---------- rotas ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const rota = url.pathname;
  const metodo = req.method;
  try {
    // ===== API pública =====
    if (rota === "/api/imoveis" && metodo === "GET") {
      return json(res, 200, db.imoveis.filter((i) => i.status !== "inativo"));
    }
    if (rota === "/api/config" && metodo === "GET") return json(res, 200, db.config);
    if (rota === "/api/leads" && metodo === "POST") {
      const b = await lerJSON(req);
      const lead = {
        id: Date.now().toString(36) + crypto.randomBytes(3).toString("hex"),
        nome: limparTexto(b.nome, 120), telefone: limparTexto(b.telefone, 30),
        email: limparTexto(b.email, 120), interesse: limparTexto(b.interesse, 60),
        imovel: limparTexto(b.imovel, 140), mensagem: limparTexto(b.mensagem, 1500),
        status: "novo", criadoEm: new Date().toISOString(),
      };
      if (!lead.nome || !lead.telefone) return json(res, 400, { erro: "Informe nome e telefone/WhatsApp." });
      db.leads.unshift(lead); saveDB(db);
      return json(res, 201, { ok: true });
    }

    // ===== autenticação admin =====
    if (rota === "/api/admin/status" && metodo === "GET") {
      return json(res, 200, { configurado: !!db.admin, logado: !!sessaoDoReq(req) });
    }
    if (rota === "/api/admin/setup" && metodo === "POST") {
      if (db.admin) return json(res, 409, { erro: "Admin já configurado. Faça login." });
      const b = await lerJSON(req);
      const usuario = limparTexto(b.usuario, 40) || "admin";
      if (!b.senha || String(b.senha).length < 8) return json(res, 400, { erro: "A senha precisa ter pelo menos 8 caracteres." });
      const salt = crypto.randomBytes(16).toString("hex");
      db.admin = { usuario, salt, hash: hashSenha(String(b.senha), salt) };
      saveDB(db);
      const token = novaSessao(usuario);
      return json(res, 201, { ok: true }, { "Set-Cookie": `gr_sessao=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200` });
    }
    if (rota === "/api/admin/login" && metodo === "POST") {
      const b = await lerJSON(req);
      if (!db.admin) return json(res, 409, { erro: "Admin ainda não configurado." });
      const ok = limparTexto(b.usuario, 40) === db.admin.usuario &&
        crypto.timingSafeEqual(Buffer.from(hashSenha(String(b.senha || ""), db.admin.salt), "hex"), Buffer.from(db.admin.hash, "hex"));
      if (!ok) return json(res, 401, { erro: "Usuário ou senha incorretos." });
      const token = novaSessao(db.admin.usuario);
      return json(res, 200, { ok: true }, { "Set-Cookie": `gr_sessao=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200` });
    }
    if (rota === "/api/admin/logout" && metodo === "POST") {
      const m = (req.headers.cookie || "").match(/gr_sessao=([a-f0-9]+)/);
      if (m) sessoes.delete(m[1]);
      return json(res, 200, { ok: true }, { "Set-Cookie": "gr_sessao=; HttpOnly; Path=/; Max-Age=0" });
    }

    // ===== API admin (exige login) =====
    if (rota.startsWith("/api/admin/")) {
      if (!sessaoDoReq(req)) return json(res, 401, { erro: "Faça login para continuar." });

      if (rota === "/api/admin/resumo" && metodo === "GET") {
        return json(res, 200, {
          imoveis: db.imoveis.length,
          ativos: db.imoveis.filter((i) => i.status === "ativo").length,
          leads: db.leads.length,
          leadsNovos: db.leads.filter((l) => l.status === "novo").length,
        });
      }
      if (rota === "/api/admin/imoveis" && metodo === "GET") return json(res, 200, db.imoveis);
      if (rota === "/api/admin/imoveis" && metodo === "POST") {
        const imovel = validarImovel(await lerJSON(req));
        if (!imovel.titulo) return json(res, 400, { erro: "Informe o título do imóvel." });
        if (db.imoveis.some((i) => i.id === imovel.id)) return json(res, 409, { erro: "Já existe imóvel com esse código." });
        db.imoveis.unshift(imovel); saveDB(db);
        return json(res, 201, imovel);
      }
      const mImovel = rota.match(/^\/api\/admin\/imoveis\/(.+)$/);
      if (mImovel && metodo === "PUT") {
        const idx = db.imoveis.findIndex((i) => i.id === decodeURIComponent(mImovel[1]));
        if (idx < 0) return json(res, 404, { erro: "Imóvel não encontrado." });
        db.imoveis[idx] = validarImovel(await lerJSON(req), db.imoveis[idx]);
        saveDB(db);
        return json(res, 200, db.imoveis[idx]);
      }
      if (mImovel && metodo === "DELETE") {
        const antes = db.imoveis.length;
        db.imoveis = db.imoveis.filter((i) => i.id !== decodeURIComponent(mImovel[1]));
        if (db.imoveis.length === antes) return json(res, 404, { erro: "Imóvel não encontrado." });
        saveDB(db);
        return json(res, 200, { ok: true });
      }
      if (rota === "/api/admin/upload" && metodo === "POST") {
        const b = await lerJSON(req); // { nome, dadosBase64 }
        const m = String(b.dadosBase64 || "").match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/);
        if (!m) return json(res, 400, { erro: "Envie uma imagem PNG, JPG ou WebP." });
        fs.mkdirSync(UPLOADS, { recursive: true });
        const ext = m[1] === "jpeg" ? "jpg" : m[1];
        const nome = Date.now().toString(36) + "-" + crypto.randomBytes(4).toString("hex") + "." + ext;
        fs.writeFileSync(path.join(UPLOADS, nome), Buffer.from(m[2], "base64"));
        return json(res, 201, { url: "/uploads/" + nome });
      }
      if (rota === "/api/admin/leads" && metodo === "GET") return json(res, 200, db.leads);
      const mLead = rota.match(/^\/api\/admin\/leads\/(.+)$/);
      if (mLead && metodo === "PUT") {
        const lead = db.leads.find((l) => l.id === decodeURIComponent(mLead[1]));
        if (!lead) return json(res, 404, { erro: "Lead não encontrado." });
        const b = await lerJSON(req);
        if (["novo", "contatado", "fechado"].includes(b.status)) lead.status = b.status;
        saveDB(db);
        return json(res, 200, lead);
      }
      if (mLead && metodo === "DELETE") {
        db.leads = db.leads.filter((l) => l.id !== decodeURIComponent(mLead[1]));
        saveDB(db);
        return json(res, 200, { ok: true });
      }
      if (rota === "/api/admin/config" && metodo === "GET") return json(res, 200, db.config);
      if (rota === "/api/admin/config" && metodo === "PUT") {
        const b = await lerJSON(req);
        for (const campo of ["nome", "whatsapp", "whatsappExibicao", "email", "cidade", "heroTitulo", "heroSubtitulo"]) {
          if (b[campo] !== undefined) db.config[campo] = limparTexto(b[campo], 400);
        }
        db.config.whatsapp = db.config.whatsapp.replace(/\D/g, "");
        saveDB(db);
        return json(res, 200, db.config);
      }
      if (rota === "/api/admin/senha" && metodo === "POST") {
        const b = await lerJSON(req);
        const ok = crypto.timingSafeEqual(Buffer.from(hashSenha(String(b.atual || ""), db.admin.salt), "hex"), Buffer.from(db.admin.hash, "hex"));
        if (!ok) return json(res, 401, { erro: "Senha atual incorreta." });
        if (!b.nova || String(b.nova).length < 8) return json(res, 400, { erro: "A nova senha precisa ter pelo menos 8 caracteres." });
        const salt = crypto.randomBytes(16).toString("hex");
        db.admin = { ...db.admin, salt, hash: hashSenha(String(b.nova), salt) };
        saveDB(db);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { erro: "Rota não encontrada." });
    }

    // ===== arquivos estáticos =====
    if (metodo !== "GET") { res.writeHead(405); return res.end("Método não permitido"); }
    if (rota === "/" ) return servirArquivo(res, path.join(ROOT, "index.html"));
    if (rota === "/admin") return servirArquivo(res, path.join(ROOT, "admin.html"));
    const caminho = path.normalize(path.join(ROOT, rota));
    if (!caminho.startsWith(ROOT) || caminho.includes(`${path.sep}data${path.sep}`) || caminho.endsWith("server.js")) {
      res.writeHead(403); return res.end("Acesso negado");
    }
    return servirArquivo(res, caminho);
  } catch (e) {
    return json(res, 500, { erro: "Erro interno: " + e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Portal Grupo Reis rodando em http://localhost:${PORT}`);
  console.log(`Painel administrativo em http://localhost:${PORT}/admin`);
  if (!db.admin) console.log("Admin ainda não configurado: abra /admin para criar o acesso (primeiro acesso).");
});
