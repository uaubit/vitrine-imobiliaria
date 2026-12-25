/* Aplica o tema salvo antes da pintura (script externo: a CSP do servidor
   bloqueia script inline). Os botões de alternar são ligados em tema.js. */
(function () {
  try {
    var t = localStorage.getItem("gri-tema");
    if (t !== "claro" && t !== "escuro") {
      t = window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "escuro";
    }
    document.documentElement.dataset.theme = t;
  } catch (e) { document.documentElement.dataset.theme = "escuro"; }
})();
