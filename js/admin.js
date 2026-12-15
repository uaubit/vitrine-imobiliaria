// Painel administrativo do Portal Grupo Reis
const app = document.getElementById("adminApp");
const menu = document.getElementById("menuAdmin");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtPreco = (i) => i.preco.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) + (i.finalidade === "aluguel" ? "/mês" : "");
const ROTULO_TIPO = { casa: "Casa", apartamento: "Apartamento", lote: "Lote", loja: "Loja", cobertura: "Cobertura" };

async function api(rota, opcoes = {}) {
  const r = await fetch(rota, { headers: { "Content-Type": "application/json" }, ...opcoes });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || "Erro " + r.status);
  return dados;
}

// ---------- login / primeiro acesso ----------
async function telaLogin() {
  menu.style.display = "none";
  const status = await api("/api/admin/status");
  if (status.logado) return telaResumo();
  const primeiro = !status.configurado;
  app.innerHTML = `
  <div class="login-caixa">
    <img src="assets/logo-gri.jpg" alt="Grupo Reis">
    <h2>${primeiro ? "Primeiro acesso" : "Painel Administrativo"}</h2>
    <p>${primeiro ? "Crie o usuário e a senha do administrador do portal." : "Entre para gerenciar imóveis, leads e configurações."}</p>
    <form id="formLogin">
      <div class="campo"><label>Usuário</label><input name="usuario" required autocomplete="username" placeholder="admin"></div>
      <div class="campo"><label>Senha ${primeiro ? "(mín. 8 caracteres)" : ""}</label><input name="senha" type="password" required autocomplete="${primeiro ? "new-password" : "current-password"}"></div>
      <button class="btn" style="width:100%" type="submit">${primeiro ? "Criar acesso e entrar" : "Entrar"}</button>
      <p class="erro" id="loginErro"></p>
    </form>
  </div>`;
  document.getElementById("formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.target));
    try {
      await api(primeiro ? "/api/admin/setup" : "/api/admin/login", { method: "POST", body: JSON.stringify(dados) });
      telaResumo();
    } catch (err) { document.getElementById("loginErro").textContent = err.message; }
  });
}

function mostrarMenu() {
  menu.style.display = "flex";
  api("/api/admin/resumo").then((r) => {
    const badge = document.getElementById("badgeLeads");
    badge.style.display = r.leadsNovos ? "inline-block" : "none";
    badge.textContent = r.leadsNovos;
  }).catch(() => {});
}
menu.addEventListener("click", (e) => {
  const aba = e.target.dataset?.aba;
  if (!aba) return;
  e.preventDefault();
  ({ resumo: telaResumo, imoveis: telaImoveis, leads: telaLeads, config: telaConfig })[aba]();
});
document.getElementById("btnSair").addEventListener("click", async (e) => {
  e.preventDefault();
  await api("/api/admin/logout", { method: "POST" }).catch(() => {});
  telaLogin();
});

// ---------- resumo ----------
async function telaResumo() {
  mostrarMenu();
  const r = await api("/api/admin/resumo");
  app.innerHTML = `
    <h2>Resumo do <em>portal</em></h2>
    <p class="sub">Visão rápida dos imóveis anunciados e dos contatos recebidos pelo site.</p>
    <div class="cartoes-resumo">
      <div class="cartao-resumo"><strong>${r.imoveis}</strong><span>Imóveis cadastrados</span></div>
      <div class="cartao-resumo"><strong>${r.ativos}</strong><span>Anúncios ativos</span></div>
      <div class="cartao-resumo"><strong>${r.leads}</strong><span>Leads recebidos</span></div>
      <div class="cartao-resumo"><strong>${r.leadsNovos}</strong><span>Leads novos</span></div>
    </div>
    <p>
      <button class="btn" onclick="telaImoveis()">Gerenciar imóveis</button>
      <button class="btn btn-contorno" onclick="telaLeads()">Ver leads</button>
      <button class="btn btn-contorno" onclick="telaConfig()">Configurações</button>
    </p>`;
}

// ---------- imóveis (CRUD) ----------
async function telaImoveis() {
  mostrarMenu();
  const lista = await api("/api/admin/imoveis");
  app.innerHTML = `
    <div class="barra-acoes">
      <div><h2>Imóveis</h2><p class="sub" style="margin:0">${lista.length} cadastrados</p></div>
      <button class="btn" id="btnNovo">+ Novo imóvel</button>
    </div>
    <div class="tabela-wrap"><table>
      <thead><tr><th>Foto</th><th>Imóvel</th><th>Finalidade</th><th>Preço</th><th>Status</th><th>Ações</th></tr></thead>
      <tbody>${lista.map((i) => `
        <tr>
          <td>${i.foto ? `<img class="mini" src="${esc(i.foto)}" alt="">` : "—"}</td>
          <td><strong>${esc(i.titulo)}</strong><br><small>${esc(i.id)} · ${ROTULO_TIPO[i.tipo] || esc(i.tipo)} · ${esc(i.bairro)}, ${esc(i.cidade)}${i.destaque ? " · ⭐ destaque" : ""}</small></td>
          <td>${i.finalidade === "venda" ? "Venda" : "Aluguel"}</td>
          <td>${fmtPreco(i)}</td>
          <td><span class="pilula ${esc(i.status)}">${esc(i.status)}</span></td>
          <td><div class="acoes-linha">
            <button class="btn btn-contorno btn-mini" data-editar="${esc(i.id)}">Editar</button>
            <button class="btn btn-perigo btn-mini" data-excluir="${esc(i.id)}">Excluir</button>
          </div></td>
        </tr>`).join("") || `<tr><td colspan="6">Nenhum imóvel cadastrado.</td></tr>`}
      </tbody></table></div>`;
  document.getElementById("btnNovo").addEventListener("click", () => formImovel(null));
  app.querySelectorAll("[data-editar]").forEach((b) =>
    b.addEventListener("click", () => formImovel(lista.find((i) => i.id === b.dataset.editar))));
  app.querySelectorAll("[data-excluir]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!confirm("Excluir este imóvel do portal?")) return;
      await api("/api/admin/imoveis/" + encodeURIComponent(b.dataset.excluir), { method: "DELETE" });
      telaImoveis();
    }));
}

function formImovel(i) {
  const novo = !i;
  i = i || { id: "", titulo: "", finalidade: "venda", tipo: "casa", preco: "", cidade: "Belo Horizonte", bairro: "", quartos: 0, banheiros: 0, vagas: 0, area: 0, foto: "", descricao: "", destaque: false, status: "ativo" };
  const sel = (v, atual) => v === atual ? "selected" : "";
  const fundo = document.createElement("div");
  fundo.className = "modal-fundo";
  fundo.innerHTML = `
  <div class="modal">
    <h3>${novo ? "Novo imóvel" : "Editar imóvel " + esc(i.id)}</h3>
    <form id="formImovel"><div class="grade-form">
      <div class="campo cheio"><label>Título *</label><input name="titulo" required value="${esc(i.titulo)}" placeholder="Ex.: Casa 3 quartos no Buritis"></div>
      <div class="campo"><label>Código</label><input name="id" value="${esc(i.id)}" ${novo ? "" : "readonly"} placeholder="Automático se vazio"></div>
      <div class="campo"><label>Preço (R$) *</label><input name="preco" type="number" min="0" step="any" required value="${esc(i.preco)}"></div>
      <div class="campo"><label>Finalidade</label><select name="finalidade">
        <option value="venda" ${sel("venda", i.finalidade)}>Venda</option>
        <option value="aluguel" ${sel("aluguel", i.finalidade)}>Aluguel</option></select></div>
      <div class="campo"><label>Tipo</label><select name="tipo">
        ${Object.entries(ROTULO_TIPO).map(([v, r]) => `<option value="${v}" ${sel(v, i.tipo)}>${r}</option>`).join("")}</select></div>
      <div class="campo"><label>Cidade</label><input name="cidade" value="${esc(i.cidade)}"></div>
      <div class="campo"><label>Bairro</label><input name="bairro" value="${esc(i.bairro)}"></div>
      <div class="campo"><label>Quartos</label><input name="quartos" type="number" min="0" value="${esc(i.quartos)}"></div>
      <div class="campo"><label>Banheiros</label><input name="banheiros" type="number" min="0" value="${esc(i.banheiros)}"></div>
      <div class="campo"><label>Vagas</label><input name="vagas" type="number" min="0" value="${esc(i.vagas)}"></div>
      <div class="campo"><label>Área (m²)</label><input name="area" type="number" min="0" step="any" value="${esc(i.area)}"></div>
      <div class="campo"><label>Status</label><select name="status">
        ${["ativo", "vendido", "alugado", "inativo"].map((s) => `<option value="${s}" ${sel(s, i.status)}>${s}</option>`).join("")}</select></div>
      <div class="campo"><label>Destaque na home</label>
        <label class="check-linha"><input type="checkbox" name="destaque" ${i.destaque ? "checked" : ""}> Mostrar em destaques</label></div>
      <div class="campo cheio"><label>Foto — URL ou enviar arquivo</label>
        <input name="foto" id="campoFoto" value="${esc(i.foto)}" placeholder="https://... ou envie um arquivo abaixo">
        <input type="file" id="arquivoFoto" accept="image/png,image/jpeg,image/webp" style="margin-top:8px">
        ${i.foto ? `<img class="foto-preview" id="fotoPreview" src="${esc(i.foto)}" alt="">` : `<img class="foto-preview" id="fotoPreview" style="display:none" alt="">`}
      </div>
      <div class="campo cheio"><label>Descrição</label><textarea name="descricao" rows="4">${esc(i.descricao)}</textarea></div>
    </div>
    <p class="erro" id="formErro"></p>
    <div class="rodape-form">
      <button type="button" class="btn btn-contorno" id="btnCancelar">Cancelar</button>
      <button type="submit" class="btn">${novo ? "Cadastrar imóvel" : "Salvar alterações"}</button>
    </div></form>
  </div>`;
  document.body.appendChild(fundo);
  const fechar = () => fundo.remove();
  fundo.querySelector("#btnCancelar").addEventListener("click", fechar);
  fundo.addEventListener("click", (e) => { if (e.target === fundo) fechar(); });

  fundo.querySelector("#arquivoFoto").addEventListener("change", (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = async () => {
      try {
        const r = await api("/api/admin/upload", { method: "POST", body: JSON.stringify({ nome: arquivo.name, dadosBase64: leitor.result }) });
        fundo.querySelector("#campoFoto").value = r.url;
        const prev = fundo.querySelector("#fotoPreview");
        prev.src = r.url; prev.style.display = "block";
      } catch (err) { fundo.querySelector("#formErro").textContent = err.message; }
    };
    leitor.readAsDataURL(arquivo);
  });

  fundo.querySelector("#formImovel").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(e.target));
    dados.destaque = e.target.destaque.checked;
    try {
      if (novo) await api("/api/admin/imoveis", { method: "POST", body: JSON.stringify(dados) });
      else await api("/api/admin/imoveis/" + encodeURIComponent(i.id), { method: "PUT", body: JSON.stringify(dados) });
      fechar(); telaImoveis();
    } catch (err) { fundo.querySelector("#formErro").textContent = err.message; }
  });
}

// ---------- leads ----------
async function telaLeads() {
  mostrarMenu();
  const lista = await api("/api/admin/leads");
  const fmtData = (iso) => new Date(iso).toLocaleString("pt-BR");
  app.innerHTML = `
    <h2>Leads / contatos recebidos</h2>
    <p class="sub">${lista.length} contatos pelo formulário do site.</p>
    <div class="tabela-wrap"><table>
      <thead><tr><th>Data</th><th>Nome</th><th>Contato</th><th>Interesse</th><th>Mensagem</th><th>Status</th><th>Ações</th></tr></thead>
      <tbody>${lista.map((l) => `
        <tr>
          <td>${fmtData(l.criadoEm)}</td>
          <td><strong>${esc(l.nome)}</strong></td>
          <td>${esc(l.telefone)}<br><small>${esc(l.email)}</small></td>
          <td>${esc(l.interesse)}${l.imovel ? `<br><small>${esc(l.imovel)}</small>` : ""}</td>
          <td>${esc(l.mensagem) || "—"}</td>
          <td><span class="pilula ${esc(l.status)}">${esc(l.status)}</span></td>
          <td><div class="acoes-linha">
            <a class="btn btn-verde btn-mini" target="_blank" rel="noopener"
               href="https://wa.me/${esc(l.telefone.replace(/\D/g, ""))}?text=${encodeURIComponent("Olá, " + l.nome + "! Aqui é a Nani, do Grupo Reis Imobiliário. Recebi seu contato pelo portal.")}">WhatsApp</a>
            <select data-status="${esc(l.id)}" style="padding:7px;border-radius:8px;background:var(--preto3);color:var(--texto);border:1px solid var(--linha)">
              ${["novo", "contatado", "fechado"].map((s) => `<option value="${s}" ${s === l.status ? "selected" : ""}>${s}</option>`).join("")}
            </select>
            <button class="btn btn-perigo btn-mini" data-excluir-lead="${esc(l.id)}">Excluir</button>
          </div></td>
        </tr>`).join("") || `<tr><td colspan="7">Nenhum lead recebido ainda.</td></tr>`}
      </tbody></table></div>`;
  app.querySelectorAll("[data-status]").forEach((s) =>
    s.addEventListener("change", async () => {
      await api("/api/admin/leads/" + encodeURIComponent(s.dataset.status), { method: "PUT", body: JSON.stringify({ status: s.value }) });
      telaLeads();
    }));
  app.querySelectorAll("[data-excluir-lead]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!confirm("Excluir este lead?")) return;
      await api("/api/admin/leads/" + encodeURIComponent(b.dataset.excluirLead), { method: "DELETE" });
      telaLeads();
    }));
}

// ---------- configurações ----------
async function telaConfig() {
  mostrarMenu();
  const c = await api("/api/admin/config");
  app.innerHTML = `
    <h2>Configurações do site</h2>
    <p class="sub">Informações exibidas no portal público.</p>
    <form class="formulario" id="formConfig">
      <div class="campo"><label>Nome da empresa</label><input name="nome" value="${esc(c.nome)}"></div>
      <div class="duas">
        <div class="campo"><label>WhatsApp (só números, com DDI)</label><input name="whatsapp" value="${esc(c.whatsapp)}" placeholder="558005900466"></div>
        <div class="campo"><label>WhatsApp (exibição)</label><input name="whatsappExibicao" value="${esc(c.whatsappExibicao)}" placeholder="0800 590 0466"></div>
      </div>
      <div class="campo"><label>E-mail</label><input name="email" type="email" value="${esc(c.email)}"></div>
      <div class="campo"><label>Cidade / área de atuação</label><input name="cidade" value="${esc(c.cidade)}"></div>
      <div class="campo"><label>Título principal (home)</label><input name="heroTitulo" value="${esc(c.heroTitulo)}"></div>
      <div class="campo"><label>Subtítulo (home)</label><textarea name="heroSubtitulo" rows="3">${esc(c.heroSubtitulo)}</textarea></div>
      <button class="btn" type="submit">Salvar configurações</button>
      <p class="ok-msg" id="configOk"></p>
    </form>

    <h2 style="margin-top:48px">Trocar senha do admin</h2>
    <form class="formulario" id="formSenha" style="margin-top:16px">
      <div class="campo"><label>Senha atual</label><input name="atual" type="password" required autocomplete="current-password"></div>
      <div class="campo"><label>Nova senha (mín. 8 caracteres)</label><input name="nova" type="password" required autocomplete="new-password"></div>
      <button class="btn btn-contorno" type="submit">Trocar senha</button>
      <p class="ok-msg" id="senhaOk"></p><p class="erro" id="senhaErro"></p>
    </form>`;
  document.getElementById("formConfig").addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/admin/config", { method: "PUT", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
    document.getElementById("configOk").textContent = "✅ Configurações salvas.";
  });
  document.getElementById("formSenha").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/api/admin/senha", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
      document.getElementById("senhaOk").textContent = "✅ Senha alterada.";
      document.getElementById("senhaErro").textContent = "";
      e.target.reset();
    } catch (err) { document.getElementById("senhaErro").textContent = err.message; }
  });
}

telaLogin().catch((e) => { app.innerHTML = `<div class="vazio">Erro ao carregar o painel: ${esc(e.message)}</div>`; });
