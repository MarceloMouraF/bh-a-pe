// Responde pelo site quando falta internet. É o mesmo arquivo nos sites de Belo Horizonte e de São José.
// Com internet, tudo vem da rede como sempre, então uma versão nova aparece sem precisar mexer aqui.
// Quem baixa o mapa da cidade é o js/instalar.js; aqui ele só é lido.
const SITE = new URL(self.registration.scope).pathname.replace(/\W+/g, '-');
const CASCA = 'site' + SITE, FORA = 'fora' + SITE, MAPA = 'mapa' + SITE;
const ESPERA = 3500, LADRILHO = /^\/planet\/[^/]+\/(\d+\/\d+\/\d+)\.pbf$/;
let pressa = 0; // depois de uma falha ou demora da rede, vale a cópia guardada até esta hora

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', ev => ev.waitUntil(self.clients.claim()));

async function redePrimeiro(pedido, chave, nome, guardar) {
  const cache = await caches.open(nome);
  const rede = fetch(pedido).then(r => { if (guardar && r.ok) { const c = r.clone(); cache.put(chave, c).catch(() => {}); } return r; });
  rede.catch(() => {});
  if (Date.now() < pressa) { const g = await cache.match(chave); if (g) return g; }
  try {
    return await Promise.race([rede, new Promise((_, erro) => setTimeout(erro, ESPERA))]);
  } catch {
    const g = await cache.match(chave);
    if (!g) return rede;
    pressa = Date.now() + 60000;
    return g;
  }
}
const guardadoPrimeiro = async (pedido, chave, nome) => await (await caches.open(nome)).match(chave) || fetch(pedido);

self.addEventListener('fetch', ev => {
  const p = ev.request, u = new URL(p.url);
  if (p.method !== 'GET') return;
  if (u.origin === location.origin) {
    if (!p.url.startsWith(self.registration.scope)) return;
    const chave = p.mode === 'navigate' ? self.registration.scope : u.origin + u.pathname;
    return ev.respondWith(redePrimeiro(p, chave, CASCA, true));
  }
  if (u.host === 'tiles.openfreemap.org') {
    const t = u.pathname.match(LADRILHO);
    return ev.respondWith(t ? guardadoPrimeiro(p, `${u.origin}/planet/${t[1]}`, MAPA).catch(() => new Response(null, { status: 404 })) : redePrimeiro(p, u.href, FORA));
  }
  if (/^(unpkg\.com|fonts\.(googleapis|gstatic)\.com)$/.test(u.host)) ev.respondWith(guardadoPrimeiro(p, u.href, FORA));
});
