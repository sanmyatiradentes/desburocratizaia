// DesburocratizaIA — service worker: deixa o site instalável e o conteúdo do dia disponível sem internet.
// Sempre busca a versão nova na rede; o cache só entra quando não há conexão. O chat (/api) nunca é guardado.
const CACHE = 'dbia-v12';
const BILHETES = 'dbia-bilhetes';  // pedido de abrir os cartões, deixado ao tocar na notificação
const BASE = ['/', '/css/hoje.css', '/js/hoje.js', '/js/app.js', '/js/notificacoes.js', '/conteudo/diario.js', '/conteudo/audios.js', '/assets/simbolo.svg', '/assets/icone-192.png'];
const SECOES = /#meu-dia-(leitura|ferramenta|lei|trilha)/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== BILHETES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('/')))
  );
});

// Lembretes diários (enviados por api/push/disparar no horário que a pessoa escolheu).
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = {body: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(m.title || 'Seu dia no DesburocratizaIA', {
    body: m.body || 'A leitura, a ferramenta e a lei de hoje já estão prontas.',
    icon: '/assets/icone-192.png',
    badge: '/assets/selo-96.png',
    tag: m.tag || 'dbia-dia',
    data: {url: m.url || '/?app=1#meu-dia'},
  }));
});

// O iPhone às vezes abre o app pela tela inicial, sem o endereço, ou só o traz para a frente:
// por isso o toque deixa um "bilhete" (BILHETES) que a página lê ao abrir ou ao voltar para a frente.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const alvo = new URL(e.notification.data && e.notification.data.url || '/#meu-dia', self.location.origin).href;
  const modo = (SECOES.exec(alvo) || [])[1] || (/#meu-dia/.test(alvo) ? 'tudo' : null);
  const bilhete = modo ? caches.open(BILHETES).then(c => c.put('/__abrir', new Response(JSON.stringify({modo, em: Date.now()}))))
    : Promise.resolve();
  e.waitUntil(bilhete.then(() => self.clients.matchAll({type: 'window', includeUncontrolled: true})).then(abertas => {
    for (const c of abertas) {
      if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
        c.postMessage({abrir: modo || 'tudo'});
        return c.focus();
      }
    }
    return self.clients.openWindow(alvo);
  }));
});
