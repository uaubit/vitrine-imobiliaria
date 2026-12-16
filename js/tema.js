/* Modo claro/escuro: escolha salva no navegador; sem escolha, segue o aparelho. */
(function () {
  var CHAVE = "gri-tema";
  function salvo() {
    try { var t = localStorage.getItem(CHAVE); return (t === "claro" || t === "escuro") ? t : null; }
    catch (e) { return null; }
  }
  function aparelho() {
    return (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches) ? "claro" : "escuro";
  }
  function aplicar(tema) {
    document.documentElement.dataset.theme = tema;
    document.querySelectorAll("[data-tema-alternar]").forEach(function (b) {
      var icone = tema === "claro" ? "\u263E" : "\u2600";
      if (b.classList.contains("tema-menu")) b.textContent = icone + (tema === "claro" ? " Modo escuro" : " Modo claro");
      else b.textContent = icone;
      b.setAttribute("aria-label", tema === "claro" ? "Mudar para modo escuro" : "Mudar para modo claro");
      b.setAttribute("aria-pressed", tema === "claro" ? "true" : "false");
    });
  }
  aplicar(salvo() || aparelho());
  document.querySelectorAll("[data-tema-alternar]").forEach(function (b) {
    b.addEventListener("click", function () {
      var novo = document.documentElement.dataset.theme === "claro" ? "escuro" : "claro";
      try { localStorage.setItem(CHAVE, novo); } catch (e) {}
      aplicar(novo);
    });
  });
  if (window.matchMedia) {
    matchMedia("(prefers-color-scheme: light)").addEventListener("change", function () {
      if (!salvo()) aplicar(aparelho());
    });
  }
})();
