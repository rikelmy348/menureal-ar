/* Aplica o tema antes de desenhar a página (evita piscar). Escuro é o padrão. */
(function () {
  var t = 'escuro';
  try { t = localStorage.getItem('vision:tema') || 'escuro'; } catch (e) { /* sem armazenamento: usa o padrão */ }
  if (t === 'sistema') t = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro';
  document.documentElement.setAttribute('data-tema', t);
})();
