// Atalho escondido ao painel (30/12/2026): 5 toques na logo OU toque
// longo (segurar ~0,9s) levam ao /admin (senha continua exigida).
// Sem link visível nas páginas públicas (pedido do Eudes).
// Correções vs. versão anterior: (1) janela entre toques de 2,5s e o timer
// de ida para a home NÃO zera o contador no meio da sequência (antes eram
// 700ms: toque mais espaçado recarregava/zerava e nunca chegava a 5);
// (2) pointerdown para o toque longo, sem depender só do click;
// (3) arquivo versionado no HTML (?v=) para furar o cache do JS antigo.
(function () {
  var marca = document.getElementById("marcaLogo");
  if (!marca) return;
  var JANELA_TOQUES = 2500;   // intervalo máximo entre um toque e outro
  var ESPERA_HOME = 1200;     // clique normal: espera p/ ver se vem mais toque
  var TOQUE_LONGO = 900;      // segurar a logo por ~0,9s abre o painel
  var toques = 0, ultimoToque = 0, timerHome = null, timerLongo = null, longoDisparou = false;

  function irAdmin() {
    toques = 0;
    clearTimeout(timerHome);
    location.href = "/admin";
  }
  function agendarHome() {
    clearTimeout(timerHome);
    // Com 2+ toques a pessoa provavelmente está tentando o atalho:
    // espera a janela inteira antes de desistir e ir para a home.
    var espera = toques >= 2
      ? Math.max(ESPERA_HOME, ultimoToque + JANELA_TOQUES - Date.now())
      : ESPERA_HOME;
    timerHome = setTimeout(function () {
      toques = 0;
      if (location.pathname !== "/" || (location.hash && location.hash !== "#/")) location.href = "/";
      else window.scrollTo({ top: 0, behavior: "smooth" });
    }, espera);
  }

  marca.addEventListener("pointerdown", function () {
    longoDisparou = false;
    clearTimeout(timerLongo);
    timerLongo = setTimeout(function () { longoDisparou = true; irAdmin(); }, TOQUE_LONGO);
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) {
    marca.addEventListener(ev, function () { clearTimeout(timerLongo); });
  });
  // Segurar a logo no celular não pode abrir menu de imagem/link.
  marca.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  marca.addEventListener("click", function (e) {
    e.preventDefault();
    if (longoDisparou) return; // já foi para o painel pelo toque longo
    var agora = Date.now();
    toques = agora - ultimoToque <= JANELA_TOQUES ? toques + 1 : 1;
    ultimoToque = agora;
    if (toques >= 5) { irAdmin(); return; }
    agendarHome();
  });
})();
