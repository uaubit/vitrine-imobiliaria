// Painel administrativo do Portal Grupo Reis
const app = document.getElementById("adminApp");
const menu = document.getElementById("menuAdmin");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtPreco = (i) => Number(i.preco) > 0 ? Number(i.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) + (i.finalidade === "aluguel" ? "/mês" : "") : "Sob consulta";
const fmtReal = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ROTULO_TIPO = { casa: "Casa", apartamento: "Apartamento", lote: "Lote", loja: "Loja", cobertura: "Cobertura", condominio: "Condomínio", galpao: "Galpão", sitio: "Sítio / chácara", outro: "Outro" };
const fotoDe = (i) => (i.fotos && i.fotos[0]) || i.foto || "";

async function api(rota, opcoes = {}) {
  const r = await fetch(rota, { headers: { "Content-Type": "application/json" }, ...opcoes });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || "Erro " + r.status);
  return dados;
}
document.getElementById("menuBtnAdmin").addEventListener("click", () => menu.classList.toggle("aberto"));

async function telaLogin() {
  menu.style.display = "none";
  const status = await api("/api/admin/status");
  if (status.logado) return telaResumo();
  const primeiro = !status.configurado;
  // Equipe já cadastrada entra normalmente mesmo antes do 1º acesso do
  // principal; a criação do principal (com token) fica logo abaixo.
  const soSetup = primeiro && !status.equipe;
  app.innerHTML = `<div class="login-caixa">
    <img src="assets/logo-gri.jpg" alt="Grupo Reis">
    <h2>${soSetup ? "Primeiro acesso" : "Painel Administrativo"}</h2>
    <p>${soSetup ? "Crie o administrador com o token de instalação definido no servidor (INSTALL_TOKEN). Senha: mínimo 12 caracteres, com letras e números." : "Entre para gerenciar o portal. Administradores da equipe entram com o e-mail cadastrado."}</p>
    <form id="formLogin">
      <div class="campo"><label>Usuário ou e-mail</label><input name="usuario" required autocomplete="username" placeholder="admin"></div>
      <div class="campo"><label>Senha</label><input name="senha" type="password" required autocomplete="${soSetup ? "new-password" : "current-password"}"></div>
      ${soSetup ? `<div class="campo"><label>Token de instalação</label><input name="token" type="password" required></div>` : ""}
      <button class="btn" style="width:100%" type="submit">${soSetup ? "Criar acesso e entrar" : "Entrar"}</button>
      <p class="erro" id="loginErro"></p>
    </form>
    ${primeiro && status.equipe ? `<hr style="margin:20px 0">
    <h3>Primeiro acesso do administrador principal</h3>
    <p>Crie o acesso principal com o token de instalação definido no servidor (INSTALL_TOKEN). Senha: mínimo 12 caracteres, com letras e números.</p>
    <form id="formSetup">
      <div class="campo"><label>Usuário</label><input name="usuario" required autocomplete="username" placeholder="admin"></div>
      <div class="campo"><label>Senha</label><input name="senha" type="password" required autocomplete="new-password"></div>
      <div class="campo"><label>Token de instalação</label><input name="token" type="password" required></div>
      <button class="btn btn-contorno" style="width:100%" type="submit">Criar acesso e entrar</button>
      <p class="erro" id="setupErro"></p>
    </form>` : ""}
    ${primeiro ? "" : `<p style="text-align:center;margin-top:14px"><a href="#" id="linkEsqueci">Esqueci minha senha</a></p>
    <form id="formRedefinir" style="display:none;margin-top:10px">
      <p>Redefina o acesso do administrador principal com o token de instalação do servidor (INSTALL_TOKEN). As sessões antigas são encerradas.</p>
      <div class="campo"><label>Usuário</label><input name="usuario" required autocomplete="username" placeholder="admin"></div>
      <div class="campo"><label>Nova senha (mín. 12 caracteres, letras e números)</label><input name="senha" type="password" required autocomplete="new-password"></div>
      <div class="campo"><label>Token de instalação</label><input name="token" type="password" required></div>
      <button class="btn btn-contorno" style="width:100%" type="submit">Redefinir acesso e entrar</button>
      <p class="erro" id="redefinirErro"></p>
    </form>`}</div>`;
  document.getElementById("formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await api(soSetup ? "/api/admin/setup" : "/api/admin/login", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); telaResumo(); }
    catch (err) { document.getElementById("loginErro").textContent = err.message; }
  });
  const formSetup = document.getElementById("formSetup");
  if (formSetup) formSetup.addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await api("/api/admin/setup", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); telaResumo(); }
    catch (err) { document.getElementById("setupErro").textContent = err.message; }
  });
  const linkEsqueci = document.getElementById("linkEsqueci");
  if (linkEsqueci) {
    linkEsqueci.addEventListener("click", (e) => {
      e.preventDefault();
      const form = document.getElementById("formRedefinir");
      form.style.display = form.style.display === "none" ? "block" : "none";
    });
    document.getElementById("formRedefinir").addEventListener("submit", async (e) => {
      e.preventDefault();
      try { await api("/api/admin/redefinir-acesso", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) }); telaResumo(); }
      catch (err) { document.getElementById("redefinirErro").textContent = err.message; }
    });
  }
}
const ABAS_POR_NIVEL = {
  geral: ["resumo", "imoveis", "pagamentos", "moderacao", "usuarios", "administradores", "carrossel", "emails", "leads", "config"],
  editor: ["resumo", "imoveis", "carrossel", "emails", "leads"],
  moderador: ["resumo", "moderacao", "leads"],
};
let MEU_NIVEL = "geral";
function mostrarMenu() {
  menu.style.display = "flex";
  api("/api/admin/status").then((st) => {
    MEU_NIVEL = st.nivel || "geral";
    const permitidas = ABAS_POR_NIVEL[MEU_NIVEL] || ABAS_POR_NIVEL.geral;
    menu.querySelectorAll("[data-aba]").forEach((a) => {
      a.style.display = permitidas.includes(a.dataset.aba) ? "" : "none";
    });
  }).catch(() => {});
  api("/api/admin/resumo").then((r) => {
    const badge = document.getElementById("badgeLeads");
    badge.style.display = r.leadsNovos ? "inline-block" : "none";
    badge.textContent = r.leadsNovos;
  }).catch(() => {});
}
const TELAS = { resumo: telaResumo, imoveis: telaImoveis, pagamentos: telaPagamentos, moderacao: telaModeracao, usuarios: telaUsuarios, administradores: telaAdministradores, carrossel: telaCarrossel, emails: telaEmails, leads: telaLeads, config: telaConfig };
menu.addEventListener("click", (e) => {
  const aba = e.target.dataset?.aba;
  if (!aba) return;
  e.preventDefault(); menu.classList.remove("aberto"); TELAS[aba]();
});
document.getElementById("btnSair").addEventListener("click", async (e) => {
  e.preventDefault(); await api("/api/admin/logout", { method: "POST" }).catch(() => {}); telaLogin();
});

async function telaResumo() {
  mostrarMenu();
  const r = await api("/api/admin/resumo");
  app.innerHTML = `<h2>Resumo do <em>portal</em></h2>
    <p class="sub">Visão rápida de imóveis, pagamentos, moderação, usuários e leads.</p>
    <div class="cartoes-resumo">
      <div class="cartao-resumo"><strong>${r.imoveis}</strong><span>Imóveis cadastrados</span></div>
      <div class="cartao-resumo"><strong>${r.ativos}</strong><span>Anúncios ativos</span></div>
      <div class="cartao-resumo"><strong>${r.pagamentosAguardando}</strong><span>Pagamentos aguardando</span></div>
      <div class="cartao-resumo"><strong>${r.moderacao}</strong><span>Na moderação</span></div>
      <div class="cartao-resumo"><strong>${fmtReal(r.receita)}</strong><span>Receita de publicações</span></div>
      <div class="cartao-resumo"><strong>${r.usuarios}</strong><span>Usuários cadastrados</span></div>
      <div class="cartao-resumo"><strong>${r.leadsNovos}</strong><span>Leads novos</span></div>
      <div class="cartao-resumo"><strong>${r.emailsNaFila}</strong><span>E-mails na fila</span></div>
    </div>
    <p><button class="btn" data-resumo-aba="imoveis">Gerenciar imóveis</button>
    <button class="btn btn-contorno" data-resumo-aba="pagamentos">Pagamentos</button>
    <button class="btn btn-contorno" data-resumo-aba="moderacao">Moderação</button>
    <button class="btn btn-contorno" data-resumo-aba="leads">Ver leads</button></p>`;
  // Botões só das áreas do nível da pessoa (o servidor confere de qualquer forma).
  api("/api/admin/status").then((st) => {
    const permitidas = ABAS_POR_NIVEL[st.nivel || "geral"] || ABAS_POR_NIVEL.geral;
    app.querySelectorAll("[data-resumo-aba]").forEach((b) => {
      if (!permitidas.includes(b.dataset.resumoAba)) b.style.display = "none";
      b.addEventListener("click", () => TELAS[b.dataset.resumoAba]());
    });
  }).catch(() => {});
}

async function telaImoveis() {
  mostrarMenu();
  const lista = await api("/api/admin/imoveis");
  app.innerHTML = `<div class="barra-acoes"><div><h2>Imóveis</h2><p class="sub" style="margin:0">${lista.length} cadastrados</p></div>
    <button class="btn" id="btnNovo">+ Novo imóvel</button></div>
    <div class="tabela-wrap"><table><thead><tr><th>Foto</th><th>Imóvel</th><th>Finalidade</th><th>Preço</th><th>Status</th><th>Ações</th></tr></thead>
    <tbody>${lista.map((i) => `<tr>
      <td>${fotoDe(i) ? `<img class="mini" src="${esc(fotoDe(i))}" alt="">` : "—"}</td>
      <td><strong>${esc(i.titulo)}</strong><br><small>${esc(i.id)} · ${ROTULO_TIPO[i.tipo] || esc(i.tipo)} · ${esc(i.bairro)}, ${esc(i.cidade)}${i.destaque ? " · ⭐" : ""}${i.exemplo ? " · exemplo" : ""}</small></td>
      <td>${i.finalidade === "venda" ? "Venda" : "Aluguel"}</td><td>${fmtPreco(i)}</td>
      <td><span class="pilula ${esc(i.status)}">${esc(i.status)}</span></td>
      <td><div class="acoes-linha"><button class="btn btn-contorno btn-mini" data-editar="${esc(i.id)}">Editar</button>
      <button class="btn btn-perigo btn-mini" data-excluir="${esc(i.id)}">Excluir</button></div></td></tr>`).join("") || `<tr><td colspan="6">Nenhum imóvel.</td></tr>`}
    </tbody></table></div>`;
  document.getElementById("btnNovo").addEventListener("click", () => formImovel(null));
  app.querySelectorAll("[data-editar]").forEach((b) => b.addEventListener("click", () => formImovel(lista.find((i) => i.id === b.dataset.editar))));
  app.querySelectorAll("[data-excluir]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Excluir este imóvel do portal?")) return;
    await api("/api/admin/imoveis/" + encodeURIComponent(b.dataset.excluir), { method: "DELETE" }); telaImoveis();
  }));
}

function formImovel(i) {
  const novo = !i;
  i = i || { id: "", titulo: "", finalidade: "venda", tipo: "casa", preco: "", cidade: "Belo Horizonte", bairro: "", endereco: "", quartos: 0, banheiros: 0, vagas: 0, area: 0, fotos: [], videoYoutube: "", videoVisitaVirtual: "", descricao: "", destaque: false, exemplo: false, paredeCadastro: true, fotosLivres: 2, status: "ativo" };
  const sel = (v, a) => v === a ? "selected" : "";
  const fundo = document.createElement("div");
  fundo.className = "modal-fundo";
  fundo.innerHTML = `<div class="modal"><h3>${novo ? "Novo imóvel" : "Editar imóvel " + esc(i.id)}</h3>
    <form id="formImovel"><div class="grade-form">
      <div class="campo cheio"><label>Título *</label><input name="titulo" required value="${esc(i.titulo)}"></div>
      <div class="campo"><label>Código</label><input name="id" value="${esc(i.id)}" ${novo ? "" : "readonly"} placeholder="Automático se vazio"></div>
      <div class="campo"><label>Preço (R$) *</label><input name="preco" type="number" min="0" step="any" required value="${esc(i.preco)}"></div>
      <div class="campo"><label>Finalidade</label><select name="finalidade"><option value="venda" ${sel("venda", i.finalidade)}>Venda</option><option value="aluguel" ${sel("aluguel", i.finalidade)}>Aluguel</option></select></div>
      <div class="campo"><label>Tipo</label><select name="tipo">${Object.entries(ROTULO_TIPO).map(([v, r]) => `<option value="${v}" ${sel(v, i.tipo)}>${r}</option>`).join("")}</select></div>
      <div class="campo"><label>Cidade</label><input name="cidade" value="${esc(i.cidade)}"></div>
      <div class="campo"><label>Bairro</label><input name="bairro" value="${esc(i.bairro)}"></div>
      <div class="campo cheio"><label>Endereço (só cadastrados veem)</label><input name="endereco" value="${esc(i.endereco || "")}"></div>
      <div class="campo"><label>Quartos</label><input name="quartos" type="number" min="0" value="${esc(i.quartos)}"></div>
      <div class="campo"><label>Banheiros</label><input name="banheiros" type="number" min="0" value="${esc(i.banheiros)}"></div>
      <div class="campo"><label>Vagas</label><input name="vagas" type="number" min="0" value="${esc(i.vagas)}"></div>
      <div class="campo"><label>Área (m²)</label><input name="area" type="number" min="0" step="any" value="${esc(i.area)}"></div>
      <div class="campo"><label>Status</label><select name="status">${["ativo", "vendido", "alugado", "inativo", "aguardando_pagamento", "pendente_moderacao", "rejeitado"].map((s) => `<option value="${s}" ${sel(s, i.status)}>${s}</option>`).join("")}</select></div>
      <div class="campo"><label>Fotos livres (sem cadastro)</label><input name="fotosLivres" type="number" min="0" max="20" value="${esc(i.fotosLivres ?? 2)}"></div>
      <div class="campo"><label class="check-linha"><input type="checkbox" name="destaque" ${i.destaque ? "checked" : ""}> Destaque na home</label></div>
      <div class="campo"><label class="check-linha"><input type="checkbox" name="exemplo" ${i.exemplo ? "checked" : ""}> Imóvel de exemplo</label></div>
      <div class="campo"><label class="check-linha"><input type="checkbox" name="paredeCadastro" ${i.paredeCadastro !== false ? "checked" : ""}> Parede de cadastro</label></div>
      <div class="campo cheio"><label>Fotos — URLs, uma por linha (a 1ª é a capa)</label>
        <textarea name="fotos" id="campoFotos" rows="4">${esc((i.fotos || []).join("\n"))}</textarea>
        <input type="file" id="arquivoFoto" accept="image/png,image/jpeg,image/webp" style="margin-top:8px"></div>
      <div class="campo cheio"><label>Vídeo curto do YouTube (link)</label><input name="videoYoutube" value="${esc(i.videoYoutube || "")}"></div>
      <div class="campo cheio"><label>Visita virtual — vídeo longo/profissional (link, só cadastrados veem)</label><input name="videoVisitaVirtual" value="${esc(i.videoVisitaVirtual || "")}"></div>
      <div class="campo cheio"><label>Descrição</label><textarea name="descricao" rows="4">${esc(i.descricao)}</textarea></div>
    </div><p class="erro" id="formErro"></p>
    <div class="rodape-form"><button type="button" class="btn btn-contorno" id="btnCancelar">Cancelar</button>
    <button type="submit" class="btn">${novo ? "Cadastrar imóvel" : "Salvar alterações"}</button></div></form></div>`;
  document.body.appendChild(fundo);
  const fechar = () => fundo.remove();
  fundo.querySelector("#btnCancelar").addEventListener("click", fechar);
  fundo.addEventListener("click", (e) => { if (e.target === fundo) fechar(); });
  fundo.querySelector("#arquivoFoto").addEventListener("change", (e) => {
    const arq = e.target.files[0]; if (!arq) return;
    const leitor = new FileReader();
    leitor.onload = async () => {
      try { const r = await api("/api/upload", { method: "POST", body: JSON.stringify({ dadosBase64: leitor.result }) });
        const campo = fundo.querySelector("#campoFotos"); campo.value = (campo.value ? campo.value + "\n" : "") + r.url;
      } catch (err) { fundo.querySelector("#formErro").textContent = err.message; }
    };
    leitor.readAsDataURL(arq);
  });
  fundo.querySelector("#formImovel").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.target));
    dados.destaque = e.target.destaque.checked; dados.exemplo = e.target.exemplo.checked; dados.paredeCadastro = e.target.paredeCadastro.checked;
    dados.fotos = String(dados.fotos || "").split(/\r?\n/).filter(Boolean);
    try {
      if (novo) await api("/api/admin/imoveis", { method: "POST", body: JSON.stringify(dados) });
      else await api("/api/admin/imoveis/" + encodeURIComponent(i.id), { method: "PUT", body: JSON.stringify(dados) });
      fechar(); telaImoveis();
    } catch (err) { fundo.querySelector("#formErro").textContent = err.message; }
  });
}

async function telaPagamentos() {
  mostrarMenu();
  const lista = await api("/api/admin/pagamentos");
  app.innerHTML = `<h2>Pagamentos de <em>publicação</em></h2>
    <p class="sub">Cobrança automática (Asaas) confirma sozinha pelo webhook e manda o anúncio p/ moderação. Confirmar/isentar na mão é a reserva. Isentar libera sem pagamento.</p>
    <div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Anúncio</th><th>Anunciante</th><th>Valor</th><th>Status</th><th>Ações</th></tr></thead>
    <tbody>${lista.map((p) => `<tr><td>${new Date(p.criadoEm).toLocaleString("pt-BR")}</td>
      <td><strong>${esc(p.imovelTitulo)}</strong><br><small>${esc(p.imovelId)}</small></td>
      <td>${esc(p.usuarioNome)}</td><td>${fmtReal(p.valor)}</td>
      <td><span class="pilula ${esc(p.status)}">${esc(p.status)}</span><br><small>${p.metodo === "asaas_pix" ? "Pix automático (Asaas)" : "Pix manual"}${p.expiraEm && p.status === "aguardando" ? " · vence " + new Date(p.expiraEm).toLocaleString("pt-BR") : ""}${p.erroCobranca ? "<br>⚠️ " + esc(p.erroCobranca) : ""}${p.alertaValor ? "<br>⚠️ " + esc(p.alertaValor) : ""}</small></td>
      <td>${["aguardando", "comprovante_enviado", "expirado"].includes(p.status) ? `<div class="acoes-linha">
        <button class="btn btn-mini" data-pag="${esc(p.id)}" data-acao="confirmar">Confirmar Pix</button>
        <button class="btn btn-contorno btn-mini" data-pag="${esc(p.id)}" data-acao="isentar">Isentar</button>
        <button class="btn btn-perigo btn-mini" data-pag="${esc(p.id)}" data-acao="recusar">Recusar</button></div>` : "—"}</td></tr>`).join("") || `<tr><td colspan="6">Nenhum pagamento ainda.</td></tr>`}
    </tbody></table></div>`;
  app.querySelectorAll("[data-pag]").forEach((b) => b.addEventListener("click", async () => {
    await api(`/api/admin/pagamentos/${encodeURIComponent(b.dataset.pag)}/${b.dataset.acao}`, { method: "POST" }); telaPagamentos();
  }));
}

async function telaModeracao() {
  mostrarMenu();
  const lista = await api("/api/admin/moderacao");
  app.innerHTML = `<h2>Moderação de <em>anúncios</em></h2>
    <p class="sub">${lista.length} anúncio(s) aguardando aprovação (pagamento já confirmado ou isento).</p>
    <div class="tabela-wrap"><table><thead><tr><th>Foto</th><th>Anúncio</th><th>Preço</th><th>Ações</th></tr></thead>
    <tbody>${lista.map((i) => `<tr><td>${fotoDe(i) ? `<img class="mini" src="${esc(fotoDe(i))}" alt="">` : "—"}</td>
      <td><strong>${esc(i.titulo)}</strong><br><small>${esc(i.id)} · ${esc(i.bairro)}, ${esc(i.cidade)}</small></td>
      <td>${fmtPreco(i)}</td>
      <td><div class="acoes-linha"><button class="btn btn-mini" data-mod="${esc(i.id)}" data-acao="aprovar">Aprovar</button>
      <button class="btn btn-perigo btn-mini" data-mod="${esc(i.id)}" data-acao="rejeitar">Rejeitar</button></div></td></tr>`).join("") || `<tr><td colspan="4">Nada na moderação.</td></tr>`}
    </tbody></table></div>`;
  app.querySelectorAll("[data-mod]").forEach((b) => b.addEventListener("click", async () => {
    await api(`/api/admin/moderacao/${encodeURIComponent(b.dataset.mod)}/${b.dataset.acao}`, { method: "POST" }); telaModeracao();
  }));
}

async function telaUsuarios() {
  mostrarMenu();
  const lista = await api("/api/admin/usuarios");
  app.innerHTML = `<h2>Usuários <em>cadastrados</em></h2>
    <p class="sub">${lista.length} cadastros (clientes, corretores e imobiliárias).</p>
    <div class="tabela-wrap"><table><thead><tr><th>Nome</th><th>Contato</th><th>Tipo</th><th>CRECI/Empresa</th><th>Ativo</th><th>Isento da taxa</th></tr></thead>
    <tbody>${lista.map((u) => `<tr><td><strong>${esc(u.nome)}</strong></td>
      <td>${esc(u.email)}<br><small>${esc(u.telefone)}</small></td><td>${esc(u.tipo)}</td>
      <td>${esc(u.creci)} ${esc(u.empresa)}</td>
      <td><button class="btn btn-contorno btn-mini" data-usu="${esc(u.id)}" data-campo="ativo" data-valor="${u.ativo ? 0 : 1}">${u.ativo ? "Bloquear" : "Ativar"}</button></td>
      <td><button class="btn btn-contorno btn-mini" data-usu="${esc(u.id)}" data-campo="isento" data-valor="${u.isento ? 0 : 1}">${u.isento ? "Remover isenção" : "Isentar"}</button></td></tr>`).join("") || `<tr><td colspan="6">Nenhum usuário ainda.</td></tr>`}
    </tbody></table></div>`;
  app.querySelectorAll("[data-usu]").forEach((b) => b.addEventListener("click", async () => {
    await api("/api/admin/usuarios/" + encodeURIComponent(b.dataset.usu), { method: "PUT", body: JSON.stringify({ [b.dataset.campo]: b.dataset.valor === "1" }) });
    telaUsuarios();
  }));
}

const ROTULO_NIVEL = { geral: "Geral (tudo)", editor: "Editor (imóveis, carrossel, e-mails, leads)", moderador: "Moderador (moderação e leads)" };
async function telaAdministradores() {
  mostrarMenu();
  const lista = await api("/api/admin/administradores");
  app.innerHTML = `<h2>Administradores do <em>painel</em></h2>
    <p class="sub">Pessoas da equipe com acesso ao painel. O e-mail é o login. Níveis: <strong>geral</strong> faz tudo (inclusive pagamentos, usuários, configurações e administradores); <strong>editor</strong> cuida de imóveis, carrossel, e-mails e leads; <strong>moderador</strong> aprova anúncios e trata leads. As permissões são conferidas no servidor.</p>
    <form class="formulario" id="formNovoAdmin" style="max-width:820px;margin-bottom:28px">
      <h3 style="margin-bottom:14px">+ Criar administrador</h3>
      <div class="duas">
        <div class="campo"><label>Nome *</label><input name="nome" required></div>
        <div class="campo"><label>E-mail (login) *</label><input name="email" type="email" required></div>
      </div>
      <div class="duas">
        <div class="campo"><label>Senha inicial (mín. 12 caracteres, letras e números) *</label><input name="senha" type="password" required autocomplete="new-password"></div>
        <div class="campo"><label>Nível de permissão</label><select name="nivel">
          ${Object.entries(ROTULO_NIVEL).map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}
        </select></div>
      </div>
      <button class="btn" type="submit">Criar administrador</button>
      <p class="erro" id="novoAdminErro"></p><p class="ok-msg" id="novoAdminOk"></p>
    </form>
    <div class="tabela-wrap"><table><thead><tr><th>Nome</th><th>Login</th><th>Nível</th><th>Ativo</th><th>Ações</th></tr></thead>
    <tbody>${lista.map((a) => `<tr><td><strong>${esc(a.nome)}</strong></td><td>${esc(a.email)}</td>
      <td><select data-nivel="${esc(a.id)}" style="padding:7px;border-radius:8px;background:var(--preto3);color:var(--texto);border:1px solid var(--linha)">
        ${Object.entries(ROTULO_NIVEL).map(([v, r]) => `<option value="${v}" ${v === a.nivel ? "selected" : ""}>${r}</option>`).join("")}
      </select></td>
      <td><span class="pilula ${a.ativo ? "ativo" : "inativo"}">${a.ativo ? "ativo" : "desativado"}</span></td>
      <td><div class="acoes-linha">
        <button class="btn btn-contorno btn-mini" data-admin-ativo="${esc(a.id)}" data-valor="${a.ativo ? 0 : 1}">${a.ativo ? "Desativar" : "Ativar"}</button>
        <button class="btn btn-perigo btn-mini" data-admin-remover="${esc(a.id)}">Remover</button>
      </div></td></tr>`).join("") || `<tr><td colspan="5">Nenhum administrador da equipe ainda. Só o administrador principal tem acesso.</td></tr>`}
    </tbody></table></div>`;
  document.getElementById("formNovoAdmin").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const adm = await api("/api/admin/administradores", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      document.getElementById("novoAdminOk").textContent = `✅ ${adm.nome} criado(a) como ${adm.nivel}. Login: ${adm.email}`;
      setTimeout(telaAdministradores, 900);
    } catch (err) { document.getElementById("novoAdminErro").textContent = err.message; }
  });
  app.querySelectorAll("[data-nivel]").forEach((sel) => sel.addEventListener("change", async () => {
    await api("/api/admin/administradores/" + encodeURIComponent(sel.dataset.nivel), { method: "PUT", body: JSON.stringify({ nivel: sel.value }) });
    telaAdministradores();
  }));
  app.querySelectorAll("[data-admin-ativo]").forEach((b) => b.addEventListener("click", async () => {
    await api("/api/admin/administradores/" + encodeURIComponent(b.dataset.adminAtivo), { method: "PUT", body: JSON.stringify({ ativo: b.dataset.valor === "1" }) });
    telaAdministradores();
  }));
  app.querySelectorAll("[data-admin-remover]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Remover este administrador do painel?")) return;
    await api("/api/admin/administradores/" + encodeURIComponent(b.dataset.adminRemover), { method: "DELETE" });
    telaAdministradores();
  }));
}

async function telaCarrossel() {
  mostrarMenu();
  const lista = await api("/api/admin/carrossel");
  app.innerHTML = `<div class="barra-acoes"><div><h2>Carrossel do <em>cabeçalho</em></h2>
    <p class="sub" style="margin:0">Slides animados do topo da home. Velocidade e liga/desliga em Configurações.</p></div>
    <button class="btn" id="btnNovoSlide">+ Novo slide</button></div>
    <div class="tabela-wrap"><table><thead><tr><th>Foto</th><th>Título</th><th>Ordem</th><th>Visível</th><th>Ações</th></tr></thead>
    <tbody>${lista.sort((a, b) => a.ordem - b.ordem).map((c) => `<tr>
      <td><img class="mini" src="${esc(c.foto)}" alt=""></td>
      <td><strong>${esc(c.titulo)}</strong><br><small>${esc(c.texto)} · ${esc(c.link)}</small></td>
      <td>${esc(c.ordem)}</td><td>${c.visivel ? "Sim" : "Não"}</td>
      <td><div class="acoes-linha"><button class="btn btn-contorno btn-mini" data-slide="${esc(c.id)}">Editar</button>
      <button class="btn btn-perigo btn-mini" data-slide-excluir="${esc(c.id)}">Excluir</button></div></td></tr>`).join("")}
    </tbody></table></div><div id="formSlideArea"></div>`;
  const formSlide = (c) => {
    c = c || { foto: "", titulo: "", texto: "", link: "#/imoveis", ordem: lista.length + 1, visivel: true };
    document.getElementById("formSlideArea").innerHTML = `<form class="formulario" id="formSlide" style="margin-top:24px">
      <h3 style="margin-bottom:14px">${c.id ? "Editar slide" : "Novo slide"}</h3>
      <div class="campo"><label>Foto (URL)</label><input name="foto" required value="${esc(c.foto)}"></div>
      <div class="campo"><label>Título</label><input name="titulo" value="${esc(c.titulo)}"></div>
      <div class="campo"><label>Texto</label><input name="texto" value="${esc(c.texto)}"></div>
      <div class="duas"><div class="campo"><label>Link</label><input name="link" value="${esc(c.link)}"></div>
      <div class="campo"><label>Ordem</label><input name="ordem" type="number" value="${esc(c.ordem)}"></div></div>
      <div class="campo"><label class="check-linha"><input type="checkbox" name="visivel" ${c.visivel ? "checked" : ""}> Visível</label></div>
      <button class="btn" type="submit">Salvar slide</button></form>`;
    document.getElementById("formSlide").addEventListener("submit", async (e) => {
      e.preventDefault();
      const dados = Object.fromEntries(new FormData(e.target));
      dados.visivel = e.target.visivel.checked;
      if (c.id) await api("/api/admin/carrossel/" + encodeURIComponent(c.id), { method: "PUT", body: JSON.stringify(dados) });
      else await api("/api/admin/carrossel", { method: "POST", body: JSON.stringify(dados) });
      telaCarrossel();
    });
  };
  document.getElementById("btnNovoSlide").addEventListener("click", () => formSlide(null));
  app.querySelectorAll("[data-slide]").forEach((b) => b.addEventListener("click", () => formSlide(lista.find((c) => c.id === b.dataset.slide))));
  app.querySelectorAll("[data-slide-excluir]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Excluir este slide?")) return;
    await api("/api/admin/carrossel/" + encodeURIComponent(b.dataset.slideExcluir), { method: "DELETE" }); telaCarrossel();
  }));
}

async function telaEmails() {
  mostrarMenu();
  const [templates, outbox] = await Promise.all([api("/api/admin/emails/templates"), api("/api/admin/emails/outbox")]);
  app.innerHTML = `<h2>E-mails do <em>portal</em></h2>
    <p class="sub">Templates editáveis (variáveis: {{nome}}, {{imovel_titulo}}, {{imovel_bairro}}, {{imovel_cidade}}, {{imovel_preco}}). Cada evento gera um e-mail na fila; o envio real usa a plataforma configurada (Resend/Zoho/SMTP) quando o portal estiver publicado — até lá, ficam na fila, sem envio falso.</p>
    ${templates.map((t) => `<form class="formulario" data-template="${esc(t.id)}" style="margin-bottom:18px">
      <h3 style="margin-bottom:12px">${esc(t.nome)}</h3>
      <div class="campo"><label>Assunto</label><input name="assunto" value="${esc(t.assunto)}"></div>
      <div class="campo"><label>Corpo</label><textarea name="corpo" rows="3">${esc(t.corpo)}</textarea></div>
      <div class="campo"><label class="check-linha"><input type="checkbox" name="ativo" ${t.ativo ? "checked" : ""}> Ativo</label></div>
      <button class="btn btn-contorno" type="submit">Salvar template</button>
      <span class="ok-msg"></span></form>`).join("")}
    <h2 style="margin-top:40px">Fila de envio</h2>
    <div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Para</th><th>Assunto</th><th>Status</th></tr></thead>
    <tbody>${outbox.map((e) => `<tr><td>${new Date(e.criadoEm).toLocaleString("pt-BR")}</td><td>${esc(e.para)}</td><td>${esc(e.assunto)}</td><td><span class="pilula">${esc(e.status)}</span></td></tr>`).join("") || `<tr><td colspan="4">Fila vazia.</td></tr>`}
    </tbody></table></div>`;
  app.querySelectorAll("[data-template]").forEach((form) => form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(form));
    dados.ativo = form.ativo.checked;
    await api("/api/admin/emails/templates/" + encodeURIComponent(form.dataset.template), { method: "PUT", body: JSON.stringify(dados) });
    form.querySelector(".ok-msg").textContent = "✅ Salvo.";
  }));
}

async function telaLeads() {
  mostrarMenu();
  const lista = await api("/api/admin/leads");
  app.innerHTML = `<h2>Leads / contatos recebidos</h2>
    <p class="sub">${lista.length} contatos pelo formulário do site.</p>
    <div class="tabela-wrap"><table><thead><tr><th>Data</th><th>Nome</th><th>Contato</th><th>Interesse</th><th>Mensagem</th><th>Status</th><th>Ações</th></tr></thead>
    <tbody>${lista.map((l) => `<tr><td>${new Date(l.criadoEm).toLocaleString("pt-BR")}</td>
      <td><strong>${esc(l.nome)}</strong></td><td>${esc(l.telefone)}<br><small>${esc(l.email)}</small></td>
      <td>${esc(l.interesse)}${l.imovel ? `<br><small>${esc(l.imovel)}</small>` : ""}</td>
      <td>${esc(l.mensagem) || "—"}</td><td><span class="pilula ${esc(l.status)}">${esc(l.status)}</span></td>
      <td><div class="acoes-linha">
        <a class="btn btn-verde btn-mini" target="_blank" rel="noopener" href="https://wa.me/${esc(l.telefone.replace(/\D/g, ""))}?text=${encodeURIComponent("Olá, " + l.nome + "! Aqui é a Nani, do Grupo Reis Imobiliário. Recebi seu contato pelo portal.")}">WhatsApp</a>
        <select data-status="${esc(l.id)}" style="padding:7px;border-radius:8px;background:var(--preto3);color:var(--texto);border:1px solid var(--linha)">
          ${["novo", "contatado", "qualificado", "visita", "proposta", "fechado", "perdido"].map((s) => `<option value="${s}" ${s === l.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <button class="btn btn-perigo btn-mini" data-excluir-lead="${esc(l.id)}">Excluir</button>
      </div></td></tr>`).join("") || `<tr><td colspan="7">Nenhum lead ainda.</td></tr>`}
    </tbody></table></div>`;
  app.querySelectorAll("[data-status]").forEach((s) => s.addEventListener("change", async () => {
    await api("/api/admin/leads/" + encodeURIComponent(s.dataset.status), { method: "PUT", body: JSON.stringify({ status: s.value }) }); telaLeads();
  }));
  app.querySelectorAll("[data-excluir-lead]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Excluir este lead?")) return;
    await api("/api/admin/leads/" + encodeURIComponent(b.dataset.excluirLead), { method: "DELETE" }); telaLeads();
  }));
}

async function telaConfig() {
  mostrarMenu();
  const c = await api("/api/admin/config");
  const campo = (nome, rotulo, valor, tipo = "text") => `<div class="campo"><label>${rotulo}</label><input name="${nome}" type="${tipo}" ${tipo === "number" ? 'step="any"' : ""} value="${esc(valor ?? "")}"></div>`;
  app.innerHTML = `<h2>Configurações do site</h2>
    <p class="sub">Informações exibidas no portal público, taxa de publicação, Pix, carrossel e Projeto Casa Própria.</p>
    <form class="formulario" id="formConfig" style="max-width:820px">
      ${campo("nome", "Nome da empresa", c.nome)}
      <div class="duas">${campo("whatsapp", "WhatsApp (só números, com DDI)", c.whatsapp)}${campo("whatsappExibicao", "WhatsApp (exibição)", c.whatsappExibicao)}</div>
      ${campo("email", "E-mail", c.email, "email")}
      ${campo("cidade", "Cidade / área de atuação", c.cidade)}
      ${campo("heroTitulo", "Título principal", c.heroTitulo)}
      <div class="campo"><label>Subtítulo</label><textarea name="heroSubtitulo" rows="2">${esc(c.heroSubtitulo)}</textarea></div>
      <h3 style="margin:22px 0 12px">Publicação de anunciantes</h3>
      <div class="duas">${campo("taxaPublicacao", "Taxa por publicação (R$)", c.taxaPublicacao, "number")}${campo("pixChave", "Chave Pix (preencher antes de publicar)", c.pixChave)}</div>
      <div class="campo"><label>Instruções de pagamento</label><textarea name="pixInstrucoes" rows="2">${esc(c.pixInstrucoes)}</textarea></div>
      <h3 style="margin:22px 0 12px">Carrossel do cabeçalho</h3>
      <div class="duas">
        <div class="campo"><label class="check-linha"><input type="checkbox" name="carrosselAtivo" ${c.carrosselAtivo !== false ? "checked" : ""}> Carrossel ligado</label></div>
        ${campo("carrosselVelocidade", "Velocidade (segundos por slide)", c.carrosselVelocidade, "number")}
      </div>
      <h3 style="margin:22px 0 12px">Projeto Casa Própria (rodapé)</h3>
      ${campo("casaPropriaTitulo", "Título da página", c.casaPropriaTitulo)}
      <div class="campo"><label>Texto (sem prometer entrada nem data)</label><textarea name="casaPropriaTexto" rows="4">${esc(c.casaPropriaTexto)}</textarea></div>
      ${campo("casaPropriaVideo", "Vídeo explicativo do YouTube (link)", c.casaPropriaVideo)}
      ${campo("casaPropriaVisitaVirtualVideo", "Vídeo de apresentação da Casa Própria — vídeo (link)", c.casaPropriaVisitaVirtualVideo)}
      <div class="campo"><label>Texto do vídeo de apresentação (sem prometer entrada, contemplação ou prazo)</label><textarea name="casaPropriaVisitaVirtualTexto" rows="3">${esc(c.casaPropriaVisitaVirtualTexto || "")}</textarea></div>
      <h3 style="margin:22px 0 12px">Envio de e-mails</h3>
      <div class="duas">
        <div class="campo"><label>Plataforma</label><select name="emailPlataforma">
          ${["resend", "zoho", "smtp", "outra"].map((p) => `<option value="${p}" ${p === c.emailPlataforma ? "selected" : ""}>${p}</option>`).join("")}</select></div>
        ${campo("emailRemetente", "Remetente", c.emailRemetente, "email")}
      </div>
      ${campo("emailResponderPara", "Responder para", c.emailResponderPara, "email")}
      <button class="btn" type="submit">Salvar configurações</button>
      <p class="ok-msg" id="configOk"></p>
    </form>
    <h2 style="margin-top:48px">Trocar senha do admin</h2>
    <form class="formulario" id="formSenha" style="margin-top:16px">
      <div class="campo"><label>Senha atual</label><input name="atual" type="password" required autocomplete="current-password"></div>
      <div class="campo"><label>Nova senha (mín. 12 caracteres, letras e números)</label><input name="nova" type="password" required autocomplete="new-password"></div>
      <button class="btn btn-contorno" type="submit">Trocar senha (encerra sessões)</button>
      <p class="ok-msg" id="senhaOk"></p><p class="erro" id="senhaErro"></p>
    </form>`;
  document.getElementById("formConfig").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.target));
    dados.carrosselAtivo = e.target.carrosselAtivo.checked;
    await api("/api/admin/config", { method: "PUT", body: JSON.stringify(dados) });
    document.getElementById("configOk").textContent = "✅ Configurações salvas.";
  });
  document.getElementById("formSenha").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/admin/senha", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      alert("Senha alterada. Faça login novamente."); telaLogin();
    } catch (err) { document.getElementById("senhaErro").textContent = err.message; }
  });
}

telaLogin().catch((e) => { app.innerHTML = `<div class="vazio">Erro ao carregar o painel: ${esc(e.message)}</div>`; });
