// Página de rotas, a pé, de bicicleta ou de carro: as formas de fazer uma rota, o resultado, o perfil de ladeiras e a exportação.
// As contas ficam em caminhos.js.
(function (S) {
  const $ = id => document.getElementById(id), esc = S.esc, num = S.num, plural = S.plural;
  const ICONES = {
    montar: '<path d="M5 19c6 0 3-7 7-7s1-7 7-7"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/>',
    sugerir: '<path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16v4M17 18h4"/>',
    lugares: '<path d="M12 21s6.500-5.700 6.500-10.700a6.500 6.500 0 1 0-13 0C5.500 15.300 12 21 12 21z"/><circle cx="12" cy="10.300" r="2.300"/>',
    ate: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    prontas: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    arquivo: '<path d="M12 15V4M8 8l4-4 4 4M5 14v5h14v-5"/>',
    pe: '<circle cx="13" cy="4.500" r="1.800"/><path d="M9 21l2.500-6.500L9.500 12l1-4.500L14 9l3 2M11 7.500 7.500 9.500 7 13M12 14.500l3 2.500 1 4"/>',
    bike: '<circle cx="6" cy="16" r="3.800"/><circle cx="18" cy="16" r="3.800"/><path d="M6 16l4-7h5.500L18 16M10 9l3 7H6M15.500 9l-1-3H17M8.500 6.500h3"/>',
    carro: '<path d="M4 17v-4l2-6h12l2 6v4zM4 13h16M7 17v2M17 17v2M7.500 15h.01M16.500 15h.01"/>',
    pin: '<path d="M12 21s6.500-5.700 6.500-10.700a6.500 6.500 0 1 0-13 0C5.500 15.300 12 21 12 21z"/><circle cx="12" cy="10.300" r="2.300"/>',
  };
  const MODOS = {
    ate: ['Ir de um lugar a outro', 'Pelo caminho com menos ladeira.'],
    lugares: ['Passar por lugares', 'Um rolê de botecos, por exemplo.'],
    sugerir: ['Receber uma sugestão', 'Diga os km e o que quer ver.'],
    montar: ['Montar no mapa', 'Toque no mapa e veja os km na hora.'],
    prontas: ['Rotas prontas', 'Para sair agora, com km e subidas.'],
    arquivo: ['Ver uma rota já feita', 'Abra o arquivo do relógio ou do Strava.'],
    carro: ['O que tem por perto', 'Escolha um ponto e uma distância.'],
  };
  const VEL = { de: 10, ate: 30, padrao: 15 }; // km/h no plano
  const PACE = { de: 210, ate: 600, passo: 5, padrao: 390 }; // segundos por km
  const minSeg = m => { const s = Math.round(m * 60), h = Math.floor(s / 3600), d = n => String(n).padStart(2, '0'); return h ? `${h}:${d(Math.floor(s / 60) % 60)}:${d(s % 60)}` : `${Math.floor(s / 60)}:${d(s % 60)}`; };
  // Pace, velocidade e "a pé ou de bike" ficam guardados no aparelho. Sem memória, valem só para esta visita.
  const lerNumero = (k, l) => { try { const v = +localStorage.getItem(k); return v >= l.de && v <= l.ate ? v : l.padrao; } catch { return l.padrao; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem memória no aparelho */ } };
  const MAIS_PARADAS = 9; // o que cabe em um link do Google Maps
  const CURTOS = { carro: 'Por perto', montar: 'Sua rota', sugerir: 'Sugestão', lugares: 'Lugares', ate: 'Ida', prontas: 'Prontas', arquivo: 'Seu trajeto' };
  const E = { modo: '', tela: 'pedido', de: null, ate: null, pontos: [], volta: 'fechar', entre: '', ranking: ['bares', 'historia'], km: 5, voltar: true, subida: '', escolhidas: [], tema: 'bares', quantos: 6, menosSubida: false, aMais: .25, opcoes: [], atual: 0, nome: '', pace: lerNumero('bh-pace', PACE), ladeiras: true,
    bike: !!lerNumero('bh-bike', { de: 1, ate: 1, padrao: 0 }), vel: lerNumero('bh-vel', VEL), outroKm: 5, ciclovias: false, ver: new Set([0, 1, 2, 3]), apoio: false, nomes: null, raio: 2, tipos: [...S.TIPOS], paradas: [] };
  if (E.bike) { E.km = 15; E.ciclovias = true; } else E.outroKm = 15;
  let R = null, mapa, camadas, nomes = () => {}, pronto = false, marcas = [], conta = 0, balao;
  const celular = () => matchMedia('(max-width:860px)').matches;
  const atual = () => E.opcoes[E.atual] || null;
  const tempo = m => m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(Math.round(m) / 60)} h ${String(Math.round(m) % 60).padStart(2, '0')}`;
  const metrosOuKm = m => m < 950 ? num(Math.round(m / 10) * 10) + ' m' : num(m / 1000, 1) + ' km';

  // ---------------------------------------------------------------- mapa
  const { col, ponto } = S, linha = (c, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: c } });
  function criarMapa() {
    if (mapa) return mapa.resize();
    mapa = S.criarMapa('mapa-rotas', t => avisar(t), { fitBoundsOptions: { padding: { ...margem(), top: 30 } } });
    camadas = S.camadas(mapa, { aoAbrir: () => { if (celular()) gaveta(false); },
      grupos: () => [{ titulo: 'Lugares', itens: S.itensLugares(E.ver, E.apoio) },
        { titulo: 'Cidade', itens: [...(E.modo === 'carro' ? [] : [S.ITEM_LADEIRAS(E.ladeiras)]), S.ITEM_CICLOVIAS(E.ciclovias), S.ITEM_NOMES(E.nomes ?? livre())] }],
      mudar: (k, sim) => { if (/^t\d/.test(k)) E.ver[sim ? 'add' : 'delete'](+k[1]); else E[k] = sim; desenhar(); } });
    mapa.on('style.load', () => {
      S.camadaLadeiras(mapa);
      S.camadaCiclovias(mapa);
      S.camadaApoio(mapa);
      for (const id of ['raio', 'areas', 'outras', 'rota', 'faixas', 'vistos', 'kms', 'cursor']) mapa.addSource(id, { type: 'geojson', data: col([]) });
      mapa.addSource('lugares', { type: 'geojson', data: S.pontos() });
      mapa.addLayer({ id: 'raio', type: 'fill', source: 'raio', paint: { 'fill-color': '#1f5fbf', 'fill-opacity': .09 } });
      mapa.addLayer({ id: 'raio-linha', type: 'line', source: 'raio', paint: { 'line-color': '#1f5fbf', 'line-width': 2.5 } });
      mapa.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': '#2f8a4f', 'fill-opacity': .22 } });
      const larga = (a, b) => ['interpolate', ['linear'], ['zoom'], 11, a, 16, b], canto = { 'line-join': 'round', 'line-cap': 'round' };
      mapa.addLayer({ id: 'outras', type: 'line', source: 'outras', layout: canto, paint: { 'line-color': '#5c6474', 'line-width': larga(3, 5), 'line-opacity': .7 } });
      mapa.addLayer({ id: 'outras-toque', type: 'line', source: 'outras', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 22 } });
      mapa.addLayer({ id: 'rota-borda', type: 'line', source: 'rota', layout: canto, paint: { 'line-color': '#fff', 'line-width': larga(8, 14) } });
      mapa.addLayer({ id: 'rota', type: 'line', source: 'faixas', layout: canto, paint: { 'line-color': ['match', ['get', 'f'], 0, S.COR_FAIXA[0], 1, S.COR_FAIXA[1], 2, S.COR_FAIXA[2], 3, S.COR_FAIXA[3], S.COR_FAIXA[4]], 'line-width': larga(4.5, 8) } });
      mapa.addImage('sentido', seta(), { pixelRatio: 2 });
      mapa.addLayer({ id: 'sentido', type: 'symbol', source: 'rota', minzoom: 12, layout: { 'symbol-placement': 'line', 'symbol-spacing': 130, 'icon-image': 'sentido', 'icon-size': ['interpolate', ['linear'], ['zoom'], 12, .7, 16, 1.1], 'icon-allow-overlap': true } });
      mapa.addLayer({ id: 'kms-ponto', type: 'circle', source: 'kms', paint: { 'circle-color': '#fff', 'circle-stroke-color': '#14213a', 'circle-stroke-width': 2.5, 'circle-radius': 5 } });
      S.camadasLugares(mapa, 'lugares', ['==', ['get', 'm'], 0]);
      S.camadasLugares(mapa, 'vistos');
      mapa.addLayer({ id: 'kms', type: 'symbol', source: 'kms', layout: { 'text-field': ['concat', ['get', 'k'], ' km'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .7, 'text-padding': 4 }, paint: { 'text-color': '#123c7c', 'text-halo-color': '#fff', 'text-halo-width': 2.4 } });
      mapa.addLayer({ id: 'cursor', type: 'circle', source: 'cursor', paint: { 'circle-radius': 8, 'circle-color': '#f2b705', 'circle-stroke-color': '#14213a', 'circle-stroke-width': 3 } });
      nomes = S.camadaNomes(mapa);
      pronto = true;
      S.carregarRuas().then(() => mapa.getSource('ladeiras').setData(S.ladeirasDoMapa()), () => {});
      desenhar(true);
    });
    mapa.on('click', aoTocar);
    mapa.on('mousemove', e => {
      if (!pronto || !R) return;
      mapa.getCanvas().style.cursor = mapa.queryRenderedFeatures(e.point, { layers: ['outras-toque'] }).length || lugarTocado(e.point) ? 'pointer' : esperandoToque() ? 'crosshair' : '';
    });
  }
  function seta() {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 24;
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(8, 5); g.lineTo(16, 12); g.lineTo(8, 19); g.stroke();
    return g.getImageData(0, 0, 24, 24);
  }
  function lugarTocado(q) {
    const r = celular() ? 14 : 5, f = mapa.queryRenderedFeatures([[q.x - r, q.y - r], [q.x + r, q.y + r]], { layers: ['lugares', 'lugares-ponto', 'vistos', 'vistos-ponto'] });
    return f.length ? S.lugares[f.sort((a, b) => a.properties.o - b.properties.o)[0].properties.i] : null;
  }
  const esperandoToque = () => E.modo === 'montar' || E.modo === 'sugerir' && E.tela === 'pedido' || E.modo === 'ate' && !(E.de && E.ate) || (E.modo === 'lugares' || E.modo === 'carro') && !E.de;

  function lugarEm(lon, lat) {
    const { i, longe } = R.no(lon, lat);
    if (longe > 450) { avisar('O site só tem as ruas de Belo Horizonte. Escolha um ponto dentro da cidade.'); return null; }
    return { i, nome: R.nomeDoNo(i) };
  }
  function aoTocar(e) {
    if (!R || !pronto || camadas.tocou()) return;
    const { lng, lat } = e.lngLat, outra = mapa.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['outras-toque'] })[0];
    const l0 = lugarTocado(e.point);
    if (balao) { balao.remove(); balao = null; }
    if (E.modo === 'lugares' && E.de && l0) return alternarLugar(R.lugares[l0.i]);
    if (esperandoToque()) {
      const l = l0 ? { i: R.portas(R.lugares[l0.i])[0], nome: l0.n } : lugarEm(lng, lat);
      if (!l) return;
      if (E.modo === 'montar') { if (!E.pontos.length || E.pontos[E.pontos.length - 1].i !== l.i) E.pontos.push(l); if (E.pontos.length === 1 && mapa.getZoom() < 13.5) mapa.easeTo({ center: R.grau(l.i), zoom: 14.5 }); return calcular(); }
      if (E.modo === 'ate' && E.de) E.ate = l; else E.de = l;
      return mudou();
    }
    if (l0) return mostrarLugar(l0);
    if (outra && E.modo === 'prontas') return void (location.hash = `#/rotas/prontas?r=${outra.properties.i}`);
    if (outra) return escolherOpcao(outra.properties.i);
    if (E.modo === 'lugares') return avisar('Toque em um símbolo do mapa para incluir ou tirar o lugar.');
    if (mapa.getZoom() > 13) { const r = R.ruaEm(lng, lat); if (r) balao = new maplibregl.Popup({ maxWidth: '260px', className: 'balao' }).setLngLat(e.lngLat).setHTML(`<b>${esc(r.nome)}</b><p><i style="background:${S.COR_FAIXA[S.faixa(r.inc)]}"></i>${r.inc ? `${r.inc}% de inclinação, ${S.NOME_FAIXA[S.faixa(r.inc)]}` : 'plano'}</p>`).addTo(mapa); }
  }
  function mostrarLugar(l) {
    balao = new maplibregl.Popup({ maxWidth: '320px', className: 'balao', offset: 12 }).setLngLat([l.lon, l.lat]).setHTML(S.ficha(l, false) + (E.modo === 'carro' && E.de ? `<button type="button" class="botao" data-parada="${l.i}">${E.paradas.includes(l) ? 'Tirar do roteiro' : 'Incluir no roteiro'}</button>` : '')).addTo(mapa);
    const b = balao.getElement().querySelector('[data-parada]');
    if (b) b.addEventListener('click', () => { balao.remove(); balao = null; alternarParada(l); });
  }
  /** Do nome na lista para o ponto no mapa. */
  function irAte(l) {
    if (!pronto) return;
    if (celular()) gaveta(false);
    if (balao) balao.remove();
    mapa.resize();
    mapa.easeTo({ center: [l.lon, l.lat], zoom: Math.max(mapa.getZoom(), 16), duration: 600 });
    mostrarLugar(l);
  }

  function margem() {
    const p = $('r-painel'), alto = celular() && p.classList.contains('aberto') ? p.offsetHeight - 64 : 0;
    return { top: 74, left: celular() ? 26 : 60, right: celular() ? 26 : 60, bottom: alto + 40 };
  }
  function enquadrar(pts, max = 16) {
    if (!pronto || !pts.length) return;
    mapa.resize();
    const lo = pts.map(p => p[0]), la = pts.map(p => p[1]);
    mapa.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: margem(), maxZoom: max, duration: 600, bearing: mapa.getBearing() });
  }
  /** Pedaços da rota com a mesma faixa de inclinação, na ordem: [faixa, pontos do perfil]. */
  function pedacos(r) {
    const v = r.perfil, l = [];
    for (let i = 1; i < v.length; i++) {
      const f = S.faixa((v[i].i + v[i - 1].i) * 50), u = l[l.length - 1];
      if (u && u[0] === f) u[1].push(v[i]); else l.push([f, [v[i - 1], v[i]]]);
    }
    return l;
  }
  const grau = p => R.paraGrau(p);
  /** Ainda sem ponto nem rota: os bairros ajudam a escolher a saída. */
  const livre = () => !atual() && !E.de && !E.ate && !(E.modo === 'montar' && E.pontos.length);
  /** Coloca no mapa a rota escolhida, as outras opções, os lugares e os pontos marcados. */
  function desenhar(mover) {
    if (!pronto || !R) return;
    const r = atual(), poe = (id, f) => mapa.getSource(id).setData(col(f)), naLista = E.modo === 'prontas' && !r;
    poe('outras', naLista ? prontasDe().map(([o, i]) => linha(o.desenho, { i })) : E.opcoes.map((o, i) => linha(o.linha, { i })).filter((_, i) => i !== E.atual));
    poe('rota', r ? [linha(r.linha)] : []);
    // As ladeiras entram por último em cada junção, para o trecho forte não ficar escondido.
    poe('faixas', r ? pedacos(r).map(([f, ps]) => linha(ps.map(grau), { f })).sort((a, b) => a.properties.f - b.properties.f) : []);
    const noCarro = E.modo === 'carro' && !!E.de, vistos = noCarro ? noRaio().map(q => q.l) : !r ? [] : r.lugares.filter(q => q.l.p > 1).map(q => q.l), dentro = new Set(vistos.map(l => l.i));
    poe('vistos', S.pontos().features.filter(f => dentro.has(f.properties.i)));
    poe('areas', (E.modo === 'lugares' ? E.escolhidas : vistos).filter(l => l.contorno).map(l => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: l.contorno.map(a => [a]) } })));
    poe('raio', noCarro ? [circulo(R.grau(E.de.i), E.raio * 1000)] : []);
    S.verCiclovias(mapa, E.ciclovias);
    S.verApoio(mapa, E.apoio);
    nomes(E.nomes === null ? livre() ? 'livre' : 'rota' : E.nomes ? 'sempre' : 'nao');
    const ligados = ['in', ['get', 'c'], ['literal', [...E.ver]]];
    for (const c of ['', '-ponto']) { mapa.setFilter('lugares' + c, ['all', ['==', ['get', 'm'], 0], ligados]); mapa.setFilter('vistos' + c, ligados); }
    camadas.pintar();
    // Com uma rota na tela, os lugares fora dela e as cores das outras ruas recuam.
    const escolhendo = E.modo === 'lugares' && !r;
    S.verLadeiras(mapa, E.ladeiras && E.modo !== 'carro', r ? .33 : .9);
    const recuado = r || noCarro;
    mapa.setPaintProperty('lugares', 'icon-opacity', recuado && E.modo !== 'lugares' ? .45 : 1);
    mapa.setPaintProperty('lugares-ponto', 'circle-opacity', recuado ? .35 : .9);
    mapa.setLayerZoomRange('lugares', escolhendo || E.modo === 'lugares' ? 0 : recuado ? 14.5 : 12.5, 24);
    mapa.setPaintProperty('lugares', 'text-opacity', recuado && E.modo !== 'lugares' ? 0 : 1);
    const kms = [];
    if (r) { const cada = r.km > 12 ? 2 : 1; let k = cada; for (const p of r.perfil) if (p.d >= k * 1000) { kms.push(ponto(grau(p), { k: String(k) })); k += cada; } }
    poe('kms', kms);
    marcas.forEach(m => m.remove());
    marcas = [];
    const marcar = (l, texto, classe, arrastar) => {
      const d = document.createElement('div');
      d.className = 'marca-rota ' + classe;
      d.textContent = texto;
      d.setAttribute('aria-label', l.nome);
      const m = new maplibregl.Marker({ element: d, draggable: !!arrastar }).setLngLat(R.grau(l.i)).addTo(mapa);
      if (arrastar) m.on('dragend', () => { const { lng, lat } = m.getLngLat(), n = lugarEm(lng, lat); if (n) arrastar(n); else desenhar(); });
      marcas.push(m);
    };
    const fixo = (c, t, k = '') => { const d = document.createElement('div'); d.className = 'marca-rota ' + k; d.textContent = t; marcas.push(new maplibregl.Marker({ element: d }).setLngLat([c[0], c[1]]).addTo(mapa)); };
    if (E.modo === 'montar') E.pontos.forEach((l, i) => marcar(l, i ? String(i + 1) : 'A', i ? '' : 'saida', n => { E.pontos[i] = n; calcular(); }));
    else {
      if (E.modo === 'lugares') E.escolhidas.forEach((p, i) => fixo([p.lon, p.lat], i + 1));
      if (noCarro) E.paradas.forEach((p, i) => fixo([p.lon, p.lat], i + 1));
      if (E.de && E.modo !== 'arquivo' && E.modo !== 'prontas') marcar(E.de, 'A', 'saida', E.tela === 'pedido' || ['lugares', 'ate', 'carro'].includes(E.modo) ? n => { E.de = n; mudou(); } : null);
      if (E.ate && E.modo === 'ate') marcar(E.ate, 'B', 'chegada', n => { E.ate = n; mudou(); });
      if (r && (E.modo === 'prontas' || E.modo === 'arquivo' || !E.voltar && E.modo === 'sugerir')) {
        const i = r.linha[0], f = r.linha[r.linha.length - 1];
        if (E.modo === 'prontas' || E.modo === 'arquivo') fixo(i, 'A', 'saida');
        if (Math.hypot(i[0] - f[0], i[1] - f[1]) > .0006) fixo(f, 'B', 'chegada');
      }
    }
    if (mover) { if (r) enquadrar(E.modo === 'montar' ? r.linha : E.opcoes.flatMap(o => o.linha)); else if (naLista) enquadrar(prontasDe().flatMap(([o]) => o.desenho)); else if (noCarro) enquadrar(circulo(R.grau(E.de.i), E.raio * 1000).geometry.coordinates[0]); else if (E.de) enquadrar([R.grau(E.de.i)], 14.5); else if (E.escolhidas.length && E.modo === 'lugares') enquadrar(E.escolhidas.map(l => [l.lon, l.lat]), 15.5); }
  }

  // ---------------------------------------------------------------- pedir e calcular
  let relogio;
  function avisar(texto, fixo) {
    const a = $('r-aviso');
    a.textContent = texto;
    a.hidden = !texto;
    clearTimeout(relogio);
    if (texto && !fixo) relogio = setTimeout(() => { a.hidden = true; }, 4500);
  }
  function mudou() {
    if (E.modo === 'ate' || E.modo === 'lugares') return calcular();
    if (E.modo === 'carro') { E.paradas = ordenar(E.paradas); gravar(); }
    pintar();
    desenhar(true);
  }
  const aoAndar = f => { const b = $('r-barra'); if (b) b.style.width = Math.round(f * 100) + '%'; };
  const suave = () => R.perfil({ subida: 'evitar', forca: .01 });
  async function calcular(tudo) {
    const vez = ++conta, antes = atual();
    let opcoes = [];
    if (E.modo === 'montar') {
      const r = E.pontos.length > 1 && R.montar(E.pontos.map(p => p.i), { volta: E.volta, p: E.entre === 'ver' ? R.perfil({ forca: 2.5 }) : E.entre === 'plano' ? suave() : undefined });
      if (E.pontos.length > 1 && !r) avisar(E.bike ? 'Não há caminho de bicicleta entre esses pontos.' : 'Não há caminho a pé entre esses pontos.');
      opcoes = r ? [r] : [];
    } else if (E.modo === 'sugerir') {
      if (!E.de) return avisar('Antes, diga de onde você sai.');
      ocupado(true);
      opcoes = await R.sugerir(E.de.i, E.km, { ranking: E.ranking, subida: E.subida, voltar: E.voltar, aoAndar });
      ocupado(false);
      if (vez !== conta) return;
      if (!opcoes.length) return avisar('Nenhuma rota desse tamanho sai daí. Tente outra distância ou outro ponto.');
      E.tela = 'resultado';
    } else if (E.modo === 'lugares') {
      const p = E.menosSubida ? suave() : undefined;
      if (tudo && E.de) {
        ocupado(true);
        const r = await R.encherDeLugares(E.de.i, E.km, { voltar: E.voltar, tipos: E.tema ? [E.tema] : [], quantos: E.quantos, p, aoAndar });
        ocupado(false);
        if (vez !== conta) return;
        if (!r) avisar('Nenhum lugar assim a essa distância. Aumente os km ou mude o tema.'); else { E.escolhidas = r.ordem; opcoes = [r]; }
      } else if (E.de && E.escolhidas.length) { const r = R.porLugares(E.de.i, E.escolhidas, { voltar: E.voltar, p }); if (r) { E.escolhidas = r.ordem; opcoes = [r]; } else avisar('Não há caminho até esse lugar.'); }
    } else if (E.modo === 'ate' && E.de && E.ate) {
      if (E.de.i === E.ate.i) avisar('A saída e a chegada estão no mesmo lugar.');
      else opcoes = R.ateLa(E.de.i, E.ate.i, { ranking: E.ranking, aMais: E.aMais });
    }
    E.opcoes = opcoes;
    E.atual = 0;
    if (!E.nome || E.modo !== 'prontas') E.nome = '';
    pintar();
    desenhar(E.modo !== 'montar' || !antes && !!atual() && !naTela(atual().linha));
    gravar();
  }
  const naTela = l => { if (!pronto) return false; const b = mapa.getBounds(); return l.every(p => b.contains([p[0], p[1]])); };
  function ocupado(sim) {
    const b = $('r-corpo').querySelector('[data-acao=buscar]');
    if (b) { b.disabled = sim; if (sim) b.innerHTML = '<span class="r-trilho"><i id="r-barra"></i></span>Procurando…'; }
  }
  function alternarLugar(l) {
    if (E.escolhidas.includes(l)) E.escolhidas = E.escolhidas.filter(q => q !== l);
    else if (E.escolhidas.length >= R.MAIS_LUGARES) return avisar(`São no máximo ${R.MAIS_LUGARES} lugares por rota.`);
    else E.escolhidas = [...E.escolhidas, l];
    calcular();
  }
  function escolherOpcao(i) { E.atual = i; pintar(); desenhar(); gravar(); }

  /** A pé, de bike ou de carro. As duas primeiras refazem a conta; carro tem página própria. */
  function trocarJeito(v) {
    if (v === 'carro') return void (location.hash = '#/rotas/carro');
    porBike(v === 'bike');
    guardar('bh-bike', E.bike ? 1 : 0);
    E.opcoes = []; E.atual = 0; E.tela = 'pedido'; conta++;
    if (E.modo === 'carro') return void (location.hash = '#/rotas');
    if (R && (E.modo === 'montar' && E.pontos.length || E.modo === 'ate' || E.modo === 'lugares')) return calcular();
    pintar();
    desenhar(true);
  }
  function porBike(sim) {
    if (sim !== E.bike) { [E.km, E.outroKm] = [E.outroKm, E.km]; E.bike = E.ciclovias = sim; }
    if (R) R.modo(sim);
  }

  // ---------------------------------------------------------------- o que tem por perto, para quem vai de carro
  const metros = (a, b) => Math.hypot((a.lon - b.lon) * 104700, (a.lat - b.lat) * 110703);
  const saida = () => { const [lon, lat] = R.grau(E.de.i); return { lon, lat }; };
  function circulo([lon, lat], m) {
    return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [Array.from({ length: 73 }, (_, i) => [lon + m * Math.cos(i / 36 * Math.PI) / 104700, lat + m * Math.sin(i / 36 * Math.PI) / 110703])] } };
  }
  /** Lugares dentro do raio, os mais marcantes primeiro. */
  function noRaio() {
    const a = saida(), max = E.raio * 1000;
    return S.lugares.filter(l => l.p > 1 && E.tipos.includes(S.TIPOS[l.c])).map(l => ({ l, d: metros(a, l) })).filter(q => q.d <= max).sort((p, q) => q.l.p - p.l.p || p.d - q.d);
  }
  /** Ordem que anda menos em linha reta, saindo de A e voltando: vizinho mais perto e depois desfaz os cruzamentos. */
  function ordenar(l) {
    if (l.length < 2) return l;
    const a = saida(), resto = [...l], v = [];
    for (let de = a; resto.length;) { let k = 0; resto.forEach((q, i) => { if (metros(de, q) < metros(de, resto[k])) k = i; }); v.push(de = resto.splice(k, 1)[0]); }
    const total = o => o.reduce((s, q, i) => s + metros(i ? o[i - 1] : a, q), 0) + metros(o[o.length - 1], a);
    let melhor = v, custo = total(v);
    for (let mudou = true; mudou;) {
      mudou = false;
      for (let i = 0; i < v.length; i++) for (let j = 0; j < v.length; j++) {
        const inverte = [...melhor.slice(0, i), ...melhor.slice(i, j + 1).reverse(), ...melhor.slice(j + 1)], move = [...melhor], [q] = move.splice(i, 1);
        move.splice(j, 0, q);
        for (const o of [inverte, move]) if (o.length === v.length && total(o) < custo - 1) { melhor = o; custo = total(o); mudou = true; }
      }
    }
    return melhor;
  }
  function alternarParada(l) {
    if (E.paradas.includes(l)) E.paradas = E.paradas.filter(q => q !== l);
    else if (E.paradas.length >= MAIS_PARADAS) return avisar(`São no máximo ${MAIS_PARADAS} paradas, o que cabe em um link do Google Maps.`);
    else E.paradas = [...E.paradas, l];
    E.paradas = ordenar(E.paradas);
    pintar(); desenhar(); gravar();
  }

  // ---------------------------------------------------------------- endereço da página: guarda a rota
  const cod = i => { const [lon, lat] = R.grau(i); return `${lat.toFixed(5)},${lon.toFixed(5)}`; };
  const LIGA = { mesmo: 'mesmo', '': 'nao', fechar: 'fechar' };
  function endereco(r) {
    if (!r || !r.passos) return '#/rotas' + (E.modo ? '/' + E.modo : '');
    // Guarda só os pontos que refazem o caminho. O "nome" vai junto quando a rota é pronta.
    return `#/rotas/montar?p=${R.essenciais(r.passos).map(cod).join('~')}${E.nome ? '&n=' + encodeURIComponent(E.nome) : ''}${E.bike ? '&m=bike' : ''}`;
  }
  const enderecoCarro = () => `#/rotas/carro?de=${cod(E.de.i)}&raio=${E.raio}&t=${E.tipos.map(k => S.TIPOS.indexOf(k)).join('')}${E.paradas.length ? '&l=' + E.paradas.map(l => l.slug).join('~') : ''}`;
  function gravar() {
    const u = E.modo === 'carro' && E.de ? enderecoCarro() : E.modo === 'montar' && E.pontos.length ? `#/rotas/montar?p=${E.pontos.map(p => cod(p.i)).join('~')}&v=${LIGA[E.volta]}${E.entre ? '&c=' + E.entre : ''}${E.bike ? '&m=bike' : ''}` : '#/rotas' + (E.modo ? '/' + E.modo : '');
    if (location.hash !== u) history.replaceState(null, '', u);
  }
  const lerPontos = t => (t || '').split('~').map(q => q.split(',').map(Number)).filter(q => q.length === 2 && q.every(Number.isFinite)).slice(0, 60).map(([la, lo]) => R.no(lo, la)).filter(q => q.longe < 450).map(q => ({ i: q.i, nome: R.nomeDoNo(q.i) }));

  // ---------------------------------------------------------------- painel
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg>`;
  const seg = (campo, valor, itens) => `<div class="segmentos" role="group">${itens.map(([v, t]) => `<button type="button" data-campo="${campo}" data-valor="${v}" aria-pressed="${String(valor) === String(v)}">${t}</button>`).join('')}</div>`;
  const campoBusca = (k, dica) => `<div class="busca r-busca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.500"/><path d="m15.500 15.500 5 5"/></svg>
          <input id="r-${k}" data-lugar="${k}" type="text" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="r-sug-${k}" placeholder="${dica}"><ul class="sugestoes" id="r-sug-${k}" role="listbox" hidden></ul></div>`;
  const campoLugar = (k, rotulo, l) => l ? `<div class="r-lugar"><i class="marca-rota ${k === 'ate' ? 'chegada' : 'saida'}">${k === 'ate' ? 'B' : 'A'}</i><span><small>${rotulo}</small>${esc(l.nome)}</span><button type="button" data-tirar-lugar="${k}" aria-label="Trocar: ${esc(rotulo)}">Trocar</button></div>`
    : `<div class="r-campo"><label for="r-${k}">${rotulo}</label>${campoBusca(k, 'Lugar, rua ou bairro')}
        <p class="nota">Ou toque no mapa. ${'geolocation' in navigator && isSecureContext ? `<button type="button" class="r-link" data-onde="${k}">Usar o local atual</button>` : ''}</p></div>`;
  const comoVai = () => `<div class="segmentos r-como" role="group" aria-label="Como você vai">${[['pe', 'A pé'], ['bike', 'De bike'], ['carro', 'De carro']].map(([k, n]) => `<button type="button" data-jeito="${k}" aria-pressed="${(E.modo === 'carro' ? 'carro' : E.bike ? 'bike' : 'pe') === k}">${svg(k)}${n}</button>`).join('')}</div>`;
  const campoKm = rotulo => `<div class="r-campo"><label for="r-km-campo">${rotulo} <output id="r-km-valor">${num(E.km, 1)} km</output></label>
      <input id="r-km-campo" type="range" min="1" max="${E.bike ? 60 : 25}" step="${E.bike ? 1 : .5}" value="${E.km}">
      <div class="r-atalhos">${(E.bike ? [10, 20, 30, 40] : [3, 5, 10, 21]).map(k => `<button type="button" data-km="${k}" aria-pressed="${E.km === k}">${k} km</button>`).join('')}</div></div>`;
  const campoRanking = () => `<div class="r-campo"><span class="r-rotulo" id="r-rot-rank">O que você mais quer ver?</span>
      <p class="nota">Toque na ordem de preferência.</p>
      <div class="r-ranking" role="group" aria-labelledby="r-rot-rank">${S.TIPOS.map((k, c) => { const i = E.ranking.indexOf(k); return `<button type="button" data-rank="${k}" aria-pressed="${i >= 0}">${S.selo(c)}${S.CURTOS[c]}${i >= 0 ? `<b>${i + 1}º</b>` : ''}</button>`; }).join('')}</div></div>`;
  const campoSubida = () => `<div class="r-campo"><span class="r-rotulo">Ladeiras</span>${seg('subida', E.subida, [['evitar', 'Evitar'], ['', 'Tanto faz'], ['quero', 'Subir mais']])}</div>`;

  const pedidos = {
    '': () => `${comoVai()}<h1 class="r-titulo">Que rota vai ser hoje?</h1>
      <ul class="r-modos">${Object.entries(MODOS).filter(([k]) => k !== 'carro').map(([k, [t, d]]) => `<li><a href="#/rotas/${k}">${svg(k)}<span><b>${t}</b>${d}</span></a></li>`).join('')}</ul>
      <p><a href="#/gpx">Como levar a rota para o relógio ou o app de ${E.bike ? 'pedal' : 'corrida'}</a></p>`,
    montar: () => `<p class="nota">${E.pontos.length ? 'Toque no próximo ponto. Arraste um marcador para mudar o lugar dele.' : 'Toque no mapa onde a rota começa, ou procure o lugar.'}</p>
      ${E.pontos.length ? '' : campoLugar('de', 'De onde você sai?', null)}
      ${E.pontos.length ? `<ol class="r-pontos">${E.pontos.map((p, i) => `<li><i class="marca-rota ${i ? '' : 'saida'}">${i ? i + 1 : 'A'}</i><span>${esc(p.nome)}</span><button type="button" data-tirar-ponto="${i}" aria-label="Tirar ${esc(p.nome)}">&times;</button></li>`).join('')}</ol>
      <div class="r-linha"><button type="button" class="r-link" data-acao="desfazer">Desfazer</button><button type="button" class="r-link" data-acao="limpar">Recomeçar</button></div>
      <div class="r-campo"><span class="r-rotulo">No fim</span>${seg('volta', E.volta, [['fechar', 'Fechar a volta'], ['mesmo', 'Voltar igual'], ['', 'Não voltar']])}</div>
      <div class="r-campo"><span class="r-rotulo">Entre um ponto e outro</span>${seg('entre', E.entre, [['', 'Mais curto'], ['plano', 'Menos ladeira'], ['ver', 'Mais para ver']])}</div>` : ''}`,
    sugerir: () => `${campoLugar('de', 'De onde você sai?', E.de)}${campoKm(E.bike ? 'Quanto quer pedalar?' : 'Quanto quer andar?')}${campoSubida()}${campoRanking()}
      <div class="r-campo"><span class="r-rotulo">No fim</span>${seg('voltar', E.voltar, [['true', 'Voltar ao início'], ['false', 'Ir mais longe']])}</div>
      <button class="botao" type="button" data-acao="buscar">Sugerir rotas</button>`,
    lugares: () => `${campoLugar('de', 'De onde você sai?', E.de)}
      ${E.escolhidas.length ? `<ol class="r-pontos">${E.escolhidas.map((p, i) => `<li><i class="marca-rota">${i + 1}</i><span>${esc(p.n)}<small>${S.nomeTipo(p)}${p.a ? ', ' + p.a : ''}</small></span><button type="button" data-tirar-parada="${p.i}" aria-label="Tirar ${esc(p.n)}">&times;</button></li>`).join('')}</ol>` : ''}
      ${E.de ? `<div class="r-campo"><label for="r-mais">Incluir um lugar</label>${campoBusca('mais', 'Mercado Central, por exemplo')}
        <p class="nota">Ou toque nos símbolos do mapa. Cabem até ${R.MAIS_LUGARES}, e o site escolhe a melhor ordem.</p></div>
      ${E.escolhidas.length ? `<div class="r-campo"><span class="r-rotulo">No fim</span>${seg('voltar', E.voltar, [['true', 'Voltar ao início'], ['false', 'Terminar na última']])}</div>
      <div class="r-campo"><span class="r-rotulo">Entre um lugar e outro</span>${seg('menosSubida', E.menosSubida, [['false', 'Mais curto'], ['true', 'Menos ladeira']])}</div>` : ''}
      <div class="r-caixa"><h2>${E.escolhidas.length ? 'Ou troque por uma seleção automática' : 'Ou receba uma seleção automática'}</h2>
        <div class="r-ranking" role="group" aria-label="Tema">${S.TIPOS.map((k, c) => `<button type="button" data-tema="${k}" aria-pressed="${E.tema === k}">${S.selo(c)}${S.CURTOS[c]}</button>`).join('')}</div>
        <div class="r-campo"><span class="r-rotulo">Paradas</span>${seg('quantos', E.quantos, [[4, '4'], [6, '6'], [8, '8'], [12, '12'], [20, '20']])}</div>
        ${campoKm('Em até')}<button class="botao" type="button" data-acao="buscar">Escolher os lugares</button></div>` : ''}`,
    ate: () => `${campoLugar('de', 'De onde você sai?', E.de)}${campoLugar('ate', 'Para onde vai?', E.ate)}
      ${E.de && E.ate ? `<div class="r-campo"><span class="r-rotulo">Quanto a mais aceita ${E.bike ? 'pedalar' : 'andar'}?</span>${seg('aMais', E.aMais, [[.1, '10%'], [.25, '25%'], [.5, '50%']])}</div>` : ''}`,
    prontas: () => `<ul class="r-prontas">${prontasDe().map(([r, i]) => S.cartaoRota(r, i)).join('')}</ul>`,
    arquivo: () => `<p>Abra o arquivo da sua corrida, caminhada ou pedalada e veja as ladeiras e os lugares por onde ela passa.</p>
      <label class="botao r-arquivo">Escolher arquivo<input type="file" id="r-arquivo"></label>
      <p class="nota">Aceita GPX, TCX e KML. O arquivo não sai do seu aparelho.</p>
      <details class="r-mais"><summary>Como pegar o arquivo</summary><p><b>Strava:</b> no computador, abra a atividade, toque nos três pontos e em "Exportar GPX".</p><p><b>Garmin Connect:</b> no computador, abra a atividade, toque na engrenagem e em "Exportar para GPX".</p></details>`,
    carro: () => {
      if (!E.de) return `<p>Escolha um ponto e uma distância para ver os lugares que dá para visitar em volta. Depois monte o roteiro e abra no Google Maps.</p>${campoLugar('de', 'De onde você sai?', null)}`;
      const l = noRaio(), n = E.paradas.length;
      return `${campoLugar('de', 'De onde você sai?', E.de)}
        <div class="r-campo"><label for="r-raio">Até que distância? <output id="r-raio-valor">${num(E.raio, 1)} km</output></label>
          <input id="r-raio" type="range" min="0.5" max="15" step="0.5" value="${E.raio}">
          <p class="nota">Em linha reta, a partir do ponto escolhido.</p></div>
        <div class="r-ranking" role="group" aria-label="Tipos de lugar">${S.TIPOS.map((k, c) => `<button type="button" data-tipo="${k}" aria-pressed="${E.tipos.includes(k)}">${S.selo(c)}${S.CURTOS[c]}</button>`).join('')}</div>
        ${n ? `<div class="r-caixa"><h2>Roteiro com ${plural(n, 'parada', 'paradas')}</h2>
          <ol class="r-pontos">${E.paradas.map((p, i) => `<li><i class="marca-rota">${i + 1}</i><span>${esc(p.n)}<small>${S.nomeTipo(p)}</small></span><button type="button" data-parada="${p.i}" aria-label="Tirar ${esc(p.n)}">&times;</button></li>`).join('')}</ol>
          <div class="r-sair"><a class="botao" target="_blank" rel="noopener" href="${linkGoogle([R.grau(E.de.i), ...E.paradas.map(q => [q.lon, q.lat]), R.grau(E.de.i)], 'driving')}">Abrir no Google Maps</a>
            <div class="r-linha"><button type="button" class="botao vazado" data-acao="pins-raio">Exportar pins</button>${/^http/.test(location.protocol) ? '<button type="button" class="botao vazado" data-acao="link-carro">Copiar link</button>' : ''}</div>
            <p class="nota">A ordem é a mais curta em linha reta, com volta ao ponto de saída. O caminho e o trânsito ficam com o Google Maps. ${E.paradas.some(q => q.c === 0) ? 'Se for beber, vá de táxi ou de carro de aplicativo.' : ''}</p></div></div>` : l.length > 1 ? `<button type="button" class="botao" data-acao="principais">Incluir os ${Math.min(6, l.length)} principais</button>` : ''}
        <div class="r-vai"><h2>${l.length ? `${plural(l.length, 'lugar', 'lugares')} até ${num(E.raio, 1)} km` : 'Nada por aqui'}</h2>
          ${l.length ? `<ol class="r-caminho">${l.slice(0, 12).map(itemRaio).join('')}</ol>${l.length > 12 ? `<details class="r-mais" data-k="raio"><summary>${l.length > 72 ? 'Mais 60 lugares' : `Mais ${plural(l.length - 12, 'lugar', 'lugares')}`}</summary><ol class="r-caminho">${l.slice(12, 72).map(itemRaio).join('')}</ol>${l.length > 72 ? '<p class="nota">Os outros aparecem no mapa, ao aproximar.</p>' : ''}</details>` : ''}` : '<p>Aumente a distância ou marque outros tipos de lugar.</p>'}${l.length && !n ? '<button type="button" class="botao vazado" data-acao="pins-raio">Exportar pins</button>' : ''}</div>`;
    },
  };

  S.cartaoRota = (r, i) => `<li><a href="#/rotas/prontas?r=${i}">${esboco(r)}<span><b>${esc(r.nome)}</b><span>${num(r.km, 1)} km, ${r.relevo || `sobe ${num(r.sobe)} m`}</span><small>${esc(r.texto)}</small></span></a></li>`;
  /** Desenho da rota, com as ladeiras na cor delas. */
  function esboco(r) {
    const d = r.desenho, xs = d.map(p => p[0] * .946), ys = d.map(p => -p[1]), a = Math.min(...xs), b = Math.min(...ys), mx = Math.max(...xs), my = Math.max(...ys), t = Math.max(mx - a, my - b) || 1;
    const f = (v, o, m) => +(8 + (v - o) / t * 56 + (56 - (m - o) / t * 56) / 2).toFixed(1), P = i => `${f(xs[i], a, mx)} ${f(ys[i], b, my)}`;
    let cor = '';
    for (let i = 1, k = 0; i < d.length; i++) if (i === d.length - 1 || r.f[i] !== r.f[i - 1]) { cor += `<path stroke="${S.COR_FAIXA[+r.f[i - 1]]}" d="M${d.slice(k, i + 1).map((_, j) => P(k + j)).join('L')}"/>`; k = i; }
    return `<svg class="esboco" viewBox="0 0 72 72" aria-hidden="true">${cor}<circle cx="${f(xs[0], a, mx)}" cy="${f(ys[0], b, my)}" r="4.500"/></svg>`;
  }

  // Em que cada opção se destaca, para não serem só "1, 2 e 3".
  const JEITO = { suave: 'Menos ladeira', ver: 'Mais para ver', ciclovia: 'Mais ciclovia', curto: 'Mais curto' };
  const forte = r => r.faixas[3] + r.faixas[4];
  function destaques(l) {
    if (E.modo === 'ate') return l.map(r => r.bike && r.jeito === 'curto' ? 'Mais rápido' : JEITO[r.jeito]);
    const criterios = [...E.ranking.slice(0, 2).map(k => [{ bares: 'Mais botecos', historia: 'Mais história', cultura: 'Mais cultura', verde: 'Mais verde' }[k], r => r.tipos[k]]), ['Menos subida', r => -r.sobe], ['Menos ladeira forte', r => -forte(r)], ['Mais para ver', r => r.lugares.length], ['Menos avenida', r => -r.avenida]];
    if (E.bike) criterios.unshift(['Mais ciclovia', r => Math.round(r.ciclovia / 100)]);
    if (E.subida === 'quero') criterios.unshift(['Mais subida', r => r.sobe]);
    if (E.subida === 'evitar') criterios.unshift(['Menos subida', r => -r.sobe]);
    const usados = new Set();
    return l.map(r => { const c = criterios.find(([t, f]) => !usados.has(t) && l.every(o => o === r || f(r) > f(o))); if (c) usados.add(c[0]); return c ? c[0] : 'Outra opção'; });
  }
  function relevo(r) {
    const m = r.sobe / r.km, p = Math.round(Math.abs(r.pior.i) * 100);
    return `<b>${m < 10 ? 'Quase toda plana' : m < 20 ? 'Com algumas ladeiras' : m < 32 ? 'Bem ladeirenta' : 'Ladeira de verdade'}.</b>${p >= 6 ? ` O trecho mais forte tem ${p}%${r.pior.rua ? `, na ${esc(r.pior.rua)}` : ''}, no km ${num(r.pior.d / 1000, 1)}.` : ''}`;
  }
  const barraFaixas = r => `<div class="faixas" role="img" aria-label="${r.faixas.map((m, i) => m > 5 ? `${metrosOuKm(m)} ${S.TEXTO_FAIXA[i]}` : '').filter(Boolean).join(', ')}">${r.faixas.map((m, i) => m > 5 ? `<i style="flex:${m};background:${S.COR_FAIXA[i]}" data-dica="<b>${S.NOME_FAIXA[i][0].toUpperCase() + S.NOME_FAIXA[i].slice(1)}, ${S.TEXTO_FAIXA[i]}</b><span>${metrosOuKm(m)}, ${num(m / r.metros * 100)}% da rota</span>"></i>` : '').join('')}</div>
      <ul class="faixas-texto">${r.faixas.map((m, i) => m > 5 ? `<li><i style="background:${S.COR_FAIXA[i]}"></i><b>${metrosOuKm(m)}</b> ${S.TEXTO_FAIXA[i]}</li>` : '').join('')}</ul>`;
  /** Tempo de bicicleta para a velocidade escolhida no plano. */
  function textoVel(r) {
    const c = R.pedalar(r, E.vel), extra = Math.round(c.min) - Math.round(c.plano);
    let soma = 0;
    return {
      total: tempo(c.min),
      nota: `${r.temAltitude === false ? 'Sem contar as subidas, que o arquivo não traz.' : Math.abs(extra) < 1 ? 'As ladeiras quase não mudam o tempo desta rota.' : extra > 0 ? `No plano daria ${tempo(c.plano)}. As ladeiras somam ${tempo(extra)}.` : `No plano daria ${tempo(c.plano)}. As descidas tiram ${tempo(-extra)}.`} Sinais e paradas não entram.`,
      parciais: c.parciais.map((p, i) => { soma += p.min; return `<tr><th scope="row">${p.km > .97 && p.km < 1.03 ? i + 1 : num(i + p.km, 1)}</th><td>${num(p.pace, 1)}</td><td>${minSeg(soma)}</td></tr>`; }).join(''),
    };
  }
  /** Tempo para a meta de pace escolhida, com o que as subidas somam. */
  function textoPace(r) {
    const c = R.correr(r, E.pace / 60), extra = Math.round(c.min) - Math.round(c.plano);
    let soma = 0;
    return {
      total: tempo(c.min),
      nota: r.temAltitude === false ? 'Sem contar as subidas, que o arquivo não traz.' : extra < 1 ? 'As subidas quase não mudam o tempo desta rota.' : `No plano daria ${tempo(c.plano)}. As subidas somam ${tempo(extra)}.`,
      parciais: c.parciais.map((p, i) => { soma += p.min; return `<tr><th scope="row">${p.km > .995 && p.km < 1.005 ? i + 1 : num(i + p.km, 1)}</th><td>${minSeg(p.pace)}</td><td>${minSeg(soma)}</td></tr>`; }).join(''),
    };
  }
  function mudarPace(v) {
    E.pace = v;
    guardar('bh-pace', v);
    const t = textoPace(atual());
    $('r-pace-valor').textContent = `${minSeg(v / 60)} por km`;
    $('r-pace').setAttribute('aria-valuetext', `${minSeg(v / 60)} por km`);
    $('r-correndo').textContent = t.total;
    $('r-pace-nota').textContent = t.nota;
    $('r-parciais').innerHTML = t.parciais;
  }
  function mudarVel(v) {
    E.vel = v;
    guardar('bh-vel', v);
    const t = textoVel(atual());
    $('r-vel-valor').textContent = `${v} km/h`;
    $('r-correndo').textContent = t.total;
    $('r-pace-nota').textContent = t.nota;
    $('r-parciais').innerHTML = t.parciais;
  }
  const itemLugar = (l, onde, fim = '') => `<li>${S.seloDe(l)}<span><button type="button" class="r-nome" data-ver="${l.i}">${esc(l.n)}</button><small>${onde}${l.a ? `, ${l.c === 0 ? 'desde ' : ''}${l.a}` : ''}${l.m ? '. ' + esc(l.m) : ''}</small>${l.t ? `<span>${esc(l.t)}</span>` : ''}</span><a class="r-pin" href="${S.pin(l)}" target="_blank" rel="noopener" title="Abrir o ponto no Google Maps" aria-label="${esc(l.n)} no Google Maps">${svg('pin')}</a>${fim}</li>`;
  const itemCaminho = ({ l, d }) => itemLugar(l, `km ${num(d / 1000, 1)}`);
  const itemRaio = ({ l, d }) => { const sim = E.paradas.includes(l); return itemLugar(l, `a ${metrosOuKm(d)}`, `<button type="button" class="r-inclui" data-parada="${l.i}" aria-pressed="${sim}" aria-label="Incluir no roteiro: ${esc(l.n)}">${sim ? '&#10003;' : '+'}</button>`); };
  /** Os lugares da rota que a pessoa marcou na janela de pins, na ordem do caminho. */
  const marcados = r => r.lugares.map(q => q.l).filter(l => S.pins.has(l.i));
  function resultado(r) {
    const bike = r.passos ? !!r.bike : E.bike, pace = (bike ? textoVel : textoPace)(r), rot = E.opcoes.length > 1 ? destaques(E.opcoes) : [];
    const todos = r.lugares.filter(q => q.l.p > 1), bons = new Set([...todos].sort((a, b) => b.l.p - a.l.p).slice(0, 10)), primeiros = todos.filter(q => bons.has(q)), resto = todos.filter(q => !bons.has(q)), casas = r.lugares.length - todos.length;
    return `${E.opcoes.length > 1 ? `<div class="r-opcoes" role="group" aria-label="Opções de rota">${E.opcoes.map((o, i) => `<button type="button" data-opcao="${i}" aria-pressed="${i === E.atual}"><b>${rot[i]}</b><span>${num(o.km, 1)} km, sobe ${num(o.sobe)} m${o.bike ? `, ${num(o.ciclovia / o.metros * 100)}% em ciclovia` : ''}</span><span>${forte(o) > 30 ? `${metrosOuKm(forte(o))} de ladeira forte` : 'Sem ladeira forte'}, ${plural(o.lugares.filter(q => q.l.p > 1).length, 'lugar', 'lugares')}</span></button>`).join('')}</div>` : E.modo === 'ate' ? `<p class="nota">O caminho mais ${E.bike ? 'rápido' : 'curto'} já é o de menos ladeira.</p>` : ''}
      ${E.nome ? `<div><h2>${esc(E.nome)}</h2>${r.passos ? `<p>Saída: ${esc(E.modo === 'prontas' && E.saida || R.nomeDoNo(r.passos[0][1]))}</p>` : ''}${E.modo === 'prontas' && E.recado ? `<p class="nota">${esc(E.recado)}</p>` : ''}</div>` : ''}
      <dl class="r-numeros"><div><dt>distância</dt><dd>${num(r.km, 1)} km</dd></div><div><dt>de subida</dt><dd>${r.temAltitude === false ? '?' : num(r.sobe) + ' m'}</dd></div>${bike ? `<div><dt>pedalando</dt><dd id="r-correndo">${pace.total}</dd></div>${r.passos ? `<div><dt>em ciclovia</dt><dd>${r.ciclovia > 50 ? metrosOuKm(r.ciclovia) : 'nada'}</dd></div>` : ''}` : `<div><dt>andando</dt><dd>${tempo(r.andando)}</dd></div><div><dt>correndo</dt><dd id="r-correndo">${pace.total}</dd></div>`}</dl>
      ${bike && (r.dividida > 100 || r.empurra > 40) ? `<p class="nota">${[r.dividida > 100 ? `Outros ${metrosOuKm(r.dividida)} são em espaço dividido com carros ou pedestres.` : '', r.empurra > 40 ? `Em cerca de ${metrosOuKm(r.empurra)} é para descer e empurrar: contramão, calçada ou escada.` : ''].filter(Boolean).join(' ')}</p>` : ''}
      ${r.temAltitude === false ? '<p class="nota">O arquivo não traz a altitude, e o caminho sai das ruas de Belo Horizonte.</p>' : `<div class="r-relevo"><p>${relevo(r)}</p>${barraFaixas(r)}<div id="r-perfil"></div></div>`}
      <div class="r-campo">${bike ? `<label for="r-vel">Velocidade no plano <output id="r-vel-valor">${E.vel} km/h</output></label>
        <input id="r-vel" type="range" min="${VEL.de}" max="${VEL.ate}" step="1" value="${E.vel}">` : `<label for="r-pace">Meta de pace <output id="r-pace-valor">${minSeg(E.pace / 60)} por km</output></label>
        <input id="r-pace" type="range" min="${PACE.de}" max="${PACE.ate}" step="${PACE.passo}" value="${E.pace}" aria-valuetext="${minSeg(E.pace / 60)} por km">`}
        <p class="nota" id="r-pace-nota">${pace.nota}</p>
        <details class="r-mais"><summary>Tempo em cada km</summary><table class="r-tabela"><thead><tr><th scope="col">km</th><th scope="col">${bike ? 'km/h' : 'pace'}</th><th scope="col">no relógio</th></tr></thead><tbody id="r-parciais">${pace.parciais}</tbody></table>
          <p class="nota">${bike ? 'A conta usa o peso de 90 kg para a pessoa com a bicicleta, sem motor. Com bicicleta elétrica, a subida demora menos.' : 'O pace muda para o esforço ser parecido: mais lento onde sobe, na sua meta onde é plano.'}</p></details></div>
      ${r.passos ? `<div class="r-sair"><a class="botao" id="r-google" target="_blank" rel="noopener" href="https://www.google.com/maps">Abrir no Google Maps</a><div id="r-trechos" class="r-linha" hidden></div>
        <div class="r-linha"><button type="button" class="botao vazado" data-acao="gpx">Baixar GPX</button>${/^http/.test(location.protocol) ? '<button type="button" class="botao vazado" data-acao="link">Copiar link</button>' : ''}</div>
        <p class="nota" id="r-google-nota"></p>
        <details class="r-mais"><summary>Como usar o GPX</summary>
          <p>Ele leva a rota para o relógio ou para o app de ${bike ? 'pedal' : 'corrida'}. O Google Maps não abre esse arquivo: para ele, use o botão azul.</p>
          <ol><li>Toque em "Baixar GPX".</li><li>Abra o arquivo no app do seu relógio e salve a rota. No Strava e no Polar, envie pelo site.</li><li>Mande para o relógio e selecione a rota antes de começar.</li></ol>
          <p><a href="#/gpx">Passo a passo para cada app e relógio</a></p></details>
        ${E.modo === 'montar' ? '' : '<button type="button" class="r-link" data-acao="ajustar">Mudar esta rota no mapa</button>'}</div>` : ''}
      <div class="r-vai"><h2>No caminho</h2>
        ${todos.length ? '<p class="nota">O pin abre o ponto exato no Google Maps.</p>' : ''}
        ${todos.length ? `<ol class="r-caminho">${primeiros.map(itemCaminho).join('')}</ol>${resto.length ? `<details class="r-mais" data-k="resto"><summary>Mais ${plural(resto.length, 'lugar', 'lugares')}</summary><ol class="r-caminho">${resto.map(itemCaminho).join('')}</ol></details>` : ''}` : '<p class="nota">Nenhum dos lugares do site fica neste caminho.</p>'}
        ${todos.length ? `<button type="button" class="botao vazado" data-acao="pins">Exportar pins</button>` : ''}
        ${casas ? `<p>${plural(casas, 'casa ou prédio tombado', 'casas e prédios tombados')} além desses.</p>` : ''}
        ${r.ruas && r.ruas.length ? `<details class="r-mais"><summary>Rua por rua</summary><ol>${r.ruas.map(q => `<li>${esc(q.nome)} <small>${metrosOuKm(q.m)}</small></li>`).join('')}</ol></details>` : ''}</div>
      <p class="nota">Distância, tempo e ladeiras são estimativas. O mapa não sabe como estão ${bike ? 'o asfalto, a ciclovia' : 'a calçada'}, a iluminação e o movimento, nem se o bar está aberto: confira antes de ir.</p>`;
  }

  function pintar() {
    const c = $('r-corpo'), r = atual(), [titulo] = MODOS[E.modo] || [], sozinho = E.modo === 'sugerir' && E.tela === 'resultado' || E.modo === 'prontas' && r || E.modo === 'arquivo' && r;
    const topo = E.modo ? `<div class="r-topo">${sozinho ? `<button type="button" data-acao="voltar">${E.modo === 'sugerir' ? 'Mudar o pedido' : E.modo === 'prontas' ? 'Outras rotas prontas' : 'Abrir outro arquivo'}</button>` : '<a href="#/rotas">Todas as formas</a>'}</div>${sozinho ? '' : `${comoVai()}<h1 class="r-titulo">${titulo}</h1>`}` : '';
    const abertos = [...c.querySelectorAll('details[data-k][open]')].map(d => d.dataset.k), y = c.scrollTop, foco = document.activeElement && c.contains(document.activeElement) ? seletor(document.activeElement) : '';
    c.innerHTML = topo + (!R && E.modo && E.modo !== 'prontas' ? '<p class="nota" role="status">Preparando as ruas…</p>' : (sozinho ? '' : pedidos[E.modo]()) + (r ? resultado(r) : ''));
    for (const k of abertos) { const d = c.querySelector(`details[data-k=${k}]`); if (d) d.open = true; }
    c.scrollTop = sozinho ? 0 : y;
    if (foco) { const f = c.querySelector(foco); if (f) f.focus({ preventScroll: true }); }
    $('r-contagem').innerHTML = r ? `<b>${num(r.km, 1)} km</b> sobe ${num(r.sobe)} m` : `<b>${CURTOS[E.modo] || 'Rotas'}</b>`;
    rotuloGaveta();
    dica();
    if (r) { if ($('r-perfil')) desenharPerfil(r); if (r.passos) setTimeout(() => ligarGoogle(r)); }
  }
  const seletor = e => e.id ? '#' + e.id : ['jeito', 'campo', 'rank', 'tema', 'opcao', 'km', 'tipo', 'parada', 'acao'].filter(k => e.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(e.dataset[k])}"]`).concat(e.dataset.valor !== undefined ? [`[data-valor="${CSS.escape(e.dataset.valor)}"]`] : []).join('');
  function dica() {
    const d = $('r-dica'), t = !R ? '' : E.modo === 'montar' ? E.pontos.length ? E.pontos.length < 2 ? 'Toque no próximo ponto' : '' : 'Toque onde a rota começa' : E.modo === 'sugerir' && !E.de || E.modo === 'ate' && !E.de || (E.modo === 'lugares' || E.modo === 'carro') && !E.de ? 'Toque no ponto de saída' : E.modo === 'ate' && !E.ate ? 'Toque aonde quer chegar' : E.modo === 'lugares' && !E.escolhidas.length ? 'Toque nos lugares' : '';
    d.textContent = t;
    d.hidden = !t;
    $('r-desfazer').hidden = !(E.modo === 'montar' && E.pontos.length);
  }

  // ---------------------------------------------------------------- perfil de ladeiras
  function desenharPerfil(r) {
    const v = r.perfil, L = 340, A = 142, x0 = 38, x1 = L - 6, y0 = 10, y1 = A - 24, zs = v.map(p => p.z);
    const min = Math.min(...zs), max = Math.max(...zs), folga = Math.max(0, 30 - (max - min)) / 2, a = Math.floor((min - folga) / 5) * 5, b = a + Math.ceil((max + folga - a) / 10) * 10;
    const X = d => x0 + d / r.metros * (x1 - x0), Y = z => y1 - (z - a) / (b - a) * (y1 - y0), P = p => `${X(p.d).toFixed(1)} ${Y(p.z).toFixed(1)}`;
    const passo = [.25, .5, 1, 2, 5, 10].find(s => r.km / s <= 6) || 10, marcasX = [];
    for (let k = 0; k <= r.km + .001; k += passo) marcasX.push(k);
    const ps = pedacos(r), c = $('r-perfil');
    c.innerHTML = `<svg viewBox="0 0 ${L} ${A}" tabindex="0" role="img" aria-label="Perfil de altitude: de ${num(min)} a ${num(max)} metros. Use as setas para percorrer.">
      ${[a, (a + b) / 2, b].map(z => `<path class="grade" d="M${x0} ${Y(z)}H${x1}"/><text x="${x0 - 5}" y="${Y(z) + 4}" text-anchor="end">${num(z)}</text>`).join('')}
      ${ps.map(([f, q]) => `<path fill="${S.COR_FAIXA[f]}" opacity="${f ? .5 : .2}" d="M${X(q[0].d).toFixed(1)} ${y1}L${q.map(P).join('L')}L${X(q[q.length - 1].d).toFixed(1)} ${y1}Z"/>`).join('')}
      ${ps.map(([f, q]) => `<path class="linha" stroke="${S.COR_FAIXA[f]}" d="M${q.map(P).join('L')}"/>`).join('')}
      ${marcasX.map(k => `<text x="${X(k * 1000)}" y="${A - 7}" text-anchor="${k ? 'middle' : 'start'}">${num(k, 2)}${k ? '' : ' km'}</text>`).join('')}
      <g class="mira" hidden><path d="M0 ${y0}V${y1}"/><circle r="5"/></g></svg>
      <p class="r-leitura" aria-live="polite">Altitude em metros. Passe o mouse ou o dedo para ver cada trecho.</p>`;
    const s = c.querySelector('svg'), mira = c.querySelector('.mira'), leitura = c.querySelector('.r-leitura'), base = leitura.innerHTML;
    let j = -1;
    const ir = i => {
      j = Math.max(0, Math.min(v.length - 1, i));
      const p = v[j], inc = Math.round(p.i * 100);
      mira.hidden = false;
      mira.setAttribute('transform', `translate(${X(p.d).toFixed(1)} 0)`);
      mira.querySelector('circle').setAttribute('cy', Y(p.z).toFixed(1));
      leitura.innerHTML = `<b>${num(p.d / 1000, 1)} km</b> a ${num(p.z)} m de altitude, ${Math.abs(inc) < 2 ? 'plano' : `${inc > 0 ? 'subindo' : 'descendo'} ${Math.abs(inc)}%`}`;
      if (pronto) mapa.getSource('cursor').setData(col([ponto(grau(p))]));
    };
    const sair = () => { mira.hidden = true; leitura.innerHTML = base; j = -1; if (pronto) mapa.getSource('cursor').setData(col([])); };
    const aoMover = e => { const q = s.getBoundingClientRect(); ir(Math.round(((e.clientX - q.left) / q.width * L - x0) / (x1 - x0) * (v.length - 1))); };
    s.addEventListener('pointermove', aoMover);
    s.addEventListener('pointerdown', aoMover);
    s.addEventListener('pointerleave', sair);
    s.addEventListener('blur', sair);
    s.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); ir(j < 0 ? 0 : j + d * Math.max(1, Math.round(v.length / 60))); } });
  }

  // ---------------------------------------------------------------- exportar
  const latlon = p => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;
  const linkGoogle = (ps, jeito = E.bike ? 'bicycling' : 'walking') => `https://www.google.com/maps/dir/?api=1&origin=${latlon(ps[0])}&destination=${latlon(ps[ps.length - 1])}${ps.length > 2 ? '&waypoints=' + encodeURIComponent(ps.slice(1, -1).map(latlon).join('|')) : ''}&travelmode=${jeito}`;
  /** O Google aceita 9 paradas por link. Rota que precisa de mais vira dois ou três links. */
  function ligarGoogle(r) {
    if (!$('r-google') || r !== atual()) return;
    let partes = r.google;
    if (!partes) {
      let q;
      for (const n of [1, 2, 3]) { q = R.paradas(r.passos, 9 * n + n - 1); if (q.parecido > .85) break; }
      partes = [];
      for (let i = 0; i < q.pontos.length - 1; i += 10) partes.push(q.pontos.slice(i, i + 11));
      r.google = partes;
    }
    const varios = partes.length > 1, t = $('r-trechos');
    $('r-google').href = linkGoogle(partes[0]);
    $('r-google').textContent = varios ? 'Google Maps: trecho 1' : 'Abrir no Google Maps';
    t.hidden = !varios;
    t.innerHTML = partes.slice(1).map((p, i) => `<a class="botao vazado" target="_blank" rel="noopener" href="${linkGoogle(p)}">Trecho ${i + 2}</a>`).join('');
    $('r-google-nota').textContent = `O Google refaz o caminho entre as paradas e pode mudar um pouco.${varios ? ' Ele aceita 9 paradas por vez, por isso os trechos.' : ''} O GPX guarda o traçado exato, para relógio e Strava.`;
  }
  /** O arquivo leva o traçado com altitude e, como pontos com nome, só os lugares que a pessoa marcou. */
  S.gpx = (r, nome) => {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="BH a pé e de bike" xmlns="http://www.topografix.com/GPX/1/1">\n${marcados(r).map(l => `<wpt lat="${l.lat.toFixed(6)}" lon="${l.lon.toFixed(6)}"><name>${esc(l.n)}</name></wpt>\n`).join('')}<trk><name>${esc(nome)}</name><type>${r.bike ? 'cycling' : 'running'}</type><trkseg>\n${r.linha.map(p => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"><ele>${p[2].toFixed(1)}</ele></trkpt>`).join('\n')}\n</trkseg></trk>\n</gpx>\n`;
  };
  const jeitoDe = r => r.bike ? ['BH de bike', 'bh-de-bike'] : ['BH a pé', 'bh-a-pe'], kmDe = r => num(r.km, 1).replace(',', '_') + 'km';
  const baixarGpx = r => S.baixar(S.gpx(r, E.nome || `${jeitoDe(r)[0]}, ${num(r.km, 1)} km`), 'application/gpx+xml', `${jeitoDe(r)[1]}-${kmDe(r)}.gpx`);
  async function copiarLink(onde) {
    const u = location.href.split('#')[0] + onde;
    try { await navigator.clipboard.writeText(u); avisar('Link copiado.'); }
    catch { window.prompt('Copie o link da rota:', u); }
  }
  function lerArquivo(texto) {
    const d = new DOMParser().parseFromString(texto, 'text/xml'), nome = q => [...d.getElementsByTagNameNS('*', q)], um = (e, q) => { const f = e.getElementsByTagNameNS('*', q)[0]; return f ? parseFloat(f.textContent) : undefined; };
    let p = nome('trkpt');
    if (!p.length) p = nome('rtept');
    if (p.length) return p.map(e => [+e.getAttribute('lon'), +e.getAttribute('lat'), um(e, 'ele')]);
    p = nome('Trackpoint').filter(e => um(e, 'LatitudeDegrees') !== undefined);
    if (p.length) return p.map(e => [um(e, 'LongitudeDegrees'), um(e, 'LatitudeDegrees'), um(e, 'AltitudeMeters')]);
    return nome('LineString').flatMap(l => { const c = l.getElementsByTagNameNS('*', 'coordinates')[0]; return c ? c.textContent.trim().split(/\s+/).map(q => q.split(',').map(Number)) : []; }).map(q => [q[0], q[1], q[2] || undefined]);
  }
  async function abrirArquivo(f) {
    let pts = [];
    try { pts = lerArquivo(await f.text()).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])); } catch { /* cai no aviso abaixo */ }
    if (pts.length < 2) return avisar('Esse arquivo não tem um trajeto. Ele precisa ser GPX, TCX ou KML.');
    const r = R.lerTraco(pts);
    if (!r) return avisar('O trajeto desse arquivo é curto demais.');
    if (r.naCidade < .02) return avisar('Esse trajeto passa longe de Belo Horizonte.');
    E.opcoes = [r]; E.atual = 0; E.nome = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    pintar();
    desenhar(true);
  }

  // ---------------------------------------------------------------- ligações com a página
  function gaveta(abrir) { if (abrir && camadas && celular()) camadas.fechar(); $('r-painel').classList.toggle('aberto', abrir); $('r-puxador').setAttribute('aria-expanded', abrir); rotuloGaveta(); }
  function rotuloGaveta() { $('r-puxador').querySelector('.abrir').textContent = $('r-painel').classList.contains('aberto') ? 'Ver mapa' : atual() ? 'Ver rota' : 'Opções'; }
  $('r-puxador').addEventListener('click', () => { gaveta(!$('r-painel').classList.contains('aberto')); if (atual()) enquadrar(atual().linha); });
  $('r-desfazer').addEventListener('click', () => { E.pontos.pop(); calcular(); });
  const corpo = $('r-corpo');
  corpo.addEventListener('click', ev => {
    const b = ev.target.closest('button, a');
    if (!b) return;
    const d = b.dataset;
    if (d.jeito) return trocarJeito(d.jeito);
    if (d.ver) return irAte(S.lugares[+d.ver]);
    if (d.parada) return alternarParada(S.lugares[+d.parada]);
    if (d.tipo) { const l = E.tipos.includes(d.tipo) ? E.tipos.filter(k => k !== d.tipo) : [...E.tipos, d.tipo]; E.tipos = l.length ? l : [...S.TIPOS]; pintar(); desenhar(); return gravar(); }
    if (d.campo) {
      E[d.campo] = d.valor === 'true' || d.valor === 'false' ? d.valor === 'true' : d.campo === 'aMais' || d.campo === 'quantos' ? +d.valor : d.valor;
      return E.modo === 'sugerir' || d.campo === 'quantos' ? pintar() : calcular();
    }
    if (d.rank) { E.ranking = E.ranking.includes(d.rank) ? E.ranking.filter(k => k !== d.rank) : [...E.ranking, d.rank]; return pintar(); }
    if (d.tema) { E.tema = d.tema; return pintar(); }
    if (d.km) { E.km = +d.km; return pintar(); }
    if (d.opcao) return escolherOpcao(+d.opcao);
    if (d.tirarPonto) { E.pontos.splice(+d.tirarPonto, 1); return calcular(); }
    if (d.tirarParada) return alternarLugar(R.lugares[+d.tirarParada]);
    if (d.tirarLugar) { E[d.tirarLugar] = null; E.opcoes = []; pintar(); desenhar(); const c = $('r-' + d.tirarLugar); if (c && !celular()) c.focus(); return; }
    if (d.onde) return navigator.geolocation.getCurrentPosition(p => { const l = lugarEm(p.coords.longitude, p.coords.latitude); if (l) definir(d.onde, l); }, () => avisar('A localização não está disponível. Toque no mapa.'), { enableHighAccuracy: true, timeout: 12000 });
    const r = atual();
    switch (d.acao) {
      case 'buscar': if (!E.de) avisar('Antes, diga de onde você sai.'); else calcular(true); break;
      case 'voltar': E.opcoes = []; E.tela = 'pedido'; E.nome = ''; pintar(); desenhar(); gravar(); break;
      case 'desfazer': E.pontos.pop(); calcular(); break;
      case 'limpar': E.pontos = []; calcular(); break;
      case 'gpx': baixarGpx(r); break;
      case 'link': copiarLink(endereco(r)); break;
      case 'link-carro': copiarLink(enderecoCarro()); break;
      case 'pins': { const km = new Map(r.lugares.map(q => [q.l.i, q.d])); S.exportarPins({ itens: S.itensPins(r.lugares.map(q => q.l), l => `km ${num(km.get(l.i) / 1000, 1)}`), tipos: S.TIPOS_PINS, nome: E.nome || `${jeitoDe(r)[0]}, ${num(r.km, 1)} km`, arquivo: `pins-${kmDe(r)}` }); break; }
      case 'pins-raio': { const l = noRaio(), a = new Map(l.map(q => [q.l.i, q.d])); E.paradas.forEach(q => S.pins.add(q.i)); S.exportarPins({ itens: S.itensPins([...new Set([...E.paradas, ...l.map(q => q.l)])], q => a.has(q.i) ? 'a ' + metrosOuKm(a.get(q.i)) : ''), tipos: S.TIPOS_PINS, nome: `Perto de ${E.de.nome}`, arquivo: 'pins-por-perto' }); break; }
      case 'principais': E.paradas = ordenar(noRaio().filter(q => q.d > 120).slice(0, 6).map(q => q.l)); pintar(); desenhar(); gravar(); break;
      case 'ajustar': E.nome = ''; location.hash = endereco(r); break;
    }
  });
  corpo.addEventListener('change', ev => { const t = ev.target; if (t.id === 'r-arquivo' && t.files[0]) abrirArquivo(t.files[0]); if (t.id === 'r-raio') { pintar(); desenhar(true); gravar(); } });
  corpo.addEventListener('input', ev => {
    const t = ev.target;
    if (t.id === 'r-km-campo') { E.km = +t.value; $('r-km-valor').textContent = num(E.km, 1) + ' km'; corpo.querySelectorAll('[data-km]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.km === E.km)); }
    if (t.id === 'r-pace') mudarPace(+t.value);
    if (t.id === 'r-vel') mudarVel(+t.value);
    if (t.id === 'r-raio') { E.raio = +t.value; $('r-raio-valor').textContent = num(E.raio, 1) + ' km'; if (pronto) mapa.getSource('raio').setData(col([circulo(R.grau(E.de.i), E.raio * 1000)])); }
    if (t.dataset.lugar) sugerirLugar(t);
  });
  let achados = [], marcado = 0;
  function sugerirLugar(t) {
    const l = $('r-sug-' + t.dataset.lugar);
    achados = R ? R.achar(t.value) : [];
    if (t.dataset.lugar === 'mais') achados = achados.filter(a => a.lugar);
    marcado = 0;
    l.hidden = t.value.trim().length < 2;
    t.setAttribute('aria-expanded', !l.hidden);
    l.innerHTML = achados.length ? achados.map((a, j) => `<li role="option" data-achado="${j}" aria-selected="${!j}"><b>${esc(a.nome)}</b><small>${esc(a.sub)}</small></li>`).join('') : '<li class="vazio">Lugar não encontrado. Toque no mapa.</li>';
  }
  function definir(k, l) {
    $('r-painel').classList.remove('buscando');
    if (E.modo === 'montar') { E.pontos = [l]; if (celular()) gaveta(false); calcular(); enquadrar([R.grau(l.i)], 15.5); return; }
    E[k] = l;
    mudou();
  }
  const usarAchado = (t, j) => { const a = achados[j]; if (!a) return; if (t.dataset.lugar === 'mais') { $('r-painel').classList.remove('buscando'); if (!E.escolhidas.includes(R.lugares[a.lugar.i])) alternarLugar(R.lugares[a.lugar.i]); } else definir(t.dataset.lugar, { i: a.no, nome: a.nome }); };
  corpo.addEventListener('mousedown', ev => { if (ev.target.closest('.sugestoes')) ev.preventDefault(); });
  corpo.addEventListener('click', ev => { const li = ev.target.closest('[data-achado]'); if (li) usarAchado(li.closest('.busca').querySelector('input'), +li.dataset.achado); });
  corpo.addEventListener('focusout', ev => { if (ev.target.dataset.lugar) setTimeout(() => { if (!(document.activeElement && document.activeElement.dataset.lugar)) $('r-painel').classList.remove('buscando'); const l = $('r-sug-' + ev.target.dataset.lugar); if (l) l.hidden = true; }, 150); });
  corpo.addEventListener('focusin', ev => {
    if (!ev.target.dataset.lugar) return;
    // No celular o teclado cobre meia tela: a gaveta sobe e o campo vai para o topo.
    if (celular()) { $('r-painel').classList.add('buscando'); ev.target.closest('.r-campo').scrollIntoView(); }
    if (ev.target.value) sugerirLugar(ev.target);
  });
  corpo.addEventListener('keydown', ev => {
    const t = ev.target;
    if (!t.dataset.lugar) return;
    if (ev.key === 'Enter') { ev.preventDefault(); usarAchado(t, marcado); }
    if (ev.key === 'Escape') $('r-sug-' + t.dataset.lugar).hidden = true;
    if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && achados.length) { ev.preventDefault(); marcado = (marcado + (ev.key === 'ArrowDown' ? 1 : achados.length - 1)) % achados.length; [...$('r-sug-' + t.dataset.lugar).children].forEach((li, j) => li.setAttribute('aria-selected', j === marcado)); }
  });

  const lerProntas = () => window.BH_ROTAS || [], prontasDe = () => lerProntas().map((r, i) => [r, i]).filter(([r]) => !!r.bike === E.bike);
  S.rotas = {
    async abrir(modo = '', q = '') {
      const u = new URLSearchParams(q), novo = MODOS[modo] ? modo : '', trocou = novo !== E.modo;
      E.modo = novo;
      // Um link guarda se a rota é a pé ou de bike; uma rota pronta também.
      if (novo === 'montar' && u.has('p')) porBike(u.get('m') === 'bike');
      if (novo === 'prontas' && lerProntas()[u.get('r')]) porBike(!!lerProntas()[u.get('r')].bike);
      if (u.has('m') && !u.has('p')) porBike(u.get('m') === 'bike');
      if (trocou || q) { E.opcoes = []; E.atual = 0; E.tela = 'pedido'; E.nome = ''; conta++; }
      pintar();
      gaveta(!(novo === 'montar' && celular())); // no celular, quem monta precisa do mapa inteiro
      S.biblioteca.then(() => { if (document.body.dataset.na === 'rotas') criarMapa(); }, () => avisar(S.SEM_MAPA, true));
      try { R = await S.carregarRuas(); } catch { return avisar('Os dados das ruas não abriram. Recarregue a página.', true); }
      if (E.modo !== novo) return;
      R.modo(E.bike);
      if (novo === 'montar' && u.has('p')) {
        E.pontos = lerPontos(u.get('p'));
        E.volta = { fechar: 'fechar', mesmo: 'mesmo' }[u.get('v')] || '';
        E.entre = { ver: 'ver', plano: 'plano' }[u.get('c')] || '';
        await calcular();
        E.nome = (u.get('n') || '').slice(0, 80);
        pintar();
        return desenhar(true);
      }
      if (u.has('de')) { const [l] = lerPontos(u.get('de')); if (l) E.de = l; }
      if (novo === 'carro') {
        const t = [...(u.get('t') || '')].map(c => S.TIPOS[c]).filter(Boolean), km = +u.get('raio');
        if (t.length) E.tipos = t;
        if (km >= .5 && km <= 15) E.raio = km;
        if (u.has('l')) E.paradas = u.get('l').split('~').map(k => S.porSlug.get(k)).filter(Boolean).slice(0, MAIS_PARADAS);
        if (!E.de) E.paradas = [];
        pintar();
        desenhar(true);
        return gravar();
      }
      if (novo === 'lugares') {
        const l = S.porSlug.get(u.get('i')), t = S.TIPOS.includes(u.get('tema'));
        if (l && !E.escolhidas.includes(R.lugares[l.i]) && E.escolhidas.length < R.MAIS_LUGARES) E.escolhidas = [...E.escolhidas, R.lugares[l.i]];
        if (t) E.tema = u.get('tema');
      }
      if (novo === 'prontas' && u.has('r')) {
        const r = lerProntas()[+u.get('r')];
        if (r) { E.opcoes = [R.montar(lerPontos(r.p).map(p => p.i))].filter(Boolean); E.nome = r.nome; E.saida = r.saida; E.recado = r.aviso; }
      } else if (q) history.replaceState(null, '', '#/rotas/' + novo);
      if (novo === 'ate' && E.de && E.ate || novo === 'lugares' && E.de && E.escolhidas.length || novo === 'montar' && E.pontos.length > 1) return calcular();
      pintar();
      desenhar(true);
    },
  };
})(window.BH);
