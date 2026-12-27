// Choisit le thème clair ou sombre avant l'affichage, pour éviter un éclair blanc la nuit.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('theme');
  } catch (error) {
    // Stockage indisponible : on suit le réglage de l'iPhone.
  }
  var dark =
    theme === 'sombre' ||
    (theme !== 'clair' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'sombre' : 'clair';
  if (dark) document.querySelector('meta[name="theme-color"]').content = '#12162a';
})();
