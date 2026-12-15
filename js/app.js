// Portal Grupo Reis — site público (busca dados da API do server.js;
// se a API não responder, usa os imóveis de exemplo de js/data.js)
const app = document.getElementById("app");
let IMOVEIS_ATUAIS = typeof IMOVEIS !== "undefined" ? IMOVEIS : [];
let CONFIG = typeof EMPRESA !== "undefined" ? { ...EMPRESA } : {};
const favoritos = new Set(JSON.parse(localStorage.getItem("gr_favoritos") || "[]"));

const fmtPreco = (i) =>
  i.preco.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) +
  (i.finalidade === "aluguel" ? " <small>/mês</small>" : "");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const whatsLink = (texto) => `https://wa.me/${CONFIG.whatsapp || "558005900466"}?text=${encodeURIComponent(texto)}`;
const ROTULO_TIPO = { casa: "Casa", apartamento: "Apartamento", lote: "Lote", loja: "Loja", cobertura: "Cobertura" };

document.getElementById("menuBtn").addEventListener("click", () =>
  document.getElementById("menu").classList.toggle("aberto"));
document.getElementById("menu").addEventListener("click", () =>
  document.getElementById("menu").classList.remove("aberto"));

function cardImovel(i) {
  const selo = i.status === "vendido" ? "Vendido" : i.status === "alugado" ? "Alugado"
    : i.finalidade === "venda" ? "À venda" : "Para alugar";
  const detalhes = [
    i.quartos ? `🛏️ ${i.quartos} quartos` : "",
    i.banheiros ? `🚿 ${i.banheiros} banh.` : "",
    i.vagas ? `🚗 ${i.vagas} vagas` : "",
    i.area ? `📐 ${i.area} m²` : "",
  ].filter(Boolean).join("");
  return `
  <article class="card">
    <div class="card-foto">
      <a href="#/imovel/${encodeURIComponent(i.id)}"><img src="${esc(i.foto)}" alt="${esc(i.titulo)}" loading="lazy"></a>
      <span class="selo ${i.finalidade === "aluguel" && i.status === "ativo" ? "aluguel" : ""}">${selo}</span>
      <button class="fav ${favoritos.has(i.id) ? "ativo" : ""}" data-fav="${esc(i.id)}" aria-label="Favoritar">${favoritos.has(i.id) ? "♥" : "♡"}</button>
    </div>
    <div class="card-corpo">
      <div class="card-preco">${fmtPreco(i)}</div>
      <a class="card-titulo" href="#/imovel/${encodeURIComponent(i.id)}">${esc(i.titulo)}</a>
      <div class="card-local">📍 ${esc(i.bairro)} · ${esc(i.cidade)} — ${ROTULO_TIPO[i.tipo] || esc(i.tipo)} · Cód. ${esc(i.id)}</div>
      <div class="card-detalhes">${detalhes}</div>
    </div>
    <a class="btn btn-contorno" href="#/imovel/${encodeURIComponent(i.id)}">Ver detalhes</a>
  </article>`;
}

function ligarFavoritos() {
  document.querySelectorAll("[data-fav]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.fav;
      favoritos.has(id) ? favoritos.delete(id) : favoritos.add(id);
      localStorage.setItem("gr_favoritos", JSON.stringify([...favoritos]));
      b.classList.toggle("ativo", favoritos.has(id));
      b.textContent = favoritos.has(id) ? "♥" : "♡";
    }));
}

function opcoesCidades() {
  return [...new Set(IMOVEIS_ATUAIS.map((i) => i.cidade))].sort();
}

function formBusca(finalidade = "venda") {
  return `
  <form class="busca" id="formBusca">
    <div class="abas">
      <button type="button" class="aba ${finalidade === "venda" ? "ativa" : ""}" data-fin="venda">Comprar</button>
      <button type="button" class="aba ${finalidade === "aluguel" ? "ativa" : ""}" data-fin="aluguel">Alugar</button>
    </div>
    <input type="hidden" name="finalidade" value="${finalidade}">
    <div class="busca-grade">
      <div class="campo"><label>Bairro ou palavra-chave</label><input name="q" placeholder="Ex.: Buritis, Savassi, lote..."></div>
      <div class="campo"><label>Tipo</label><select name="tipo">
        <option value="">Todos</option><option value="casa">Casa</option><option value="apartamento">Apartamento</option>
        <option value="lote">Lote</option><option value="loja">Loja</option><option value="cobertura">Cobertura</option></select></div>
      <div class="campo"><label>Cidade</label><select name="cidade"><option value="">Todas</option>
        ${opcoesCidades().map((c) => `<option>${esc(c)}</option>`).join("")}</select></div>
      <div class="campo"><label>Preço até (R$)</label><input name="precoMax" type="number" min="0" placeholder="Sem limite"></div>
      <button class="btn" type="submit">Buscar 🔍</button>
    </div>
  </form>`;
}
function ligarBusca() {
  const form = document.getElementById("formBusca");
  if (!form) return;
  form.querySelectorAll(".aba").forEach((aba) =>
    aba.addEventListener("click", () => {
      form.querySelectorAll(".aba").forEach((a) => a.classList.remove("ativa"));
      aba.classList.add("ativa");
      form.finalidade.value = aba.dataset.fin;
    }));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = new URLSearchParams(new FormData(form));
    location.hash = "#/imoveis?" + p.toString();
  });
}

// ---------------- páginas ----------------
function paginaHome() {
  const destaques = IMOVEIS_ATUAIS.filter((i) => i.destaque && i.status === "ativo").slice(0, 6);
  app.innerHTML = `
  <section class="hero">
    <h1>${esc(CONFIG.heroTitulo || "Seu próximo imóvel em Belo Horizonte e região")}</h1>
    <p>${esc(CONFIG.heroSubtitulo || "")}</p>
    ${formBusca()}
  </section>

  <section class="secao">
    <h2>Imóveis em <em>destaque</em></h2>
    <p class="sub">Selecionados pela equipe do Grupo Reis. Fale com a gente no WhatsApp para agendar uma visita.</p>
    <div class="grade">${destaques.map(cardImovel).join("") || "<p>Nenhum imóvel em destaque no momento.</p>"}</div>
    <p style="text-align:center;margin-top:34px"><a class="btn" href="#/imoveis">Ver todos os imóveis</a></p>
  </section>

  <section class="secao">
    <h2>Nossos <em>serviços</em></h2>
    <p class="sub">Cuidamos do seu imóvel e do seu sonho da casa própria, do anúncio à entrega das chaves.</p>
    <div class="servicos">
      <div class="servico"><div class="icone">🔑</div><h3>Administração de aluguéis</h3>
        <p>Anúncio, seleção de inquilinos, contrato, cobrança e repasse organizados. Garantia por caução ou seguro-fiança — sem fiador.</p>
        <a href="#/servicos">Saiba mais →</a></div>
      <div class="servico"><div class="icone">🏡</div><h3>Venda de imóveis e lotes</h3>
        <p>Avaliação, divulgação e negociação de casas, apartamentos, lojas e lotes em Belo Horizonte e região metropolitana.</p>
        <a href="#/imoveis?finalidade=venda">Ver imóveis à venda →</a></div>
      <div class="servico"><div class="icone">🏗️</div><h3>Casa IPS — modelo inovado</h3>
        <p>Construção rápida e eficiente no seu lote, com modelos de 2 e 3 quartos. Tecnologia, conforto e economia.</p>
        <a href="#/casa-ips">Conhecer os modelos →</a></div>
      <div class="servico"><div class="icone">🤝</div><h3>Grupo da Casa Própria</h3>
        <p>Formação de grupo para conquistar a casa própria com parcelas a partir de R$ 300/mês. Condições confirmadas por escrito antes da assinatura.</p>
        <a href="#/grupo-casa-propria">Como funciona →</a></div>
    </div>
  </section>

  <section class="faixa"><div class="secao">
    <img src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1000&q=80" alt="Casa IPS modelo inovado">
    <div class="texto">
      <h2>Casa IPS, <em>modelo inovado</em></h2>
      <p class="sub" style="margin-bottom:0">Você tem o lote, a gente constrói. Modelos de 57,60 m² (2 quartos) e 77,76 m² (3 quartos), com montagem rápida e alto conforto térmico.</p>
      <ul>
        <li>Construção muito mais rápida que a alvenaria tradicional</li>
        <li>Isolamento térmico e acústico superior</li>
        <li>Obra limpa, com menos desperdício</li>
      </ul>
      <a class="btn" href="#/casa-ips">Quero conhecer</a>
      <a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero saber mais sobre a casa IPS, modelo inovado.")}">Falar no WhatsApp</a>
    </div>
  </div></section>`;
  ligarBusca(); ligarFavoritos();
}

function paginaImoveis(params) {
  const f = {
    finalidade: params.get("finalidade") || "",
    q: (params.get("q") || "").toLowerCase(),
    tipo: params.get("tipo") || "",
    cidade: params.get("cidade") || "",
    precoMax: Number(params.get("precoMax")) || 0,
    quartos: Number(params.get("quartos")) || 0,
    ordem: params.get("ordem") || "recentes",
  };
  let lista = IMOVEIS_ATUAIS.filter((i) =>
    (!f.finalidade || i.finalidade === f.finalidade) &&
    (!f.tipo || i.tipo === f.tipo) &&
    (!f.cidade || i.cidade === f.cidade) &&
    (!f.precoMax || i.preco <= f.precoMax) &&
    (!f.quartos || i.quartos >= f.quartos) &&
    (!f.q || `${i.titulo} ${i.bairro} ${i.cidade} ${i.tipo}`.toLowerCase().includes(f.q)));
  if (f.ordem === "menor") lista.sort((a, b) => a.preco - b.preco);
  if (f.ordem === "maior") lista.sort((a, b) => b.preco - a.preco);
  if (f.ordem === "area") lista.sort((a, b) => b.area - a.area);

  const sel = (v, atual) => v === atual ? "selected" : "";
  app.innerHTML = `
  <section class="secao">
    <h2>Imóveis <em>${f.finalidade === "aluguel" ? "para alugar" : f.finalidade === "venda" ? "à venda" : "disponíveis"}</em></h2>
    <p class="sub">Belo Horizonte e região metropolitana. Não achou o que procura? Chama a gente no WhatsApp que procuramos para você.</p>
    <form class="filtros" id="formFiltros"><div class="filtros-grade">
      <div class="campo"><label>Buscar</label><input name="q" value="${esc(params.get("q") || "")}" placeholder="Bairro, título..."></div>
      <div class="campo"><label>Finalidade</label><select name="finalidade">
        <option value="" ${sel("", f.finalidade)}>Comprar e alugar</option>
        <option value="venda" ${sel("venda", f.finalidade)}>Comprar</option>
        <option value="aluguel" ${sel("aluguel", f.finalidade)}>Alugar</option></select></div>
      <div class="campo"><label>Tipo</label><select name="tipo">
        <option value="" ${sel("", f.tipo)}>Todos</option>
        ${Object.entries(ROTULO_TIPO).map(([v, r]) => `<option value="${v}" ${sel(v, f.tipo)}>${r}</option>`).join("")}</select></div>
      <div class="campo"><label>Cidade</label><select name="cidade"><option value="">Todas</option>
        ${opcoesCidades().map((c) => `<option ${sel(c, f.cidade)}>${esc(c)}</option>`).join("")}</select></div>
      <div class="campo"><label>Ordenar</label><select name="ordem">
        <option value="recentes" ${sel("recentes", f.ordem)}>Mais recentes</option>
        <option value="menor" ${sel("menor", f.ordem)}>Menor preço</option>
        <option value="maior" ${sel("maior", f.ordem)}>Maior preço</option>
        <option value="area" ${sel("area", f.ordem)}>Maior área</option></select></div>
      <div class="campo"><label>Preço até (R$)</label><input name="precoMax" type="number" min="0" value="${esc(params.get("precoMax") || "")}" placeholder="Sem limite"></div>
      <div class="campo"><label>Quartos (mín.)</label><select name="quartos">
        <option value="0">Qualquer</option>
        ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${f.quartos === n ? "selected" : ""}>${n}+</option>`).join("")}</select></div>
      <div class="campo" style="align-self:end"><button class="btn" type="submit" style="width:100%">Filtrar</button></div>
    </div></form>
    <p class="resultado-info">${lista.length} ${lista.length === 1 ? "imóvel encontrado" : "imóveis encontrados"}</p>
    ${lista.length ? `<div class="grade">${lista.map(cardImovel).join("")}</div>`
      : `<div class="vazio"><p>Nenhum imóvel com esses filtros.</p><p><a href="#/imoveis">Limpar filtros</a> ou <a target="_blank" rel="noopener" href="${whatsLink("Olá! Procuro um imóvel e não achei no portal. Podem me ajudar?")}">pedir ajuda no WhatsApp</a>.</p></div>`}
  </section>`;
  document.getElementById("formFiltros").addEventListener("submit", (e) => {
    e.preventDefault();
    location.hash = "#/imoveis?" + new URLSearchParams(new FormData(e.target)).toString();
  });
  ligarFavoritos();
}

function paginaDetalhe(id) {
  const i = IMOVEIS_ATUAIS.find((x) => x.id === id);
  if (!i) { app.innerHTML = `<section class="secao"><div class="vazio">Imóvel não encontrado. <a href="#/imoveis">Ver todos</a></div></section>`; return; }
  const msg = `Olá! Tenho interesse no imóvel ${i.id} — ${i.titulo} (${i.bairro}, ${i.cidade}). Pode me passar mais informações?`;
  const parecidos = IMOVEIS_ATUAIS.filter((x) => x.id !== i.id && x.finalidade === i.finalidade && x.status === "ativo").slice(0, 3);
  app.innerHTML = `
  <section class="secao">
    <a class="voltar" href="#/imoveis">← Voltar para a lista</a>
    <div class="detalhe">
      <div class="detalhe-texto">
        <div class="detalhe-foto"><img src="${esc(i.foto)}" alt="${esc(i.titulo)}"></div>
        <h2 style="margin-top:24px">${esc(i.titulo)}</h2>
        <p>📍 ${esc(i.bairro)} · ${esc(i.cidade)} — ${ROTULO_TIPO[i.tipo] || esc(i.tipo)} · Código ${esc(i.id)}</p>
        <div class="caracteristicas">
          ${i.quartos ? `<div class="caracteristica"><strong>${i.quartos}</strong><span>Quartos</span></div>` : ""}
          ${i.banheiros ? `<div class="caracteristica"><strong>${i.banheiros}</strong><span>Banheiros</span></div>` : ""}
          ${i.vagas ? `<div class="caracteristica"><strong>${i.vagas}</strong><span>Vagas</span></div>` : ""}
          ${i.area ? `<div class="caracteristica"><strong>${i.area} m²</strong><span>Área</span></div>` : ""}
        </div>
        <p>${esc(i.descricao)}</p>
        ${i.finalidade === "aluguel" ? "<p>Garantia locatícia por <strong>caução</strong> ou <strong>seguro-fiança</strong>. Trabalhamos sem fiador, com análise rápida.</p>" : ""}
      </div>
      <aside class="detalhe-info">
        <div class="card-preco">${fmtPreco(i)}</div>
        <p style="color:var(--texto-suave)">${i.finalidade === "venda" ? "À venda" : "Para alugar"} · ${esc(i.bairro)}, ${esc(i.cidade)}</p>
        <a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink(msg)}">💬 Tenho interesse — WhatsApp</a>
        <a class="btn btn-contorno" href="#/contato?imovel=${encodeURIComponent(i.id + " — " + i.titulo)}">Enviar mensagem pelo site</a>
        <p style="color:var(--texto-suave);font-size:.88rem;margin-top:16px">Atendimento seg a sex 8h–18h, sáb 8h–12h.<br>${esc(CONFIG.whatsappExibicao || "0800 590 0466")} · ${esc(CONFIG.email || "")}</p>
      </aside>
    </div>
    ${parecidos.length ? `<h2 style="margin-top:56px">Você também pode <em>gostar</em></h2><div class="grade" style="margin-top:24px">${parecidos.map(cardImovel).join("")}</div>` : ""}
  </section>`;
  ligarFavoritos();
}

function paginaServicos() {
  app.innerHTML = `
  <section class="secao">
    <h2>Nossos <em>serviços</em></h2>
    <p class="sub">O Grupo Reis Imobiliário nasceu em 2026 em Belo Horizonte para cuidar do seu patrimônio com proximidade, transparência e tecnologia.</p>
    <div class="servicos">
      <div class="servico"><div class="icone">🔑</div><h3>Administração de aluguéis</h3>
        <p>Anunciamos seu imóvel, selecionamos inquilinos, cuidamos do contrato, da cobrança e do repasse. Garantia por caução ou seguro-fiança, sem fiador. Imóvel vago também é cuidado: administração e divulgação até alugar ou vender.</p>
        <a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero administrar meu imóvel com o Grupo Reis.")}">Quero administrar meu imóvel</a></div>
      <div class="servico"><div class="icone">🏡</div><h3>Venda de imóveis e lotes</h3>
        <p>Avaliação de mercado, fotos, divulgação no portal e nas redes, negociação e acompanhamento até a escritura. Casas, apartamentos, lojas, coberturas e lotes.</p>
        <a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero vender meu imóvel/lote com o Grupo Reis.")}">Quero vender</a></div>
      <div class="servico"><div class="icone">🏢</div><h3>Aluguel residencial e comercial</h3>
        <p>Casas, apartamentos e lojas para morar ou empreender, com análise rápida e contrato claro. Conte o que procura que a gente encontra.</p>
        <a class="btn btn-contorno" href="#/imoveis?finalidade=aluguel">Ver imóveis para alugar</a></div>
      <div class="servico"><div class="icone">🏗️</div><h3>Casa IPS — modelo inovado</h3>
        <p>Construímos no seu lote com tecnologia de painéis: obra rápida, limpa e com conforto térmico. Modelos de 2 e 3 quartos.</p>
        <a class="btn btn-contorno" href="#/casa-ips">Conhecer os modelos</a></div>
      <div class="servico"><div class="icone">🤝</div><h3>Grupo da Casa Própria</h3>
        <p>Grupo em formação para conquistar a casa própria com parcelas a partir de R$ 300/mês, sem os juros de um financiamento tradicional de 30 anos.</p>
        <a class="btn btn-contorno" href="#/grupo-casa-propria">Como funciona</a></div>
      <div class="servico"><div class="icone">📊</div><h3>Gestão para imobiliárias</h3>
        <p>Também ajudamos outras imobiliárias a organizar contratos, cobranças e repasses com sistema próprio de gestão. Peça uma demonstração de 15 minutos.</p>
        <a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero uma demonstração do sistema de gestão para imobiliárias.")}">Pedir demonstração</a></div>
    </div>
  </section>`;
}

function paginaCasaIPS() {
  app.innerHTML = `
  <section class="secao">
    <h2>Casa IPS — <em>modelo inovado</em></h2>
    <p class="sub">Tecnologia de painéis estruturais para construir sua casa no seu lote com rapidez, conforto e economia. Você entra com o lote e o radier na nossa especificação; o Grupo Reis monta a casa.</p>
    <div class="servicos">
      <div class="servico"><div class="icone">🛏️</div><h3>Modelo 2 quartos — 57,60 m²</h3>
        <p>Sala, cozinha, 2 quartos, banheiro e área de serviço. Ideal para começar a vida na casa própria.</p>
        <a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero condições da casa IPS modelo inovado de 2 quartos (57,60 m²).")}">Pedir condições</a></div>
      <div class="servico"><div class="icone">🏠</div><h3>Modelo 3 quartos — 77,76 m²</h3>
        <p>Sala ampla, cozinha, 3 quartos, banheiro e área de serviço. Mais espaço para a família crescer.</p>
        <a class="btn btn-contorno" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero condições da casa IPS modelo inovado de 3 quartos (77,76 m²).")}">Pedir condições</a></div>
      <div class="servico"><div class="icone">✨</div><h3>Vantagens do sistema</h3>
        <p>Montagem muito mais rápida que a alvenaria, isolamento térmico e acústico superior, obra limpa e estrutura leve e resistente.</p>
        <a class="btn btn-contorno" href="#/grupo-casa-propria">Conhecer o Grupo da Casa Própria</a></div>
    </div>
    <p class="sub" style="margin-top:28px">Valores e condições são confirmados por escrito, conforme o lote e o modelo escolhido. Fale com a gente no WhatsApp ${esc(CONFIG.whatsappExibicao || "0800 590 0466")}.</p>
  </section>`;
}

function paginaGrupo() {
  app.innerHTML = `
  <section class="secao">
    <h2>Grupo da <em>Casa Própria</em></h2>
    <p class="sub">Um grupo de pessoas se organizando juntas para cada uma conquistar sua casa IPS, modelo inovado, sem pagar 30 anos de juros de financiamento.</p>
    <div class="servicos">
      <div class="servico"><div class="icone">💰</div><h3>Parcelas a partir de R$ 300/mês</h3>
        <p>Você entra no grupo em formação e contribui mensalmente. As condições completas — entrada, prazos e ordem de entrega — são apresentadas e confirmadas por escrito antes de qualquer assinatura.</p></div>
      <div class="servico"><div class="icone">🏗️</div><h3>Casa IPS no seu lote</h3>
        <p>A casa é construída no lote do participante, com o radier na especificação do Grupo Reis e a montagem da casa IPS, modelo inovado, pela nossa equipe.</p></div>
      <div class="servico"><div class="icone">📋</div><h3>Transparência total</h3>
        <p>Regras claras do grupo, contrato e acompanhamento de cada etapa. Nenhuma promessa sem papel: tudo confirmado por escrito.</p></div>
    </div>
    <p style="margin-top:32px">
      <a class="btn btn-verde" target="_blank" rel="noopener" href="${whatsLink("Olá! Quero entrar no Grupo da Casa Própria. Como funciona?")}">Quero participar — WhatsApp</a>
      <a class="btn btn-contorno" href="#/contato">Deixar meus dados</a>
    </p>
  </section>`;
}

function paginaContato(params) {
  const imovel = params.get("imovel") || "";
  app.innerHTML = `
  <section class="secao">
    <h2>Fale com o <em>Grupo Reis</em></h2>
    <p class="sub">Deixe seus dados que retornamos no horário comercial, ou chame direto no WhatsApp.</p>
    <div class="contato-grade">
      <form class="formulario" id="formLead">
        <div class="duas">
          <div class="campo"><label>Seu nome *</label><input name="nome" required placeholder="Nome completo"></div>
          <div class="campo"><label>WhatsApp *</label><input name="telefone" required placeholder="(31) 99999-9999"></div>
        </div>
        <div class="campo"><label>E-mail</label><input name="email" type="email" placeholder="voce@email.com"></div>
        <div class="campo"><label>O que você procura?</label><select name="interesse">
          <option>Comprar imóvel ou lote</option><option>Alugar imóvel</option>
          <option>Vender ou alugar meu imóvel (sou proprietário)</option>
          <option>Casa IPS — modelo inovado</option><option>Grupo da Casa Própria</option>
          <option>Administração de aluguel</option><option>Outro assunto</option></select></div>
        ${imovel ? `<div class="campo"><label>Imóvel de interesse</label><input name="imovel" value="${esc(imovel)}" readonly></div>` : `<input type="hidden" name="imovel" value="">`}
        <div class="campo"><label>Mensagem</label><textarea name="mensagem" rows="4" placeholder="Conte o que você procura: cidade, bairro, faixa de preço..."></textarea></div>
        <button class="btn" type="submit" style="width:100%">Enviar</button>
        <p id="leadOk" style="display:none;color:var(--verde);font-weight:700;margin-top:14px">✅ Recebido! Obrigado pelo contato, retornaremos em breve.</p>
        <p id="leadErro" style="display:none;color:#ff5a6e;font-weight:700;margin-top:14px"></p>
      </form>
      <aside class="contato-info">
        <p><strong>WhatsApp:</strong> <a target="_blank" rel="noopener" href="${whatsLink("Olá! Vim pelo portal do Grupo Reis Imobiliário.")}">${esc(CONFIG.whatsappExibicao || "0800 590 0466")}</a></p>
        <p><strong>E-mail:</strong> <a href="mailto:${esc(CONFIG.email || "")}">${esc(CONFIG.email || "")}</a></p>
        <p><strong>Área de atuação:</strong> ${esc(CONFIG.cidade || "Belo Horizonte – MG e região metropolitana")}</p>
        <p><strong>Horário:</strong> seg a sex 8h–18h · sáb 8h–12h</p>
        <p>Sou a Nani, responsável geral pelo atendimento. Com quem eu falo e como posso ajudar?</p>
      </aside>
    </div>
  </section>`;
  document.getElementById("formLead").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.target));
    const ok = document.getElementById("leadOk"), erro = document.getElementById("leadErro");
    try {
      const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) });
      if (!r.ok) throw new Error((await r.json()).erro || "Erro ao enviar.");
      ok.style.display = "block"; erro.style.display = "none"; e.target.reset();
    } catch (err) {
      // sem servidor (arquivo aberto direto): envia pelo WhatsApp
      if (err instanceof TypeError) {
        const texto = `Olá! Sou ${dados.nome}. Interesse: ${dados.interesse}.${dados.imovel ? " Imóvel: " + dados.imovel + "." : ""} ${dados.mensagem || ""}`;
        window.open(whatsLink(texto), "_blank");
        ok.style.display = "block";
      } else { erro.textContent = err.message; erro.style.display = "block"; }
    }
  });
}

// ---------------- roteador ----------------
function rotear() {
  const [caminho, query] = (location.hash.slice(1) || "/").split("?");
  const params = new URLSearchParams(query || "");
  window.scrollTo(0, 0);
  if (caminho === "/" || caminho === "") paginaHome();
  else if (caminho === "/imoveis") paginaImoveis(params);
  else if (caminho.startsWith("/imovel/")) paginaDetalhe(decodeURIComponent(caminho.slice(8)));
  else if (caminho === "/servicos") paginaServicos();
  else if (caminho === "/casa-ips") paginaCasaIPS();
  else if (caminho === "/grupo-casa-propria") paginaGrupo();
  else if (caminho === "/contato") paginaContato(params);
  else paginaHome();
}
window.addEventListener("hashchange", rotear);

(async function iniciar() {
  try {
    const [rImoveis, rConfig] = await Promise.all([fetch("/api/imoveis"), fetch("/api/config")]);
    if (rImoveis.ok) IMOVEIS_ATUAIS = await rImoveis.json();
    if (rConfig.ok) CONFIG = { ...CONFIG, ...(await rConfig.json()) };
  } catch { /* usa dados de exemplo */ }
  rotear();
})();
