// Aplicativo: instala o site no aparelho e guarda o mapa da cidade para usar sem internet.
// É o mesmo arquivo nos sites de Belo Horizonte e de São José. Sem internet, quem responde é o sw.js.
(function (S) {
  const $ = id => document.getElementById(id), OFM = 'https://tiles.openfreemap.org', PERTO = 14, LONGE = 8;
  const pode = /^http/.test(location.protocol) && window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
  S.instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!pode) return document.querySelectorAll('[data-app]').forEach(e => { e.hidden = true; }); // o arquivo único do celular não instala

  const RAIZ = new URL('./', location.href.split('#')[0].split('?')[0]).href, SITE = new URL(RAIZ).pathname.replace(/\W+/g, '-');
  const CASCA = 'site' + SITE, FORA = 'fora' + SITE, MAPA = 'mapa' + SITE, NOTA = 'app' + SITE;
  const dados = $('app').dataset, CAIXAS = JSON.parse(dados.caixas), ESTILOS = dados.estilos.split(' ');
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  // ---------------------------------------------------------------- instalar
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1, android = /Android/.test(navigator.userAgent);
  document.querySelectorAll('#app [data-so]').forEach(e => { e.hidden = S.instalado || (iphone ? e.dataset.so !== 'iphone' : android && e.dataset.so !== 'android'); });
  $('app-ja').hidden = !S.instalado;
  $('app-antes').hidden = S.instalado;
  let convite;
  window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); convite = ev; $('app-instalar').hidden = false; if (android) document.querySelector('#app [data-so=android]').hidden = true; });
  window.addEventListener('appinstalled', () => { convite = null; $('app-instalar').hidden = true; $('app-ja').textContent = 'Instalado. Abra pelo ícone na tela inicial.'; $('app-ja').hidden = false; });
  $('app-instalar').addEventListener('click', async () => { if (!convite) return; const c = convite; convite = null; $('app-instalar').hidden = true; await c.prompt(); });

  // ---------------------------------------------------------------- guardar
  let parar;
  async function buscar(url) {
    for (let vez = 0; ; vez++) {
      try {
        const r = await fetch(url, { signal: parar && parar.signal });
        if (!r.ok) throw new Error(`${r.status} em ${url}`);
        return r;
      } catch (e) {
        if (vez > 1 || e.name === 'AbortError') throw e;
        await new Promise(ok => setTimeout(ok, 700 * (vez + 1)));
      }
    }
  }
  /** Lê o conteúdo inteiro antes de guardar, para nunca ficar um pedaço cortado. Devolve o tamanho. */
  async function guardar(cache, url, chave = url) {
    const r = await buscar(url), corpo = await r.arrayBuffer();
    await cache.put(chave, new Response(corpo, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } }));
    return corpo.byteLength;
  }
  /** Vários de uma vez. O OpenFreeMap pede no máximo 4 ao mesmo tempo. */
  async function emFila(lista, fazer) {
    let k = 0;
    await Promise.all([0, 1, 2, 3].map(async () => { while (k < lista.length) await fazer(lista[k++]); }));
  }
  /** O site em si, a biblioteca do mapa, as letras e o estilo do mapa: o que cabe guardar sem perguntar. */
  async function guardarSite() {
    const casca = await caches.open(CASCA), fora = await caches.open(FORA), daqui = new Set([RAIZ, RAIZ + 'dados/ruas.js']), deFora = new Set();
    for (const e of document.querySelectorAll('script[src],link[rel=stylesheet],link[rel=manifest],link[rel=apple-touch-icon]')) { const u = e.src || e.href; (u.startsWith(RAIZ) ? daqui : deFora).add(u.startsWith(RAIZ) ? u.split('?')[0] : u); }
    await emFila([...daqui], u => guardar(casca, u));
    for (const u of deFora) {
      await guardar(fora, u);
      if (!u.includes('fonts.googleapis.com')) continue;
      const css = await (await fora.match(u)).text();
      for (const [, letra] of css.matchAll(/\/\* latin \*\/[^}]*?url\(([^)]+)\)/g)) await guardar(fora, letra);
    }
    const mapa = new Set([OFM + '/planet']);
    for (const nome of ESTILOS) {
      const url = `${OFM}/styles/${nome}`;
      await guardar(fora, url);
      const e = await (await fora.match(url)).json();
      for (const fim of ['.json', '.png', '@2x.json', '@2x.png']) mapa.add(e.sprite + fim);
      for (const l of ['Regular', 'Bold', 'Italic']) for (const f of ['0-255', '256-511', '8192-8447']) mapa.add(e.glyphs.replace('{fontstack}', `Noto%20Sans%20${l}`).replace('{range}', f));
    }
    await emFila([...mapa], u => guardar(fora, u));
  }
  /** Os pedaços do mapa que cobrem a cidade, do mais longe ao mais perto. */
  function ladrilhos() {
    const l = new Set(), col = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z), lin = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
    for (let z = LONGE; z <= PERTO; z++) for (const [o, s, e, n] of CAIXAS) for (let x = col(o, z); x <= col(e, z); x++) for (let y = lin(n, z); y <= lin(s, z); y++) l.add(`${z}/${x}/${y}`);
    return [...l];
  }

  // ---------------------------------------------------------------- tela
  const lembrar = v => { try { v ? localStorage.setItem(NOTA, JSON.stringify(v)) : localStorage.removeItem(NOTA); } catch { /* sem memória no aparelho */ } };
  const lembrado = () => { try { return JSON.parse(localStorage.getItem(NOTA)); } catch { return null; } };
  const dizer = t => { $('app-estado').textContent = t; };
  async function mostrar() {
    const tem = await caches.has(MAPA) && (await (await caches.open(MAPA)).keys()).length >= ladrilhos().length, v = lembrado();
    $('app-baixar').textContent = tem ? 'Baixar de novo' : 'Baixar o mapa';
    $('app-baixar').classList.toggle('vazado', tem);
    $('app-apagar').hidden = !tem;
    dizer(tem ? `Mapa guardado${v ? ` em ${new Date(v.em).toLocaleDateString('pt-BR')}, com ${v.mb} MB` : ''}. Já dá para usar sem internet.` : '');
  }
  async function baixar() {
    parar = new AbortController();
    const l = ladrilhos(), barra = $('app-barra'), b = $('app-baixar');
    let n = 0, bytes = 0;
    barra.hidden = false; barra.removeAttribute('value'); b.textContent = 'Parar'; b.classList.add('vazado'); $('app-apagar').hidden = true;
    dizer('Guardando o site…');
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // pede para o aparelho não apagar sozinho
      await guardarSite();
      const { tiles: [modelo] } = await (await buscar(OFM + '/planet')).json(), cache = await caches.open(MAPA);
      await emFila(l, async t => {
        const [z, x, y] = t.split('/');
        const q = await guardar(cache, modelo.replace('{z}', z).replace('{x}', x).replace('{y}', y), `${OFM}/planet/${t}`);
        bytes += q; // em duas linhas: com quatro ao mesmo tempo, somar direto perderia parte
        barra.value = ++n / l.length;
        dizer(`Baixando o mapa: ${Math.round(n / l.length * 100)}%`);
      });
      lembrar({ em: Date.now(), mb: Math.round(bytes / 1e6) });
      await mostrar();
    } catch (e) {
      const parou = parar.signal.aborted;
      parar.abort();
      await mostrar();
      dizer(parou ? 'Parado. Toque em "Baixar o mapa" para tentar de novo.' : e.name === 'QuotaExceededError' ? 'Não há espaço no aparelho. Libere uns 100 MB e tente de novo.' : 'A internet falhou no meio. Tente de novo.');
    }
    parar = null;
    barra.hidden = true;
  }
  $('app-baixar').addEventListener('click', () => parar ? parar.abort() : baixar());
  $('app-apagar').addEventListener('click', async () => { await caches.delete(MAPA); lembrar(null); await mostrar(); dizer('Mapa apagado.'); });
  mostrar();
  // No aplicativo, o site fica guardado sem ninguém pedir. O mapa, que é maior, só pelo botão.
  if (S.instalado) window.addEventListener('load', () => setTimeout(() => { if (navigator.onLine && !parar) guardarSite().catch(() => {}); }, 6000));
})(window.BH || window.SJC);
