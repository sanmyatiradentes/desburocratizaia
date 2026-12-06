// DesburocratizaIA — instalação como app no celular/computador.
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }

  var pedido = null;  // evento do Chrome/Android que abre a instalação
  var instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function mostrar(sim) { document.querySelectorAll('.btn-instalar').forEach(function (b) { b.hidden = !sim; }); }

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pedido = e; mostrar(true); });
  window.addEventListener('appinstalled', function () { pedido = null; mostrar(false); });

  document.addEventListener('click', function (e) {
    if (e.target.closest('.btn-instalar')) {
      if (pedido) { pedido.prompt(); pedido.userChoice.then(function () { pedido = null; mostrar(false); }); }
      else document.getElementById('ajuda-instalar').hidden = false;  // iPhone: passo a passo
    }
    if (e.target.closest('[data-fechar-ajuda]')) document.getElementById('ajuda-instalar').hidden = true;
  });

  // No iPhone não existe o aviso automático: o botão mostra o passo a passo.
  document.addEventListener('DOMContentLoaded', function () { mostrar(!instalado && ios); });
})();
