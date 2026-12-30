// Portal Grupo Reis — site público
const app = document.getElementById("app");
let IMOVEIS_ATUAIS = [];
let CONFIG = typeof EMPRESA !== "undefined" ? { ...EMPRESA } : {};
let EU = null;
// Rolagem: imóvel abre como página normal, sempre pelo topo; "Voltar aos
// imóveis" retorna à vitrine na posição em que a pessoa estava.
let hashAtual = location.hash || "#/";
let retornoVitrine = null; // {hash, y} da vitrine/home antes de abrir o imóvel
let scrollParaRestaurar = null;
const favoritos = new Set(JSON.parse(localStorage.getItem("gr_favoritos") || "[]"));
const fmtPreco = (i) => Number(i.preco) > 0 ? Number(i.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) + (i.finalidade === "aluguel" ? " <small>/mês</small>" : "") : "Sob consulta";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const whatsLink = (t) => `https://wa.me/${CONFIG.whatsapp || "558005900466"}?text=${encodeURIComponent(t)}`;
const ROTULO_TIPO = { casa: "Casa", apartamento: "Apartamento", lote: "Lote", loja: "Loja", cobertura: "Cobertura", condominio: "Condomínio", galpao: "Galpão", sitio: "Sítio / chácara", outro: "Outro" };
const fotoDe = (i) => (i.fotos && i.fotos[0]) || i.foto || "assets/hero-casa.jpg";
const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const buscaCombina = (texto, q) => semAcento(q).split(/\s+/).filter(Boolean).every((palavra) => semAcento(texto).includes(palavra));
const precoTexto = (i) => Number(i.preco) > 0
  ? Number(i.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) + (i.finalidade === "aluguel" ? "/mês" : "")
  : "Sob consulta";
function atualizarContadorFavoritos() {
  const link = document.getElementById("linkFavoritos");
  if (link) link.textContent = "♥ Favoritos" + (favoritos.size ? ` (${favoritos.size})` : "");
}
const youtubeId = (u) => (String(u || "").match(/(?:youtube\.com\/(?:watch\?[^#]*\bv=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([\w-]{6,20})/) || [])[1] || "";

document.getElementById("menuBtn").addEventListener("click", () => document.getElementById("menu").classList.toggle("aberto"));
// Atalho ao painel: 5 toques rápidos na logo (ou #painel-gri) levam ao
// /admin (senha continua exigida); sem link visível nas páginas públicas.
// O clique normal NÃO pode navegar de imediato: a logo é <a href="/"> e
// cada clique recarregava a página, zerando o contador antes do 5º toque.
// Por isso seguramos a ida para a home por 700ms; se vierem mais toques,
// eles contam, e no 5º abre o painel sem recarregar no meio.
let toquesLogo = 0, ultimoToqueLogo = 0, timerLogo = null;
document.getElementById("marcaLogo").addEventListener("click", (e) => {
  e.preventDefault();
  const agora = Date.now();
  toquesLogo = agora - ultimoToqueLogo < 2000 ? toquesLogo + 1 : 1;
  ultimoToqueLogo = agora;
  clearTimeout(timerLogo);
  if (toquesLogo >= 5) { toquesLogo = 0; location.href = "/admin"; return; }
  timerLogo = setTimeout(() => {
    toquesLogo = 0;
    if (location.pathname !== "/" || (location.hash && location.hash !== "#/")) location.href = "/";
    else window.scrollTo({ top: 0, behavior: "smooth" });
  }, 700);
});
document.getElementById("menu").addEventListener("click", () => document.getElementById("menu").classList.remove("aberto"));
if (!localStorage.getItem("gr_cookie_ok")) document.getElementById("cookieAviso").style.display = "flex";
document.getElementById("cookieOk").addEventListener("click", () => { localStorage.setItem("gr_cookie_ok", "1"); document.getElementById("cookieAviso").style.display = "none"; });

async function api(rota, opcoes = {}) {
  const r = await fetch(rota, { headers: { "Content-Type": "application/json" }, ...opcoes });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro || "Erro " + r.status);
  return d;
}
async function recarregar() {
  const [imoveis, config, eu] = await Promise.all([api("/api/imoveis"), api("/api/config"), api("/api/eu")]);
  IMOVEIS_ATUAIS = imoveis; CONFIG = { ...CONFIG, ...config }; EU = eu.usuario;
  const link = document.getElementById("linkEntrar");
  link.textContent = EU ? "Olá, " + EU.nome.split(" ")[0] + " (sair)" : "Entrar / Cadastrar";
  link.href = EU ? "#/sair" : "#/entrar";
  atualizarContadorFavoritos();
}

function cardImovel(i, opcoes = {}) {
  const selo = i.exemplo ? "Imóvel de exemplo" : i.status === "vendido" ? "Vendido" : i.status === "alugado" ? "Alugado" : i.finalidade === "venda" ? "À venda" : "Para alugar";
  const detalhes = [i.quartos ? `🛏️ ${esc(i.quartos)} quartos` : "", i.banheiros ? `🚿 ${esc(i.banheiros)} banh.` : "", i.vagas ? `🚗 ${esc(i.vagas)} vagas` : "", i.area ? `📐 ${esc(i.area)} m²` : ""].filter(Boolean).join("");
  return `<article class="card">
    <div class="card-foto"><a href="#/imovel/${encodeURIComponent(i.id)}"><img src="${esc(fotoDe(i))}" alt="${esc(i.titulo)}" loading="lazy"></a>
      <span class="selo ${i.finalidade === "aluguel" && !i.exemplo ? "aluguel" : ""}">${selo}</span>
      <button class="fav ${favoritos.has(i.id) ? "ativo" : ""}" data-fav="${esc(i.id)}" aria-label="Favoritar">${favoritos.has(i.id) ? "♥" : "♡"}</button></div>
    <div class="card-corpo"><div class="card-preco">${fmtPreco(i)}</div>
      <a class="card-titulo" href="#/imovel/${encodeURIComponent(i.id)}">${esc(i.titulo)}</a>
      <div class="card-local">📍 ${esc(i.bairro)} · ${esc(i.cidade)} — ${ROTULO_TIPO[i.tipo] || esc(i.tipo)} · Cód. ${esc(i.id)}</div>
      ${detalhes ? `<div class="card-detalhes">${detalhes}</div>` : ""}</div>
    <a class="btn btn-contorno" href="#/imovel/${encodeURIComponent(i.id)}">Ver detalhes</a>
    ${opcoes.removerFavorito ? `<button class="btn btn-contorno btn-remover-fav" type="button" data-remover-fav="${esc(i.id)}">♥ Remover dos favoritos</button>` : ""}</article>`;
}
function salvarFavoritos() {
  localStorage.setItem("gr_favoritos", JSON.stringify([...favoritos]));
  atualizarContadorFavoritos();
}
function ligarFavoritos() {
  document.querySelectorAll("[data-fav]").forEach((b) => b.addEventListener("click", () => {
    favoritos.has(b.dataset.fav) ? favoritos.delete(b.dataset.fav) : favoritos.add(b.dataset.fav);
    salvarFavoritos();
    b.classList.toggle("ativo", favoritos.has(b.dataset.fav));
    b.textContent = favoritos.has(b.dataset.fav) ? "♥" : "♡";
    if ((location.hash || "").startsWith("#/favoritos")) paginaFavoritos();
  }));
  document.querySelectorAll("[data-remover-fav]").forEach((b) => b.addEventListener("click", () => {
    favoritos.delete(b.dataset.removerFav);
    salvarFavoritos();
    paginaFavoritos();
  }));
}

// Página de favoritos: imóveis salvos no coração, guardados neste navegador.
function paginaFavoritos() {
  // Limpa favoritos de imóveis que saíram da vitrine (vendido continua visível).
  const existentes = new Set(IMOVEIS_ATUAIS.map((i) => i.id));
  let limpou = false;
  for (const id of [...favoritos]) if (!existentes.has(id)) { favoritos.delete(id); limpou = true; }
  if (limpou) salvarFavoritos();
  const lista = IMOVEIS_ATUAIS.filter((i) => favoritos.has(i.id));
  app.innerHTML = `<section class="secao"><h2>Meus <em>favoritos</em></h2>
    <p class="sub">Os imóveis que você marcou com ♥ ficam salvos neste aparelho, para comparar com calma depois.</p>
    ${lista.length
      ? `<p class="resultado-info">${lista.length} ${lista.length === 1 ? "imóvel favorito" : "imóveis favoritos"}</p>
         <div class="grade">${lista.map((i) => cardImovel(i, { removerFavorito: true })).join("")}</div>`
      : `<div class="vazio"><p style="font-size:2rem;margin-bottom:8px">♡</p>
          <p><strong>Nenhum favorito ainda.</strong></p>
          <p>Toque no coração de um imóvel para ele aparecer aqui.</p>
          <p style="margin-top:18px"><a class="btn" href="#/imoveis">Ver imóveis</a></p></div>`}
  </section>`;
  ligarFavoritos();
}
const opcoesCidades = () => [...new Set(IMOVEIS_ATUAIS.map((i) => i.cidade))].sort();

// Busca simples: cidade/bairro/palavra-chave, tipo, comprar/alugar.
function formBusca(finalidade = "venda") {
  return `<form class="busca" id="formBusca">
    <div class="abas">
      <button type="button" class="aba ${finalidade === "venda" ? "ativa" : ""}" data-fin="venda">Comprar</button>
      <button type="button" class="aba ${finalidade === "aluguel" ? "ativa" : ""}" data-fin="aluguel">Alugar</button>
    </div>
    <input type="hidden" name="finalidade" value="${finalidade}">
    <div class="busca-grade">
      <div class="campo"><label>Cidade, bairro ou palavra-chave</label><input name="q" placeholder="Ex.: Buritis, Savassi, Contagem..."></div>
      <div class="campo"><label>Tipo</label><select name="tipo"><option value="">Todos</option>${Object.entries(ROTULO_TIPO).map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}</select></div>
      <button class="btn" type="submit">Buscar 🔍</button>
    </div></form>`;
}
function ligarBusca() {
  const form = document.getElementById("formBusca");
  if (!form) return;
  form.querySelectorAll(".aba").forEach((aba) => aba.addEventListener("click", () => {
    form.querySelectorAll(".aba").forEach((a) => a.classList.remove("ativa"));
    aba.classList.add("ativa"); form.finalidade.value = aba.dataset.fin;
  }));
  form.addEventListener("submit", (e) => { e.preventDefault(); location.hash = "#/imoveis?" + new URLSearchParams(new FormData(form)); });
}

// Carrossel animado do cabeçalho (administrável no painel)
let carrosselTimer = null;
function carrosselHTML() {
  const slides = CONFIG.carrosselAtivo === false ? [] : (CONFIG.carrossel || []);
  if (!slides.length) return `<section class="hero"><h1>${esc(CONFIG.heroTitulo || "")}</h1><p>${esc(CONFIG.heroSubtitulo || "")}</p></section>`;
  return `<section class="carrossel" id="carrossel" aria-label="Destaques">
    <div class="carrossel-trilho">${slides.map((s) => `
      <div class="carrossel-slide" style="background-image:linear-gradient(rgba(11,11,13,.45),rgba(11,11,13,.82)),url('${esc(s.foto)}')">
        <div class="carrossel-texto"><h1>${esc(s.titulo)}</h1><p>${esc(s.texto)}</p>
        <a class="btn" href="${esc(s.link || "#/imoveis")}">Ver mais</a></div>
      </div>`).join("")}</div>
    <button class="carrossel-seta esq" id="carAnt" aria-label="Anterior">‹</button>
    <button class="carrossel-seta dir" id="carProx" aria-label="Próximo">›</button>
    <div class="carrossel-pontos">${slides.map((_, n) => `<button data-slide="${n}" aria-label="Slide ${n + 1}"></button>`).join("")}</div>
    <button class="carrossel-pausa" id="carPausa">Pausar</button>
    <div class="carrossel-progresso"><span id="carBarra"></span></div>
  </section>`;
}
function ligarCarrossel() {
  const el = document.getElementById("carrossel");
  clearInterval(carrosselTimer);
  if (!el) return;
  const trilho = el.querySelector(".carrossel-trilho");
  const pontos = [...el.querySelectorAll("[data-slide]")];
  const total = pontos.length;
  let atual = 0, pausado = false;
  const velocidade = Math.max(2, Number(CONFIG.carrosselVelocidade) || 5) * 1000;
  const mostrar = (n) => {
    atual = (n + total) % total;
    trilho.style.transform = `translateX(-${atual * 100}%)`;
    pontos.forEach((p, i) => p.classList.toggle("ativo", i === atual));
    const barra = document.getElementById("carBarra");
    barra.style.transition = "none"; barra.style.width = "0";
    requestAnimationFrame(() => { barra.style.transition = `width ${velocidade}ms linear`; barra.style.width = pausado ? "0" : "100%"; });
  };
  const rodar = () => { clearInterval(carrosselTimer); if (!pausado && total > 1) carrosselTimer = setInterval(() => mostrar(atual + 1), velocidade); };
  document.getElementById("carAnt").addEventListener("click", () => { mostrar(atual - 1); rodar(); });
  document.getElementById("carProx").addEventListener("click", () => { mostrar(atual + 1); rodar(); });
  pontos.forEach((p) => p.addEventListener("click", () => { mostrar(Number(p.dataset.slide)); rodar(); }));
  document.getElementById("carPausa").addEventListener("click", (e) => { pausado = !pausado; e.target.textContent = pausado ? "Continuar" : "Pausar"; mostrar(atual); rodar(); });
  let inicioX = null;
  el.addEventListener("touchstart", (e) => inicioX = e.touches[0].clientX, { passive: true });
  el.addEventListener("touchend", (e) => { if (inicioX === null) return; const d = e.changedTouches[0].clientX - inicioX; if (Math.abs(d) > 40) { mostrar(atual + (d < 0 ? 1 : -1)); rodar(); } inicioX = null; }, { passive: true });
  mostrar(0); rodar();
}

function paginaHome() {
  const destaques = IMOVEIS_ATUAIS.filter((i) => i.destaque && i.status === "ativo").slice(0, 6);
  app.innerHTML = `${carrosselHTML()}
  <section class="secao" style="padding-top:28px">${formBusca()}</section>
  <section class="secao"><h2>Imóveis em <em>destaque</em></h2>
    <p class="sub">Selecionados pela equipe do Grupo Reis. Cadastre-se gratuitamente para ver fotos, descrição completa e vídeo de cada imóvel.</p>
    <div class="grade">${destaques.map(cardImovel).join("") || "<p>Nenhum imóvel em destaque no momento.</p>"}</div>
    <p style="text-align:center;margin-top:34px"><a class="btn" href="#/imoveis">Ver todos os imóveis</a></p></section>
  <section class="secao"><h2>Nossos <em>serviços</em></h2>
    <p class="sub">Cuidamos do seu imóvel do anúncio à entrega das chaves.</p>
    <div class="servicos">
      <div class="servico"><div class="icone">🔑</div><h3>Administração de aluguéis</h3><p>Anúncio, seleção de inquilinos, contrato, cobrança e repasse organizados. Sem fiador, com as condições de garantia apresentadas no atendimento e definidas em contrato.</p><a href="#/servicos">Saiba mais →</a></div>
      <div class="servico"><div class="icone">🏡</div><h3>Venda de imóveis e lotes</h3><p>Avaliação, divulgação e negociação de casas, apartamentos, lojas e lotes em Belo Horizonte e região.</p><a href="#/imoveis?finalidade=venda">Ver imóveis à venda →</a></div>
      <div class="servico"><div class="icone">📣</div><h3>Anuncie no portal</h3><p>Corretores e imobiliárias publicam seus imóveis por apenas R$ ${Number(CONFIG.taxaPublicacao || 9.9).toFixed(2).replace(".", ",")} por anúncio, via Pix.</p><a href="#/anuncie">Anunciar agora →</a></div>
    </div></section>`;
  ligarCarrossel(); ligarBusca(); ligarFavoritos();
}

function paginaImoveis(params) {
  const f = { finalidade: params.get("finalidade") || "", q: params.get("q") || "", tipo: params.get("tipo") || "", ordem: params.get("ordem") || "recentes" };
  let lista = IMOVEIS_ATUAIS.filter((i) => (!f.finalidade || i.finalidade === f.finalidade) && (!f.tipo || i.tipo === f.tipo) &&
    (!f.q || buscaCombina(`${i.titulo} ${i.bairro} ${i.cidade} ${i.tipo} ${ROTULO_TIPO[i.tipo] || ""} ${i.id}`, f.q)));
  if (f.ordem === "menor") lista.sort((a, b) => a.preco - b.preco);
  if (f.ordem === "maior") lista.sort((a, b) => b.preco - a.preco);
  const sel = (v, a) => v === a ? "selected" : "";
  app.innerHTML = `<section class="secao">
    <h2>Imóveis <em>${f.finalidade === "aluguel" ? "para alugar" : f.finalidade === "venda" ? "à venda" : "disponíveis"}</em></h2>
    <p class="sub">Belo Horizonte e região metropolitana. Não achou? Chama no WhatsApp que procuramos para você.</p>
    <form class="filtros" id="formFiltros"><div class="filtros-grade">
      <div class="campo"><label>Buscar</label><input name="q" value="${esc(params.get("q") || "")}" placeholder="Cidade, bairro, palavra-chave..."></div>
      <div class="campo"><label>Finalidade</label><select name="finalidade">
        <option value="" ${sel("", f.finalidade)}>Comprar e alugar</option>
        <option value="venda" ${sel("venda", f.finalidade)}>Comprar</option>
        <option value="aluguel" ${sel("aluguel", f.finalidade)}>Alugar</option></select></div>
      <div class="campo"><label>Tipo</label><select name="tipo"><option value="" ${sel("", f.tipo)}>Todos</option>
        ${Object.entries(ROTULO_TIPO).map(([v, r]) => `<option value="${v}" ${sel(v, f.tipo)}>${r}</option>`).join("")}</select></div>
      <div class="campo"><label>Ordenar</label><select name="ordem">
        <option value="recentes" ${sel("recentes", f.ordem)}>Mais recentes</option>
        <option value="menor" ${sel("menor", f.ordem)}>Menor preço</option>
        <option value="maior" ${sel("maior", f.ordem)}>Maior preço</option></select></div>
      <div class="campo" style="align-self:end"><button class="btn" type="submit" style="width:100%">Buscar</button></div>
    </div></form>
    <p class="resultado-info">${lista.length} ${lista.length === 1 ? "imóvel encontrado" : "imóveis encontrados"}</p>
    ${lista.length ? `<div class="grade">${lista.map(cardImovel).join("")}</div>` : `<div class="vazio"><p>Nenhum imóvel nessa busca.</p><p><a href="#/imoveis">Limpar</a> ou <a target="_blank" rel="noopener" href="${whatsLink("Olá! Procuro um imóvel e não achei no portal. Podem me ajudar?")}">pedir ajuda no WhatsApp</a>.</p></div>`}
  </section>`;
  document.getElementById("formFiltros").addEventListener("submit", (e) => { e.preventDefault(); location.hash = "#/imoveis?" + new URLSearchParams(new FormData(e.target)); });
  ligarFavoritos();
}

async function paginaDetalhe(id, params) {
  let i;
  try { i = await api("/api/imoveis/" + encodeURIComponent(id)); }
  catch { app.innerHTML = `<section class="secao"><div class="vazio">Imóvel não encontrado. <a href="#/imoveis">Ver todos</a></div></section>`; return; }
  document.title = `${i.titulo} — Grupo Reis Imobiliário`;
  const msg = `Olá! Tenho interesse no imóvel ${i.id} — ${i.titulo} (${i.bairro}, ${i.cidade}). Pode me passar mais informações?`;
  const vid = youtubeId(i.videoYoutube);
  const vidVisita = youtubeId(i.videoVisitaVirtual);
  const abaInicial = params && params.get("aba") === "visita" ? "visita" : "detalhes";
  const parecidos = IMOVEIS_ATUAIS.filter((x) => x.id !== i.id && x.finalidade === i.finalidade && x.status === "ativo").slice(0, 3);
  const visitaHTML = i.visitaVirtualBloqueada
    ? `<div class="parede visita-travada"><h3>🔒 Visita virtual liberada após o cadastro</h3>
        <p>Faça o cadastro gratuito e assista ao vídeo completo deste imóvel, cômodo por cômodo, aqui mesmo na página.</p>
        <a class="btn" href="#/entrar" data-retorno-visita="${esc(i.id)}">Cadastrar grátis e assistir</a></div>`
    : vidVisita
      ? `<p>Vídeo completo do imóvel, cômodo por cômodo. Clique para iniciar a visita virtual sem sair desta página.</p>
        <div class="visita-capa" id="visitaCapa" style="background-image:linear-gradient(rgba(11,11,13,.45),rgba(11,11,13,.78)),url('${esc(fotoDe(i))}')">
          <button class="btn" id="btnIniciarVisita" type="button">▶ Iniciar visita virtual</button></div>
        <div id="visitaPlayer"></div>`
      : `<div class="parede"><h3>Visita virtual em preparação</h3>
        <p>Estamos preparando o vídeo completo deste imóvel. Enquanto isso, chame no WhatsApp que mostramos tudo para você.</p>
        <a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink(msg)}">💬 WhatsApp ${esc(CONFIG.whatsappExibicao || "")}</a></div>`;
  app.innerHTML = `<section class="secao">
    <a class="voltar" href="#/imoveis" id="btnVoltarImoveis">← Voltar aos imóveis</a>
    <div class="detalhe"><div class="detalhe-texto">
      <div class="detalhe-foto"><img id="fotoPrincipal" src="${esc(fotoDe(i))}" alt="${esc(i.titulo)}"></div>
      <div class="miniaturas">${(i.fotos || []).map((f) => `<img src="${esc(f)}" data-foto="${esc(f)}" alt="Foto do imóvel">`).join("")}
      ${i.bloqueado ? `<a class="miniatura-bloqueada" href="#/entrar">🔒 +${Math.max(0, (i.totalFotos || 0) - (i.fotos || []).length)} fotos<br><small>cadastre-se grátis</small></a>` : ""}</div>
      <h2 style="margin-top:24px">${esc(i.titulo)} ${i.exemplo ? '<span class="selo" style="position:static">Imóvel de exemplo</span>' : ""}</h2>
      <p>📍 ${esc(i.bairro)} · ${esc(i.cidade)}${i.endereco ? " — " + esc(i.endereco) : ""} · ${ROTULO_TIPO[i.tipo] || esc(i.tipo)} · Código ${esc(i.id)}</p>
      <div class="abas abas-imovel" id="abasImovel" role="tablist">
        <button type="button" class="aba ${abaInicial === "detalhes" ? "ativa" : ""}" data-aba="detalhes" role="tab">Detalhes</button>
        <button type="button" class="aba ${abaInicial === "visita" ? "ativa" : ""}" data-aba="visita" role="tab">Visita virtual${i.visitaVirtualBloqueada ? " 🔒" : ""}</button>
      </div>
      <div id="painelDetalhes" ${abaInicial === "visita" ? "hidden" : ""}>
      ${i.bloqueado ? `<div class="parede"><h3>🔒 Cadastre-se gratuitamente para ver tudo</h3>
        <p>Todas as fotos, descrição completa, características, endereço, o vídeo e a visita virtual deste imóvel são liberados após o cadastro gratuito.</p>
        <a class="btn" href="#/entrar" data-retorno-visita="${esc(i.id)}">Cadastrar grátis</a></div>` : `
      <div class="caracteristicas">
        ${i.quartos ? `<div class="caracteristica"><strong>${esc(i.quartos)}</strong><span>Quartos</span></div>` : ""}
        ${i.banheiros ? `<div class="caracteristica"><strong>${esc(i.banheiros)}</strong><span>Banheiros</span></div>` : ""}
        ${i.vagas ? `<div class="caracteristica"><strong>${esc(i.vagas)}</strong><span>Vagas</span></div>` : ""}
        ${i.area ? `<div class="caracteristica"><strong>${esc(i.area)} m²</strong><span>Área</span></div>` : ""}
      </div>`}
      <p>${esc(i.descricao)}</p>
      ${vid ? `<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/${vid}" title="Vídeo do imóvel" allowfullscreen loading="lazy"></iframe></div>` : ""}
      ${i.finalidade === "aluguel" ? "<p>Trabalhamos <strong>sem fiador</strong>, com análise rápida; as condições de garantia são apresentadas no atendimento e definidas em contrato.</p>" : ""}
      </div>
      <div id="painelVisita" ${abaInicial === "detalhes" ? "hidden" : ""}>${visitaHTML}</div>
    </div>
    <aside class="detalhe-info"><div class="card-preco">${fmtPreco(i)}</div>
      <p style="color:var(--texto-suave)">${i.finalidade === "venda" ? "À venda" : "Para alugar"} · ${esc(i.bairro)}, ${esc(i.cidade)}</p>
      <a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink(msg)}">💬 Tenho interesse — WhatsApp</a>
      <a class="btn btn-contorno" href="#/contato?imovel=${encodeURIComponent(i.id + " — " + i.titulo)}">Enviar mensagem pelo site</a>
      <a class="btn btn-contorno" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Olha este imóvel no Portal Grupo Reis: ${i.titulo} — ${i.bairro}, ${i.cidade} · ${precoTexto(i)}\n${location.origin}/imovel/${encodeURIComponent(i.id)}`)}">↗ Compartilhar no WhatsApp</a>
      <button class="btn btn-contorno" type="button" id="btnCopiarLink">Copiar link do imóvel</button>
      <p style="color:var(--texto-suave);font-size:.88rem;margin-top:16px">Seg a sex 8h–18h, sáb 8h–12h.<br>${esc(CONFIG.whatsappExibicao || "")} · ${esc(CONFIG.email || "")}</p>
    </aside></div>
    ${parecidos.length ? `<h2 style="margin-top:56px">Você também pode <em>gostar</em></h2><div class="grade" style="margin-top:24px">${parecidos.map(cardImovel).join("")}</div>` : ""}
  </section>`;
  app.querySelectorAll("[data-foto]").forEach((img) => img.addEventListener("click", () => document.getElementById("fotoPrincipal").src = img.dataset.foto));
  // Cadastro a partir da visita travada volta direto para a visita liberada.
  app.querySelectorAll("[data-retorno-visita]").forEach((a) => a.addEventListener("click", () => sessionStorage.setItem("gr_retorno_visita", a.dataset.retornoVisita)));
  const abas = document.getElementById("abasImovel");
  const trocarAba = (nome, fixar) => {
    abas.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === nome));
    document.getElementById("painelDetalhes").hidden = nome !== "detalhes";
    document.getElementById("painelVisita").hidden = nome !== "visita";
    if (fixar) abas.scrollIntoView({ block: "start" });
  };
  abas.querySelectorAll("[data-aba]").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba, true)));
  const btnVisita = document.getElementById("btnIniciarVisita");
  if (btnVisita) btnVisita.addEventListener("click", () => {
    document.getElementById("visitaCapa").hidden = true;
    document.getElementById("visitaPlayer").innerHTML = `<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/${vidVisita}?autoplay=1" title="Visita virtual do imóvel" allowfullscreen allow="autoplay; encrypted-media"></iframe></div>`;
  });
  document.getElementById("btnCopiarLink").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/imovel/${encodeURIComponent(i.id)}`);
      e.target.textContent = "Link copiado ✅";
    } catch { e.target.textContent = `${location.origin}/imovel/${i.id}`; }
  });
  document.getElementById("btnVoltarImoveis").addEventListener("click", (e) => {
    if (!retornoVitrine) return; // sem origem conhecida, segue o link para a vitrine
    e.preventDefault();
    scrollParaRestaurar = retornoVitrine.y;
    if (location.hash === retornoVitrine.hash) { rotear(); }
    else location.hash = retornoVitrine.hash;
  });
  // Página normal, rolagem única: abre sempre pelo topo (foto principal),
  // exceto voltando do cadastro, que cai direto na visita liberada.
  if (abaInicial === "visita") abas.scrollIntoView({ block: "start" });
  else window.scrollTo(0, 0);
  ligarFavoritos();
}

function paginaServicos() {
  app.innerHTML = `<section class="secao"><h2>Nossos <em>serviços</em></h2>
    <p class="sub">O Grupo Reis Imobiliário nasceu em 2026 em Belo Horizonte para cuidar do seu patrimônio com proximidade, transparência e tecnologia.</p>
    <div class="servicos">
      <div class="servico"><div class="icone">🔑</div><h3>Administração de aluguéis</h3><p>Anunciamos seu imóvel, selecionamos inquilinos, cuidamos do contrato, da cobrança e do repasse. Sem fiador; garantia definida em contrato conforme a análise.</p><a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero administrar meu imóvel com o Grupo Reis.")}">Quero administrar meu imóvel</a></div>
      <div class="servico"><div class="icone">🏡</div><h3>Venda de imóveis e lotes</h3><p>Avaliação de mercado, fotos, divulgação no portal e nas redes, negociação e acompanhamento até a escritura.</p><a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero vender meu imóvel/lote com o Grupo Reis.")}">Quero vender</a></div>
      <div class="servico"><div class="icone">🏢</div><h3>Aluguel residencial e comercial</h3><p>Casas, apartamentos e lojas para morar ou empreender, com análise rápida e contrato claro.</p><a class="btn btn-contorno" href="#/imoveis?finalidade=aluguel">Ver imóveis para alugar</a></div>
      <div class="servico"><div class="icone">📣</div><h3>Portal para corretores e imobiliárias</h3><p>Publique seus imóveis no portal por R$ ${Number(CONFIG.taxaPublicacao || 9.9).toFixed(2).replace(".", ",")} por anúncio, via Pix, com moderação da nossa equipe.</p><a class="btn btn-contorno" href="#/anuncie">Anunciar no portal</a></div>
      <div class="servico"><div class="icone">📊</div><h3>Gestão para imobiliárias</h3><p>Ajudamos outras imobiliárias a organizar contratos, cobranças e repasses com sistema próprio. Peça uma demonstração de 15 minutos.</p><a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero uma demonstração do sistema de gestão para imobiliárias.")}">Pedir demonstração</a></div>
    </div></section>`;
}

function paginaCasaPropria() {
  const vid = youtubeId(CONFIG.casaPropriaVideo);
  const vidVisita = youtubeId(CONFIG.casaPropriaVisitaVirtualVideo);
  app.innerHTML = `<section class="secao"><h2>${esc(CONFIG.casaPropriaTitulo || "Projeto Casa Própria")}</h2>
    <p class="sub">${esc(CONFIG.casaPropriaTexto || "")}</p>
    <p><button class="btn btn-contorno" type="button" id="btnVisitaCasaModelo">🏠 Visita virtual da casa modelo</button></p>
    ${vid ? `<div class="video-embed" style="max-width:820px"><iframe src="https://www.youtube-nocookie.com/embed/${vid}" title="Vídeo do Projeto Casa Própria" allowfullscreen loading="lazy"></iframe></div>` : ""}
    <div id="visitaVirtualCasa" class="visita-casa">
      <h3 style="margin:32px 0 10px">Visita virtual — casa modelo em 3D</h3>
      <p class="sub">${esc(CONFIG.casaPropriaVisitaVirtualTexto || "Conheça a casa modelo em 3D: a estrutura e como ela fica por dentro.")}</p>
      ${vidVisita
        ? `<div class="video-embed" style="max-width:820px"><iframe src="https://www.youtube-nocookie.com/embed/${vidVisita}" title="Visita virtual da casa modelo em 3D" allowfullscreen loading="lazy"></iframe></div>`
        : `<div class="parede" style="max-width:820px"><h3>Visita virtual em preparação</h3>
            <p>Estamos preparando o vídeo em 3D da casa modelo, mostrando a estrutura e o interior. Enquanto isso, chame no WhatsApp para conhecer o projeto.</p>
            <a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero conhecer o Projeto Casa Própria e a casa modelo.")}">💬 WhatsApp ${esc(CONFIG.whatsappExibicao || "0800 590 0466")}</a></div>`}
      <p style="color:var(--texto-suave);font-size:.9rem">A visita virtual é ilustrativa e não promete valor de entrada, contemplação nem prazo de entrega. As condições completas são apresentadas e confirmadas por escrito antes de qualquer assinatura.</p>
    </div>
    <div class="contato-grade" style="margin-top:32px">
      <form class="formulario" id="formCasaPropria">
        <h3 style="margin-bottom:16px">Quero saber como funciona</h3>
        <div class="campo"><label>Seu nome *</label><input name="nome" required></div>
        <div class="campo"><label>WhatsApp *</label><input name="telefone" required placeholder="(31) 99999-9999"></div>
        <div class="campo"><label>E-mail</label><input name="email" type="email"></div>
        <div class="campo"><label>Mensagem</label><textarea name="mensagem" rows="3"></textarea></div>
        <input type="hidden" name="interesse" value="Projeto Casa Própria">
        <button class="btn" type="submit" style="width:100%">Enviar</button>
        <p id="cpOk" style="display:none;color:var(--verde);font-weight:700;margin-top:14px">✅ Recebido! Retornaremos em breve.</p>
        <p id="cpErro" style="display:none;color:#ff5a6e;font-weight:700;margin-top:14px"></p>
      </form>
      <aside class="contato-info"><p><strong>Prefere conversar agora?</strong></p>
        <p><a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero saber como funciona o Projeto Casa Própria.")}">💬 WhatsApp ${esc(CONFIG.whatsappExibicao || "")}</a></p>
        <p>As condições completas são apresentadas e confirmadas por escrito antes de qualquer assinatura.</p></aside>
    </div></section>`;
  document.getElementById("btnVisitaCasaModelo").addEventListener("click", () =>
    document.getElementById("visitaVirtualCasa").scrollIntoView({ block: "start" }));
  document.getElementById("formCasaPropria").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await api("/api/leads", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      document.getElementById("cpOk").style.display = "block"; e.target.reset();
    } catch (err) { const el = document.getElementById("cpErro"); el.textContent = err.message; el.style.display = "block"; }
  });
}

function paginaEntrar() {
  app.innerHTML = `<section class="secao"><h2>Entrar / <em>cadastrar grátis</em></h2>
    <p class="sub">Com cadastro gratuito você vê todas as fotos, descrição completa, características, endereço e vídeo dos imóveis. Corretores e imobiliárias também podem anunciar.</p>
    <div class="contato-grade">
      <form class="formulario" id="formCadastro"><h3 style="margin-bottom:16px">Criar conta grátis</h3>
        <div class="campo"><label>Nome *</label><input name="nome" required></div>
        <div class="campo"><label>E-mail *</label><input name="email" type="email" required></div>
        <div class="campo"><label>WhatsApp</label><input name="telefone" placeholder="(31) 99999-9999"></div>
        <div class="campo"><label>Você é</label><select name="tipo" id="tipoCadastro">
          <option value="cliente">Cliente (quero ver imóveis)</option>
          <option value="corretor">Corretor(a)</option>
          <option value="imobiliaria">Imobiliária</option>
          <option value="anunciante">Proprietário / anunciante</option></select></div>
        <div id="camposAnunciante" style="display:none">
          <div class="campo"><label>CRECI (obrigatório p/ corretor/imobiliária)</label><input name="creci" placeholder="Ex.: MG 123456"></div>
          <div class="campo"><label>Empresa (imobiliária)</label><input name="empresa"></div>
          <div class="campo"><label>CPF (corretor) ou CNPJ (imobiliária) *</label><input name="cpfCnpj" inputmode="numeric" placeholder="Só números — usado na cobrança da taxa de publicação"></div>
        </div>
        <div class="campo"><label>Senha (mín. 8 caracteres) *</label><input name="senha" type="password" required autocomplete="new-password"></div>
        <button class="btn" type="submit" style="width:100%">Cadastrar grátis</button>
        <p class="erro" id="cadErro"></p></form>
      <form class="formulario" id="formLoginUsuario"><h3 style="margin-bottom:16px">Já tenho conta</h3>
        <div class="campo"><label>E-mail</label><input name="email" type="email" required></div>
        <div class="campo"><label>Senha</label><input name="senha" type="password" required autocomplete="current-password"></div>
        <button class="btn btn-contorno" type="submit" style="width:100%">Entrar</button>
        <p class="erro" id="loginErro"></p>
        <p style="margin-top:14px"><a href="#" id="linkEsqueciSenha">Esqueci minha senha</a></p>
        <div id="caixaRecuperar" style="display:none;margin-top:16px">
          <div class="campo"><label>E-mail do cadastro</label><input id="emailRecuperar" type="email" placeholder="seu@email.com"></div>
          <button class="btn btn-contorno" type="button" id="btnRecuperarSenha" style="width:100%">Enviar link p/ redefinir a senha</button>
          <p id="recuperarOk" style="display:none;color:var(--verde);font-weight:700;margin-top:14px"></p>
          <p class="erro" id="recuperarErro"></p>
        </div></form>
    </div></section>`;
  const tipo = document.getElementById("tipoCadastro");
  tipo.addEventListener("change", () => document.getElementById("camposAnunciante").style.display = ["corretor", "imobiliaria"].includes(tipo.value) ? "block" : "none");
  document.getElementById("formCadastro").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { const d = await api("/api/cadastro", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      await recarregar();
      const retorno = sessionStorage.getItem("gr_retorno_visita"); sessionStorage.removeItem("gr_retorno_visita");
      location.hash = retorno ? `#/imovel/${encodeURIComponent(retorno)}?aba=visita` : d.usuario.tipo === "cliente" ? "#/imoveis" : "#/anuncie"; rotear();
    } catch (err) { document.getElementById("cadErro").textContent = err.message; }
  });
  document.getElementById("linkEsqueciSenha").addEventListener("click", (e) => {
    e.preventDefault();
    const caixa = document.getElementById("caixaRecuperar");
    caixa.style.display = caixa.style.display === "none" ? "block" : "none";
    const emailLogin = document.querySelector("#formLoginUsuario [name=email]").value;
    if (emailLogin) document.getElementById("emailRecuperar").value = emailLogin;
    document.getElementById("emailRecuperar").focus();
  });
  document.getElementById("btnRecuperarSenha").addEventListener("click", async () => {
    const ok = document.getElementById("recuperarOk"), erro = document.getElementById("recuperarErro");
    ok.style.display = "none"; erro.textContent = "";
    try {
      const d = await api("/api/recuperar-senha", { method: "POST",
        body: JSON.stringify({ email: document.getElementById("emailRecuperar").value }) });
      ok.textContent = "✅ " + d.mensagem;
      ok.style.display = "block";
    } catch (err) { erro.textContent = err.message; }
  });
  document.getElementById("formLoginUsuario").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await api("/api/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      await recarregar();
      const retorno = sessionStorage.getItem("gr_retorno_visita"); sessionStorage.removeItem("gr_retorno_visita");
      location.hash = retorno ? `#/imovel/${encodeURIComponent(retorno)}?aba=visita` : "#/imoveis"; rotear();
    } catch (err) { document.getElementById("loginErro").textContent = err.message; }
  });
}

function paginaRedefinirSenha(params) {
  const token = params.get("token") || "";
  app.innerHTML = `<section class="secao"><h2>Redefinir <em>senha</em></h2>
    <p class="sub">Escolha uma nova senha para a sua conta no Portal Grupo Reis.</p>
    ${token ? `<form class="formulario" id="formRedefinirSenha" style="max-width:480px">
        <div class="campo"><label>Nova senha (mín. 8 caracteres) *</label><input name="senha" type="password" required autocomplete="new-password"></div>
        <div class="campo"><label>Repita a nova senha *</label><input name="confirmacao" type="password" required autocomplete="new-password"></div>
        <button class="btn" type="submit" style="width:100%">Salvar nova senha</button>
        <p id="redefinirOk" style="display:none;color:var(--verde);font-weight:700;margin-top:14px"></p>
        <p class="erro" id="redefinirErro"></p></form>`
      : `<div class="vazio"><p>Este link está incompleto.</p>
          <p style="margin-top:14px"><a class="btn" href="#/entrar">Pedir um novo link</a></p></div>`}
  </section>`;
  const form = document.getElementById("formRedefinirSenha");
  if (!form) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(form));
    const ok = document.getElementById("redefinirOk"), erro = document.getElementById("redefinirErro");
    ok.style.display = "none"; erro.textContent = "";
    if (dados.senha !== dados.confirmacao) { erro.textContent = "As senhas não conferem. Digite a mesma senha nos dois campos."; return; }
    try {
      const d = await api("/api/redefinir-senha", { method: "POST", body: JSON.stringify({ token, senha: dados.senha }) });
      form.querySelectorAll("input,button").forEach((el) => el.disabled = true);
      ok.innerHTML = `✅ ${esc(d.mensagem)} <a href="#/entrar">Entrar agora</a>`;
      ok.style.display = "block";
    } catch (err) { erro.textContent = err.message; }
  });
}

async function paginaAnuncie() {
  const taxa = Number(CONFIG.taxaPublicacao || 9.9).toFixed(2).replace(".", ",");
  if (!EU || EU.tipo === "cliente") {
    app.innerHTML = `<section class="secao"><h2>Anuncie seu <em>imóvel</em></h2>
      <p class="sub">Corretores e imobiliárias publicam no Portal Grupo Reis por <strong>R$ ${taxa} por anúncio</strong>, via Pix; proprietário/anunciante publica sem a taxa. O anúncio entra na vitrine após a confirmação do pagamento (quando houver) e a moderação da nossa equipe.</p>
      <div class="servicos">
        <div class="servico"><div class="icone">1️⃣</div><h3>Cadastre-se</h3><p>Crie sua conta gratuita como corretor ou imobiliária, com CRECI e empresa.</p></div>
        <div class="servico"><div class="icone">2️⃣</div><h3>Publique e pague R$ ${taxa}</h3><p>Preencha o imóvel e pague a taxa via Pix. ${CONFIG.pixChave ? "Chave Pix: <strong>" + esc(CONFIG.pixChave) + "</strong>" : "A chave Pix é informada no WhatsApp " + esc(CONFIG.whatsappExibicao || "") + "."}</p></div>
        <div class="servico"><div class="icone">3️⃣</div><h3>Moderação e vitrine</h3><p>Confirmado o pagamento, nossa equipe modera e o anúncio vai para a vitrine.</p></div>
      </div>
      <p style="margin-top:32px"><a class="btn" href="#/entrar">Cadastrar para anunciar</a></p></section>`;
    return;
  }
  const meus = await api("/api/anunciante/imoveis").catch(() => []);
  const meusPagamentos = await api("/api/anunciante/pagamentos").catch(() => []);
  app.innerHTML = `<section class="secao"><h2>Anuncie seu <em>imóvel</em></h2>
    <p class="sub">Olá, ${esc(EU.nome)}. ${EU.tipo === "anunciante" ? "Como proprietário/anunciante, você publica sem a taxa de publicação." : `Taxa de publicação: <strong>R$ ${taxa}</strong> via Pix por anúncio${EU.isento ? " — sua conta é isenta 🎉" : ""}.`} Após o pagamento confirmado (quando houver) e a moderação, o anúncio vai para a vitrine.</p>
    <div class="contato-grade">
      <form class="formulario" id="formAnuncio">
        <div class="campo"><label>Título *</label><input name="titulo" required placeholder="Ex.: Casa 3 quartos no Buritis"></div>
        <div class="duas">
          <div class="campo"><label>Finalidade</label><select name="finalidade"><option value="venda">Venda</option><option value="aluguel">Aluguel</option></select></div>
          <div class="campo"><label>Tipo</label><select name="tipo">${Object.entries(ROTULO_TIPO).map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}</select></div>
        </div>
        <div class="duas">
          <div class="campo"><label>Preço (R$)</label><input name="preco" type="number" min="0" step="any"></div>
          <div class="campo"><label>Cidade</label><input name="cidade" value="Belo Horizonte"></div>
        </div>
        <div class="duas">
          <div class="campo"><label>Bairro</label><input name="bairro"></div>
          <div class="campo"><label>Endereço (só cadastrados veem)</label><input name="endereco"></div>
        </div>
        <div class="duas">
          <div class="campo"><label>Quartos</label><input name="quartos" type="number" min="0" value="0"></div>
          <div class="campo"><label>Banheiros</label><input name="banheiros" type="number" min="0" value="0"></div>
        </div>
        <div class="duas">
          <div class="campo"><label>Vagas</label><input name="vagas" type="number" min="0" value="0"></div>
          <div class="campo"><label>Área (m²)</label><input name="area" type="number" min="0" step="any" value="0"></div>
        </div>
        <div class="campo"><label>Fotos — URLs, uma por linha</label><textarea name="fotos" rows="3" placeholder="https://..."></textarea>
          <input type="file" id="arquivoAnuncio" accept="image/png,image/jpeg,image/webp" style="margin-top:8px"></div>
        <div class="campo"><label>Vídeo curto do YouTube (link)</label><input name="videoYoutube" placeholder="https://www.youtube.com/watch?v=..."></div>
        <div class="campo"><label>Visita virtual — vídeo longo/profissional (link, só cadastrados veem)</label><input name="videoVisitaVirtual" placeholder="https://www.youtube.com/watch?v=..."></div>
        <div class="campo"><label>Descrição</label><textarea name="descricao" rows="4"></textarea></div>
        <button class="btn" type="submit" style="width:100%">Enviar anúncio</button>
        <p id="anuncioOk" style="display:none;color:var(--verde);font-weight:700;margin-top:14px"></p>
        <p class="erro" id="anuncioErro"></p>
      </form>
      <aside class="contato-info"><h3 style="margin-bottom:14px">Meus anúncios</h3>
        ${meus.length ? meus.map((i) => {
          const pag = meusPagamentos.find((p) => p.imovelId === i.id);
          let extra = "";
          if (pag && pag.metodo === "asaas_pix" && pag.status === "aguardando" && pag.pixPayload) {
            extra = `<br>${pag.pixQrCodeImage ? `<img alt="QR Code Pix da taxa de publicação" src="data:image/png;base64,${esc(pag.pixQrCodeImage)}" style="width:180px;height:180px;margin-top:8px">` : ""}
              <br><small>Pix copia e cola (R$ ${taxa})${pag.expiraEm ? " · válido até " + new Date(pag.expiraEm).toLocaleString("pt-BR") : ""}:</small>
              <input readonly value="${esc(pag.pixPayload)}" style="width:100%;margin-top:4px" onclick="this.select()">
              <br><button class="btn btn-contorno" data-copiar-pix="${esc(pag.pixPayload)}" style="margin-top:6px">Copiar código Pix</button>
              <button class="btn btn-contorno" data-verificar="${esc(pag.id)}" style="margin-top:6px">Já paguei — verificar pagamento</button>
              <br><small>Pagou? A confirmação é automática e o anúncio vai p/ moderação.</small>`;
          } else if (pag && pag.metodo === "asaas_pix" && ["expirado", "recusado"].includes(pag.status)) {
            extra = `<br><small>A cobrança venceu sem pagamento.</small><br><button class="btn btn-contorno" data-reemitir="${esc(pag.id)}" style="margin-top:6px">Gerar nova cobrança Pix</button>`;
          } else if (pag && pag.erroCobranca) {
            extra = `<br><small>${esc(pag.erroCobranca)}</small>
              ${EU.temCpfCnpj ? "" : `<br><input data-cpf-cnpj placeholder="CPF ou CNPJ (só números)" inputmode="numeric" style="margin-top:6px">`}
              <br><button class="btn btn-contorno" data-reemitir="${esc(pag.id)}" style="margin-top:6px">Gerar cobrança Pix</button>`;
          } else if (pag && pag.status === "confirmado") {
            extra = "<br><small>✅ Pagamento confirmado — anúncio na moderação.</small>";
          } else if (pag && ["aguardando", "recusado"].includes(pag.status)) {
            extra = `<br><button class="btn btn-contorno" data-comprovante="${esc(pag.id)}" style="margin-top:6px">Já paguei — informar comprovante</button>`;
          } else if (pag && pag.status === "comprovante_enviado") {
            extra = "<br><small>Comprovante informado — aguardando conferência da equipe.</small>";
          }
          return `<p><strong>${esc(i.titulo)}</strong><br><small>${esc(i.id)} · status: ${esc(i.status)}${pag ? ` · pagamento: ${esc(pag.status)}` : ""}</small>${extra}</p>`;
        }).join("") : "<p>Nenhum anúncio ainda.</p>"}
        ${CONFIG.cobrancaAutomatica ? `<p style="margin-top:16px">A taxa é cobrada por Pix automático: pagou, confirma sozinho e o anúncio vai p/ moderação — sem enviar comprovante.</p>` : `<p style="margin-top:16px">${esc(CONFIG.pixInstrucoes || "")}</p>${CONFIG.pixChave ? `<p>Chave Pix: <strong>${esc(CONFIG.pixChave)}</strong></p>` : ""}`}
      </aside>
    </div></section>`;
  document.querySelectorAll("[data-comprovante]").forEach((b) => b.addEventListener("click", async () => {
    try {
      await api(`/api/anunciante/pagamentos/${encodeURIComponent(b.dataset.comprovante)}/comprovante`, { method: "POST", body: JSON.stringify({ nota: "Comprovante enviado pelo WhatsApp" }) });
      paginaAnuncie();
    } catch (err) { document.getElementById("anuncioErro").textContent = err.message; }
  }));
  document.querySelectorAll("[data-copiar-pix]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copiarPix); b.textContent = "Código copiado ✅"; }
    catch { /* sem permissão de área de transferência: o campo acima seleciona no toque */ }
  }));
  document.querySelectorAll("[data-verificar]").forEach((b) => b.addEventListener("click", async () => {
    try {
      const pag = await api(`/api/anunciante/pagamentos/${encodeURIComponent(b.dataset.verificar)}/verificar`, { method: "POST" });
      if (pag.status !== "confirmado") alert("Ainda não consta o pagamento. Se você acabou de pagar, aguarde alguns instantes e verifique de novo.");
      paginaAnuncie();
    } catch (err) { document.getElementById("anuncioErro").textContent = err.message; }
  }));
  document.querySelectorAll("[data-reemitir]").forEach((b) => b.addEventListener("click", async () => {
    try {
      const campoCpf = b.closest("p")?.querySelector("[data-cpf-cnpj]");
      await api(`/api/anunciante/pagamentos/${encodeURIComponent(b.dataset.reemitir)}/reemitir`,
        { method: "POST", body: JSON.stringify(campoCpf?.value ? { cpfCnpj: campoCpf.value } : {}) });
      await recarregar();
      paginaAnuncie();
    } catch (err) { document.getElementById("anuncioErro").textContent = err.message; }
  }));
  document.getElementById("arquivoAnuncio").addEventListener("change", (e) => {
    const arq = e.target.files[0]; if (!arq) return;
    const leitor = new FileReader();
    leitor.onload = async () => {
      try { const r = await api("/api/upload", { method: "POST", body: JSON.stringify({ dadosBase64: leitor.result }) });
        const campo = document.querySelector("[name=fotos]"); campo.value = (campo.value ? campo.value + "\n" : "") + r.url;
      } catch (err) { document.getElementById("anuncioErro").textContent = err.message; }
    };
    leitor.readAsDataURL(arq);
  });
  document.getElementById("formAnuncio").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.target));
    dados.fotos = String(dados.fotos || "").split(/\r?\n/).filter(Boolean);
    try { const r = await api("/api/anunciante/imoveis", { method: "POST", body: JSON.stringify(dados) });
      e.target.reset();
      if (r.pagamento?.metodo === "asaas_pix") {
        // Recarrega a página: o QR/copia-e-cola aparece em "Meus anúncios".
        await paginaAnuncie();
        alert(r.pagamento.erroCobranca
          ? "Anúncio recebido. " + r.pagamento.erroCobranca
          : `Anúncio recebido! Pague a taxa de R$ ${taxa} no Pix ao lado (QR ou copia e cola). A confirmação é automática.`);
        return;
      }
      const ok = document.getElementById("anuncioOk");
      ok.textContent = r.pagamento ? `✅ Anúncio recebido e aguardando pagamento de R$ ${taxa} via Pix. ${r.pixChave ? "Chave: " + r.pixChave + ". " : ""}${r.pixInstrucoes || ""}` : "✅ Anúncio recebido e aguardando moderação.";
      ok.style.display = "block";
    } catch (err) { document.getElementById("anuncioErro").textContent = err.message; }
  });
}

function paginaContato(params) {
  const imovel = params.get("imovel") || "";
  app.innerHTML = `<section class="secao"><h2>Fale com o <em>Grupo Reis</em></h2>
    <p class="sub">Deixe seus dados que retornamos no horário comercial, ou chame direto no WhatsApp.</p>
    <div class="contato-grade">
      <form class="formulario" id="formLead">
        <div class="duas">
          <div class="campo"><label>Seu nome *</label><input name="nome" required></div>
          <div class="campo"><label>WhatsApp *</label><input name="telefone" required placeholder="(31) 99999-9999"></div>
        </div>
        <div class="campo"><label>E-mail</label><input name="email" type="email"></div>
        <div class="campo"><label>O que você procura?</label><select name="interesse">
          <option>Comprar imóvel ou lote</option><option>Alugar imóvel</option>
          <option>Vender ou alugar meu imóvel (sou proprietário)</option>
          <option>Administração de aluguel</option><option>Anunciar no portal</option><option>Outro assunto</option></select></div>
        ${imovel ? `<div class="campo"><label>Imóvel de interesse</label><input name="imovel" value="${esc(imovel)}" readonly></div>` : `<input type="hidden" name="imovel" value="">`}
        <div class="campo"><label>Mensagem</label><textarea name="mensagem" rows="4"></textarea></div>
        <p style="color:var(--texto-suave);font-size:.85rem">Ao enviar, você concorda com o uso dos seus dados para retorno do contato, conforme nossa <a href="#/privacidade">política de privacidade</a>.</p>
        <button class="btn" type="submit" style="width:100%">Enviar</button>
        <p id="leadOk" style="display:none;color:var(--verde);font-weight:700;margin-top:14px">✅ Recebido! Obrigado pelo contato, retornaremos em breve.</p>
        <p id="leadErro" style="display:none;color:#ff5a6e;font-weight:700;margin-top:14px"></p>
      </form>
      <aside class="contato-info">
        <p><strong>WhatsApp:</strong> <a target="_blank" rel="noopener" href="${whatsLink("Olá! Vim pelo portal do Grupo Reis Imobiliário.")}">${esc(CONFIG.whatsappExibicao || "")}</a></p>
        <p><strong>E-mail:</strong> <a href="mailto:${esc(CONFIG.email || "")}">${esc(CONFIG.email || "")}</a></p>
        <p><strong>Área de atuação:</strong> ${esc(CONFIG.cidade || "")}</p>
        <p><strong>Horário:</strong> seg a sex 8h–18h · sáb 8h–12h</p>
        <p>Sou a Nani, responsável geral pelo atendimento. Com quem eu falo e como posso ajudar?</p>
      </aside>
    </div></section>`;
  document.getElementById("formLead").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await api("/api/leads", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      document.getElementById("leadOk").style.display = "block"; e.target.reset();
    } catch (err) { const el = document.getElementById("leadErro"); el.textContent = err.message; el.style.display = "block"; }
  });
}

function paginaPrivacidade() {
  app.innerHTML = `<section class="secao"><h2>Privacidade <em>(LGPD)</em></h2>
    <p class="sub">Coletamos apenas os dados que você nos envia (nome, telefone/WhatsApp, e-mail e mensagem) para retornar seu contato, apresentar imóveis e administrar anúncios. Não vendemos seus dados.</p>
    <p class="sub">Cookies essenciais mantêm seu login e favoritos. Você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail ${esc(CONFIG.email || "atendimento@gruporeisimobiliario.com.br")} ou pelo WhatsApp ${esc(CONFIG.whatsappExibicao || "0800 590 0466")}.</p>
    <p class="sub">Leads e cadastros ficam armazenados no servidor do portal, com acesso restrito à equipe do Grupo Reis Imobiliário.</p></section>`;
}

function rotear() {
  if (location.hash === "#painel-gri") { location.href = "/admin"; return; }
  let [caminho, query] = (location.hash.slice(1) || "/").split("?");
  // Link compartilhado limpo (/imovel/<código>, sem #): abre o detalhe.
  if ((caminho === "/" || caminho === "") && location.pathname !== "/")
    caminho = location.pathname;
  const params = new URLSearchParams(query || "");
  const [caminhoAnterior] = (hashAtual.slice(1) || "/").split("?");
  // Saindo da vitrine/home para um imóvel: guarda onde a pessoa estava.
  if (caminho.startsWith("/imovel/") && (caminhoAnterior === "/" || caminhoAnterior === "" || caminhoAnterior === "/imoveis"))
    retornoVitrine = { hash: hashAtual, y: window.scrollY };
  hashAtual = location.hash || "#/";
  const restaurar = scrollParaRestaurar; scrollParaRestaurar = null;
  window.scrollTo(0, 0);
  document.title = "Portal Rei do Imóvel — Imóveis em Belo Horizonte e região | Grupo Reis";
  if (caminho === "/" || caminho === "") paginaHome();
  else if (caminho === "/imoveis" || caminho.startsWith("/imoveis/")) {
    if (caminho.startsWith("/imoveis/") && !params.get("q"))
      params.set("q", caminho.slice(9).split("/").map((x) => decodeURIComponent(x).replace(/-/g, " ")).join(" "));
    paginaImoveis(params);
  }
  else if (caminho.startsWith("/imovel/")) paginaDetalhe(decodeURIComponent(caminho.slice(8)), params);
  else if (caminho === "/servicos") paginaServicos();
  else if (caminho === "/anuncie") paginaAnuncie();
  else if (caminho === "/favoritos") paginaFavoritos();
  else if (caminho === "/entrar") paginaEntrar();
  else if (caminho === "/redefinir-senha") paginaRedefinirSenha(params);
  else if (caminho === "/projeto-casa-propria") paginaCasaPropria();
  else if (caminho === "/privacidade") paginaPrivacidade();
  else if (caminho === "/contato") paginaContato(params);
  else if (caminho === "/sair") api("/api/logout", { method: "POST" }).then(recarregar).then(() => { location.hash = "#/"; rotear(); });
  else paginaHome();
  if (restaurar !== null) requestAnimationFrame(() => window.scrollTo(0, restaurar));
}
window.addEventListener("hashchange", rotear);
recarregar().then(rotear).catch(() => { app.innerHTML = `<section class="secao"><div class="vazio">Portal temporariamente indisponível. Chame no WhatsApp 0800 590 0466.</div></section>`; });
