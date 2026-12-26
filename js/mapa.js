// O que os mapas do site têm em comum e a página do mapa: lugares, ladeiras, bairros e ficha do lugar.
(function (S) {
  const $ = id => document.getElementById(id), esc = S.esc, num = S.num;
  const OFM = 'https://tiles.openfreemap.org';

  // ---------------------------------------------------------------- cores e símbolos
  // As cores dos tipos passam no teste para daltonismo e nunca vêm sozinhas: há sempre o símbolo ou o nome.
  S.COR_TIPO = ['#e8a800', '#1f4fa3', '#c74a96', '#2f8a4f'];
  S.COR_FAIXA = ['#2f6fce', '#eda968', '#dd7038', '#b23a1e', '#6d1410'];
  S.NOME_FAIXA = ['plano', 'leve', 'puxado', 'íngreme', 'pirambeira'];
  S.TEXTO_FAIXA = ['até 3%', '3 a 6%', '6 a 10%', '10 a 15%', '15% ou mais'];
  const TRACO = ['M7.200 4h9.600l-1.300 16h-7zM7.800 9.500h8.400', 'M3.500 9 12 4l8.500 5zM6 9.500V17M10 9.500V17M14 9.500V17M18 9.500V17M4 20h16', 'M4 6.500h16v3.500a2 2 0 0 0 0 4v3.500H4V14a2 2 0 0 0 0-4zM14 7v10', 'M12 21v-8M12 14.500a5.500 5.500 0 1 1 0-11 5.500 5.500 0 0 1 0 11z'];
  // Dentro dos bares, o desenho muda com o grupo: estrela para premiado, relógio para antigo, cesta para mercado.
  const TRACO_BAR = { w: 'M12 3.800l2.500 5.200 5.700.7-4.200 3.900 1.100 5.600-5.100-2.800-5.100 2.800 1.100-5.600-4.200-3.900 5.700-.7z', v: 'M12 4.200a7.800 7.800 0 1 1 0 15.600 7.800 7.800 0 0 1 0-15.600zM12 7.800V12l3 2', f: 'M4 10h16l-1.800 9.500H5.800zM8 10l3-5.500M16 10l-3-5.500' };
  const traco = (c, g) => TRACO_BAR[g] || TRACO[c];
  S.selo = (c, extra = '') => `<svg class="selo t${c} ${extra && 'g-' + extra}" viewBox="0 0 24 24" aria-hidden="true"><path d="${traco(c, extra)}"/></svg>`;
  S.seloDe = l => S.selo(l.c, l.u && l.u[0]);
  /** Símbolo redondo para o mapa, desenhado uma vez por tipo e grupo. */
  function imagem(c, g = '') {
    const t = document.createElement('canvas'), x = t.getContext('2d'), escuro = g === 'w', AZUL = '#14213a';
    t.width = t.height = 60;
    const bola = (r, cor) => { x.beginPath(); x.arc(30, 30, r, 0, 7); x.fillStyle = cor; x.fill(); };
    bola(28, '#fff');
    bola(25, g === 's' || escuro ? AZUL : S.COR_TIPO[c]);
    if (g === 's') bola(20.5, S.COR_TIPO[0]);
    if (g === 'v') bola(21.5, '#fff3cf');
    x.translate(12, 12); x.scale(1.5, 1.5);
    x.strokeStyle = escuro ? '#ffc21a' : c ? '#fff' : AZUL; x.lineWidth = 2.1; x.lineCap = x.lineJoin = 'round';
    const p = new Path2D(traco(c, g));
    if (escuro) { x.fillStyle = '#ffc21a'; x.fill(p); }
    x.stroke(p);
    return x.getImageData(0, 0, 60, 60);
  }

  // ---------------------------------------------------------------- base dos mapas
  S.biblioteca = new Promise((ok, erro) => {
    const s = $('maplibre');
    if (window.maplibregl) return ok();
    if (s.dataset.falhou) return erro();
    s.addEventListener('load', ok);
    s.addEventListener('error', erro);
  });
  S.biblioteca.catch(() => {});
  // Vários visualizadores de arquivo do celular mostram a página, mas não deixam ela usar a internet.
  S.SEM_MAPA = /^http/.test(location.protocol) ? 'Não foi possível carregar o mapa. Verifique a internet e recarregue a página.' : 'O mapa precisa da internet, e este visualizador pode estar bloqueando. Abra o arquivo no Chrome.';
  let ruas;
  /** Dados das ruas (3 MB): só são lidos quando alguém abre o mapa ou as rotas. */
  S.carregarRuas = () => ruas || (ruas = new Promise((ok, erro) => {
    if (window.BH_RUAS) return ok();
    const s = document.createElement('script');
    s.src = 'dados/ruas.js';
    s.onload = ok;
    s.onerror = () => { ruas = null; erro(); };
    document.head.append(s);
  }).then(() => new Promise(ok => setTimeout(() => { S.R = S.R || S.abrirRuas(window.BH_RUAS); ok(S.R); }, 30))));

  S.col = f => ({ type: 'FeatureCollection', features: f });
  S.ponto = (c, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
  let feitos;
  S.pontos = () => feitos || (feitos = S.col(S.lugares.map(l => S.ponto([l.lon, l.lat], { i: l.i, c: l.c, p: l.p, n: l.n, u: l.u, d: 't' + l.c + (l.u && l.u !== 'o' ? l.u[0] : ''), m: +(l.p === 1), q: +(l.p < 3), o: 100 - l.p * 10 - (l.s ? 5 : 0) }))));
  let subindo;
  S.ladeirasDoMapa = () => subindo || (subindo = S.R.ladeiras());

  S.criarMapa = (onde, avisar, opcoes) => {
    const m = new maplibregl.Map({ container: onde, style: OFM + '/styles/positron', bounds: S.limites, minZoom: 10, maxZoom: 19, maxBounds: [[-44.35, -20.25], [-43.6, -19.6]], ...S.GIRO,
      attributionControl: { compact: true, customAttribution: 'Altitude, ciclovias e cadastro: Prefeitura de BH' },
      locale: { 'NavigationControl.ZoomIn': 'Aproximar', 'NavigationControl.ZoomOut': 'Afastar', 'AttributionControl.ToggleAttribution': 'Mostrar créditos do mapa', ...S.GIRO_TEXTOS }, ...opcoes });
    window.addEventListener('resize', () => m.resize());
    S.controles(m, avisar);
    m.on('style.load', () => {
      for (const c of m.getStyle().layers) {
        if (c.type === 'fill-extrusion') m.removeLayer(c.id);
        else if (c.type === 'background') m.setPaintProperty(c.id, 'background-color', '#f4f4f1');
        else if (c.type === 'fill' && /park|wood|grass|landcover|green/.test(c.id)) m.setPaintProperty(c.id, 'fill-color', '#dce9d3');
        else if (c.type === 'fill' && /water/.test(c.id)) m.setPaintProperty(c.id, 'fill-color', '#b9d3ee');
      }
      for (let c = 0; c < 4; c++) m.addImage('t' + c, imagem(c), { pixelRatio: 2 });
      for (const g of 'wsvf') m.addImage('t0' + g, imagem(0, g), { pixelRatio: 2 });
      setTimeout(() => { const c = m.getContainer().querySelector('.maplibregl-ctrl-attrib'); if (c) { c.classList.remove('maplibregl-compact-show'); c.removeAttribute('open'); } }, 5000);
    });
    return m;
  };
  /** Ruas pintadas pela inclinação. As planas ficam sem cor. */
  // De longe a cor é a média do bairro; ao aproximar, a de cada rua. São médias, então a escala é outra: nenhum bairro chega perto da pior rua dele.
  S.CORTES_BAIRRO = [4, 6, 8, 10];
  S.COR_BAIRRO = ['#f6e6d0', '#f0bd86', '#de7d44', '#b23a1e', '#6d1410'];
  S.corBairro = b => b.km < 1 ? '#dfe3ea' : S.COR_BAIRRO[S.CORTES_BAIRRO.filter(c => b.inc >= c).length];
  S.TEXTO_BAIRRO = S.COR_BAIRRO.map((c, i, t) => i ? i === t.length - 1 ? '10% ou mais' : `${S.CORTES_BAIRRO[i - 1]} a ${S.CORTES_BAIRRO[i]}%` : 'até 4%');
  S.ZOOM_RUAS = 12.7;
  const some = (a, b) => ['interpolate', ['linear'], ['zoom'], S.ZOOM_RUAS - .3, a, S.ZOOM_RUAS + .3, b];
  /** Mostra ou esconde as ladeiras; "forca" enfraquece as cores quando há uma rota por cima. */
  S.verLadeiras = (m, sim, forca = 1) => {
    for (const c of ['ladeiras', 'ladeiras-bairro']) m.setLayoutProperty(c, 'visibility', sim ? 'visible' : 'none');
    m.setPaintProperty('ladeiras', 'line-opacity', some(0, .85 * forca));
    m.setPaintProperty('ladeiras-bairro', 'fill-opacity', some(.62 * forca, 0));
  };
  S.camadaLadeiras = (m, antes) => {
    m.addSource('ladeiras-bairro', { type: 'geojson', data: S.col(S.bairros.map(b => ({ type: 'Feature', properties: { cor: S.corBairro(b) }, geometry: { type: 'MultiPolygon', coordinates: b.aneis.map(r => [r]) } }))) });
    m.addLayer({ id: 'ladeiras-bairro', type: 'fill', source: 'ladeiras-bairro', maxzoom: S.ZOOM_RUAS + .3, paint: { 'fill-color': ['get', 'cor'], 'fill-outline-color': '#fff', 'fill-opacity': some(.62, 0) } }, antes);
    m.addSource('ladeiras', { type: 'geojson', data: S.col([]), tolerance: .6, attribution: '' });
    m.addLayer({ id: 'ladeiras', type: 'line', source: 'ladeiras', minzoom: S.ZOOM_RUAS - .3, layout: { 'line-cap': 'round', 'line-sort-key': ['get', 'f'] }, paint: { 'line-color': ['match', ['get', 'f'], 1, S.COR_FAIXA[1], 2, S.COR_FAIXA[2], 3, S.COR_FAIXA[3], S.COR_FAIXA[4]],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 'f'], 1, .35, 2, .7, 3, 1.1, 1.5], 14, ['match', ['get', 'f'], 1, 1.4, 2, 2, 3, 2.8, 3.4], 17, ['match', ['get', 'f'], 1, 4, 2, 5, 3, 6, 7]], 'line-opacity': some(0, .85) } }, antes);
  };
  S.COR_CICLO = '#00868b';
  /** Ciclovias e ciclofaixas em linha cheia; onde o espaço é dividido, em linha tracejada. */
  S.camadaCiclovias = (m, antes) => {
    m.addSource('ciclovias', { type: 'geojson', data: S.col(S.ciclovias.map(c => ({ type: 'Feature', properties: { t: c.t }, geometry: { type: 'LineString', coordinates: c.c } }))) });
    const larga = k => ['interpolate', ['linear'], ['zoom'], 11, 1.8 * k, 14, 3.4 * k, 17, 6 * k], canto = { 'line-cap': 'butt', 'line-join': 'round', visibility: 'none' };
    m.addLayer({ id: 'ciclovias-borda', type: 'line', source: 'ciclovias', layout: canto, paint: { 'line-color': '#fff', 'line-width': larga(1.8), 'line-opacity': .85 } }, antes);
    m.addLayer({ id: 'ciclovias', type: 'line', source: 'ciclovias', filter: ['==', ['get', 't'], 1], layout: canto, paint: { 'line-color': S.COR_CICLO, 'line-width': larga(1) } }, antes);
    m.addLayer({ id: 'ciclovias-dividida', type: 'line', source: 'ciclovias', filter: ['==', ['get', 't'], 2], layout: canto, paint: { 'line-color': S.COR_CICLO, 'line-width': larga(1), 'line-dasharray': [1.6, 1.2] } }, antes);
  };
  S.verCiclovias = (m, sim) => { for (const c of ['ciclovias-borda', 'ciclovias', 'ciclovias-dividida']) m.setLayoutProperty(c, 'visibility', sim ? 'visible' : 'none'); };
  S.camadaApoio = m => {
    m.addSource('apoio', { type: 'geojson', data: S.col([]) });
    m.addLayer({ id: 'apoio', type: 'circle', source: 'apoio', minzoom: 11, paint: { 'circle-color': ['match', ['get', 't'], 'agua', '#2aa7d8', '#5b6577'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 13, 4, 16, 7], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
  };
  S.verApoio = (m, sim) => m.getSource('apoio').setData(S.col(sim ? Object.entries(S.apoio).flatMap(([t, v]) => S.par(v).map(c => S.ponto(c, { t }))) : []));
  const cor = fundo => `<i class="camada-cor" style="background:${fundo}"></i>`;
  /** Itens do botão Camadas que valem no mapa e nas rotas. "tem" diz o que está ligado. */
  S.itensLugares = (tipos, apoio) => [...['Bares', 'História', 'Cultura', 'Praças'].map((nome, c) => ({ k: 't' + c, nome, selo: S.selo(c), sim: tipos.has(c) })), { k: 'apoio', nome: 'Água e banheiro', selo: cor('linear-gradient(90deg,#2aa7d8 50%,#5b6577 50%)'), sim: apoio }];
  S.ITEM_LADEIRAS = sim => ({ k: 'ladeiras', nome: 'Ladeiras', selo: cor(`linear-gradient(90deg,${S.COR_FAIXA.slice(1).join()})`), sim });
  S.ITEM_CICLOVIAS = sim => ({ k: 'ciclovias', nome: 'Ciclovias', selo: cor(S.COR_CICLO), sim });
  S.ITEM_NOMES = sim => ({ k: 'nomes', nome: 'Bairros', selo: '<i class="camada-cor limite"></i>', sim });
  /** Símbolos dos lugares: os marcantes aparecem de longe, os outros ao aproximar. */
  S.camadasLugares = (m, fonte, filtro = true) => {
    const cor = ['match', ['get', 'c'], 0, S.COR_TIPO[0], 1, S.COR_TIPO[1], 2, S.COR_TIPO[2], S.COR_TIPO[3]];
    m.addLayer({ id: fonte + '-ponto', type: 'circle', source: fonte, filter: filtro, paint: { 'circle-color': cor, 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 12, .4, 15, 1.2],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['case', ['==', ['get', 'q'], 1], 1.3, 2.4], 14, ['case', ['==', ['get', 'q'], 1], 2.6, 4], 17, ['case', ['==', ['get', 'q'], 1], 5, 7]] } });
    m.addLayer({ id: fonte, type: 'symbol', source: fonte, filter: filtro, layout: { 'icon-image': ['step', ['zoom'], ['case', ['==', ['get', 'q'], 1], '', ['get', 'd']], 13.2, ['get', 'd']], // de longe, bar comum é só um ponto
       'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .62, 14, .82, 17, 1.05],
      'icon-padding': 1, 'symbol-sort-key': ['get', 'o'], 'text-field': ['step', ['zoom'], ['case', ['>=', ['get', 'p'], 9], ['get', 'n'], ''], 14.5, ['case', ['>=', ['get', 'p'], 7], ['get', 'n'], ''], 16, ['get', 'n']], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-max-width': 9,
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.15, 'text-optional': true, 'text-justify': 'auto', 'text-padding': 3 }, paint: { 'text-color': '#14213a', 'text-halo-color': '#fff', 'text-halo-width': 1.8 } });
  };

  // Regiões de longe e bairros mais de perto. Com uma rota na tela, só as regiões, para quem se afastar bastante.
  const ATE_REGIAO = 12.2, ATE_BAIRRO = 14.4;
  /** Ponto para o nome: o centro da maior parte do contorno. */
  function centro(b) {
    let r = [0, 0], maior = 0;
    for (const a of b.aneis) {
      let s = 0, x = 0, y = 0;
      for (let i = 1; i < a.length; i++) { const k = (a[i - 1][0] - a[0][0]) * (a[i][1] - a[0][1]) - (a[i][0] - a[0][0]) * (a[i - 1][1] - a[0][1]); s += k; x += k * (a[i - 1][0] + a[i][0] + a[0][0]) / 3; y += k * (a[i - 1][1] + a[i][1] + a[0][1]) / 3; }
      if (Math.abs(s) > maior) { maior = Math.abs(s); r = [x / s, y / s]; }
    }
    return r;
  }
  S.camadaNomes = m => {
    const fundo = m.getStyle().layers.filter(c => c['source-layer'] === 'place').map(c => [c.id, c.minzoom || 0]);
    for (const [id, lista, tamanho] of [['regioes', S.regioes, 18], ['bairros', S.bairros, 14]]) {
      m.addSource(id, { type: 'geojson', data: S.col(lista.map(b => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: b.aneis.map(r => [r]) } }))) });
      m.addSource(id + '-nome', { type: 'geojson', data: S.col(lista.map(b => S.ponto(centro(b), { nome: b.nome, ordem: -b.km }))) });
      m.addLayer({ id: id + '-linha', type: 'line', source: id, layout: { 'line-join': 'round' }, paint: { 'line-color': '#123c7c', 'line-opacity': .55, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 14, 1.8] } });
      m.addLayer({ id: id + '-nome', type: 'symbol', source: id + '-nome', layout: { 'text-field': ['get', 'nome'], 'text-font': ['Noto Sans Bold'], 'text-size': tamanho, 'text-max-width': 8, 'text-line-height': 1.15, 'text-padding': 3, 'symbol-sort-key': ['get', 'ordem'] }, paint: { 'text-color': '#123c7c', 'text-halo-color': '#fffffff2', 'text-halo-width': 2.2 } });
    }
    // 'livre': regiões e bairros até certo zoom; 'rota': só as regiões, de longe; 'sempre' e 'nao': escolha da pessoa em Camadas.
    return modo => {
      const longe = matchMedia('(max-width:860px)').matches ? 11 : 11.6, comBairros = modo === 'livre' || modo === 'sempre';
      for (const k of ['-linha', '-nome']) {
        m.setLayerZoomRange('regioes' + k, 0, comBairros ? ATE_REGIAO : longe);
        m.setLayerZoomRange('bairros' + k, ATE_REGIAO, modo === 'sempre' ? 24 : ATE_BAIRRO);
        m.setLayoutProperty('regioes' + k, 'visibility', modo === 'nao' ? 'none' : 'visible');
        m.setLayoutProperty('bairros' + k, 'visibility', comBairros ? 'visible' : 'none');
      }
      for (const [id, min] of fundo) m.setLayerZoomRange(id, modo === 'nao' ? min : Math.max(min, { livre: ATE_BAIRRO, rota: longe, sempre: 23 }[modo]), 24);
    };
  };

  // ---------------------------------------------------------------- ficha do lugar
  /** Lugares no formato da janela de exportar pins. "onde" diz a posição de cada um, como "km 2,3". */
  S.itensPins = (lugares, onde = () => '') => lugares.map(l => ({ id: l.i, nome: l.n, lon: l.lon, lat: l.lat, tipos: [String(l.c), ...(l.u || '')], selo: S.seloDe(l),
    sub: [onde(l), S.nomeTipo(l), l.a || l.v || '', (S.bairros[l.b] || {}).nome].filter(Boolean).join(', '),
    desc: [S.nomeTipo(l) + (l.a ? ', ' + l.a : ''), l.m, l.t, l.e].filter(Boolean).map(q => String(q).replace(/\.$/, '')).join('. ') + '.' }));
  S.TIPOS_PINS = [['0', 'Todos os bares'], ['w', 'Premiados'], ['s', 'Com Alma'], ['v', 'Antigos'], ['f', 'Mercados'], ['1', 'História'], ['2', 'Cultura'], ['3', 'Verde']].map(([k, n]) => [k, n, +k >= 0 ? S.selo(+k) : S.selo(0, k)]);
  const TOMBO = { 1: 'Tombado pelo município', 2: 'Tombado pelo estado', 3: 'Tombado pela União' };
  function fonte(l) {
    const f = l.f || '';
    if (f.startsWith('w:')) return ['https://pt.wikipedia.org/wiki/' + encodeURIComponent(f.slice(2).replace(/ /g, '_')), 'Ler na Wikipédia'];
    if (f.startsWith('wd:')) return ['https://www.wikidata.org/wiki/' + f.slice(3), 'Registro do tombamento'];
    if (/barescomalma/.test(f)) return [f, 'História completa no portal da Belotur'];
    if (f === 'pbh' && !l.c) return ['https://dados.pbh.gov.br/dataset/atividade-economica', 'Cadastro de empresas da prefeitura'];
    if (/^https?:/.test(f)) return [f, 'Saber mais'];
    return null;
  }
  S.nomeTipo = l => l.u && /^Edifício/.test(l.n) ? 'Prédio com bares' : l.u ? [...l.u].map(g => S.GRUPOS[g][0]).join(', ') : l.p === 1 ? 'Imóvel tombado' : S.NOMES[l.c][0];
  S.ficha = (l, botoes = true) => {
    const f = fonte(l), b = S.bairros[l.b], [la, lo] = [l.lat.toFixed(5), l.lon.toFixed(5)];
    return `<div class="ficha-topo">${S.seloDe(l)}<div><p class="ficha-tipo">${S.nomeTipo(l)}${l.a ? `, ${l.c === 0 ? 'desde ' : ''}${l.a}` : ''}</p><h2>${esc(l.n)}</h2></div></div>
      ${l.m ? `<p><b>${esc(l.m)}.</b></p>` : ''}${l.t ? `<p>${esc(l.t)}</p>` : ''}
      ${l.v ? `<p>A empresa está no cadastro da prefeitura desde ${l.v}.</p>` : ''}${l.f === 'pbh' && !l.c ? '<p class="nota">Este bar vem do cadastro de empresas. Ele pode ter fechado ou usar outro nome na placa.</p>' : ''}
      <p class="nota">${[l.e, b && !(l.e || '').includes(b.nome) ? b.nome : ''].filter(Boolean).map(esc).join(', ')}${l.x ? '. O ponto no mapa é aproximado: confira o número na rua.' : ''}</p>
      ${l.k && l.p > 1 ? `<p class="nota">Protegido como patrimônio.</p>` : ''}
      ${botoes ? `<div class="ficha-botoes"><a class="botao" href="#/rotas/lugares?i=${l.slug}">Passar por aqui</a><a class="botao vazado" href="#/rotas/sugerir?de=${la},${lo}">Sair daqui</a></div>` : ''}
      <p class="ficha-links"><a href="${S.pin(l)}" target="_blank" rel="noopener">Ver no Google Maps</a>${f ? `<a href="${esc(f[0])}" target="_blank" rel="noopener">${f[1]}</a>` : ''}</p>`;
  };

  // ---------------------------------------------------------------- página do mapa
  const F = { tipos: new Set([0, 1, 2, 3]), grupos: new Set('wsvfo'), casas: false, ladeiras: true, ciclovias: false, apoio: false, nomes: false };
  let mapa, camadas, nomes, pronto = false, aoAbrir = null, aberta = null, bairro = null, relogio;
  const celular = () => matchMedia('(max-width:860px)').matches;
  const avisar = (texto, fixo) => { const a = $('m-aviso'); a.textContent = texto; a.hidden = !texto; clearTimeout(relogio); if (texto && !fixo) relogio = setTimeout(() => { a.hidden = true; }, 4500); };
  const passa = l => F.tipos.has(l.c) && (l.c || [...l.u].some(g => F.grupos.has(g))) && (F.casas || l.p > 1);
  const filtro = () => ['all', ['in', ['get', 'c'], ['literal', [...F.tipos]]], ['any', ['>', ['get', 'c'], 0], ...[...F.grupos].map(g => ['in', g, ['get', 'u']])], ...(F.casas ? [] : [['==', ['get', 'm'], 0]])];

  function criar() {
    if (mapa) return mapa.resize();
    mapa = S.criarMapa('mapa', avisar, { fitBoundsOptions: { padding: 20 } });
    camadas = S.camadas(mapa, { aoAbrir: () => gaveta(false),
      grupos: () => {
        const lugares = S.itensLugares(F.tipos, F.apoio);
        lugares.splice(4, 0, { k: 'casas', nome: 'Tombados', selo: S.selo(1), sim: F.casas && F.tipos.has(1) });
        return [{ titulo: 'Lugares', itens: lugares }, { titulo: 'Cidade', itens: [S.ITEM_LADEIRAS(F.ladeiras), S.ITEM_CICLOVIAS(F.ciclovias), S.ITEM_NOMES(F.nomes)] }];
      },
      mudar: (k, sim) => { if (/^t\d/.test(k)) F.tipos[sim ? 'add' : 'delete'](+k[1]); else ligar(k, sim); pintarFiltros(); aplicar(); } });
    mapa.on('style.load', () => {
      S.camadaLadeiras(mapa);
      S.camadaCiclovias(mapa);
      for (const id of ['areas', 'bairro', 'sel']) mapa.addSource(id, { type: 'geojson', data: S.col([]) });
      mapa.addSource('lugares', { type: 'geojson', data: S.pontos() });
      mapa.addLayer({ id: 'bairro', type: 'line', source: 'bairro', layout: { 'line-join': 'round' }, paint: { 'line-color': '#123c7c', 'line-width': 3, 'line-dasharray': [2, 1.4] } });
      S.camadaApoio(mapa);
      S.camadasLugares(mapa, 'lugares', filtro());
      mapa.addLayer({ id: 'sel', type: 'circle', source: 'sel', paint: { 'circle-radius': 20, 'circle-color': 'transparent', 'circle-stroke-color': '#14213a', 'circle-stroke-width': 4 } });
      nomes = S.camadaNomes(mapa);
      pronto = true;
      S.carregarRuas().then(() => { mapa.getSource('ladeiras').setData(S.ladeirasDoMapa()); aplicar(); }, () => avisar('Os dados das ruas não abriram. Recarregue a página.', true));
      aplicar();
      if (aoAbrir) { aoAbrir(); aoAbrir = null; }
    });
    mapa.on('click', aoTocar);
    mapa.on('moveend', listar);
    mapa.on('zoom', legenda);
    mapa.on('mousemove', e => { if (pronto) mapa.getCanvas().style.cursor = achar(e.point) ? 'pointer' : ''; });
  }
  const achar = q => { const r = celular() ? 14 : 6, f = mapa.queryRenderedFeatures([[q.x - r, q.y - r], [q.x + r, q.y + r]], { layers: ['lugares', 'lugares-ponto'] }); return f.sort((a, b) => a.properties.o - b.properties.o)[0]; };
  function aoTocar(e) {
    if (!pronto || camadas.tocou()) return;
    const f = achar(e.point);
    if (f) return void (location.hash = '#/lugar/' + S.lugares[f.properties.i].slug);
    fechar(true);
    const r = S.R && mapa.getZoom() > 13 && S.R.ruaEm(e.lngLat.lng, e.lngLat.lat);
    if (r) new maplibregl.Popup({ closeButton: true, maxWidth: '260px', className: 'balao' }).setLngLat(e.lngLat).setHTML(`<b>${esc(r.nome)}</b><p><i style="background:${S.COR_FAIXA[S.faixa(r.inc)]}"></i>${r.inc ? `${r.inc}% de inclinação, ${S.NOME_FAIXA[S.faixa(r.inc)]}` : 'plano'}</p><p>${num(r.z)} m de altitude</p>`).addTo(mapa);
  }
  let legendaDe;
  function legenda() {
    const ruas = !!mapa && mapa.getZoom() >= S.ZOOM_RUAS;
    if (legendaDe === ruas) return;
    legendaDe = ruas;
    $('m-faixas').innerHTML = ruas ? S.COR_FAIXA.map((c, i) => `<li><i style="background:${i ? c : '#d5d8de'}"></i><span>${S.TEXTO_FAIXA[i]}</span><small>${S.NOME_FAIXA[i]}</small></li>`).join('')
      : S.COR_BAIRRO.map((c, i) => `<li><i class="cheio" style="background:${c}"></i><span>${S.TEXTO_BAIRRO[i]}</span></li>`).join('');
    $('m-escala').textContent = ruas ? 'Toque em uma rua para ver a inclinação dela.' : 'De longe, a cor é a média do bairro. Aproxime para ver rua por rua.';
  }
  function aplicar() {
    if (!pronto) return;
    for (const c of ['lugares', 'lugares-ponto']) mapa.setFilter(c, filtro());
    S.verLadeiras(mapa, F.ladeiras);
    S.verCiclovias(mapa, F.ciclovias);
    S.verApoio(mapa, F.apoio);
    nomes(F.nomes ? 'sempre' : 'nao');
    camadas.pintar();
    listar();
  }
  function listar() {
    if (!pronto) return;
    const b = S.naTela(mapa), l = S.lugares.filter(q => passa(q) && b(q.lon, q.lat));
    $('m-contagem').innerHTML = `<b>${num(l.length)}</b> ${l.length === 1 ? 'lugar' : 'lugares'} nesta tela`;
    $('m-lista').innerHTML = [...l].sort((a, c) => c.p - a.p).slice(0, 14).map(q => `<li><a href="#/lugar/${q.slug}">${S.seloDe(q)}<span>${esc(q.n)}<small>${S.nomeTipo(q)}${q.a || q.v ? ', ' + (q.a || q.v) : ''}</small></span></a></li>`).join('') || '<li class="nota">Nenhum lugar aqui. Afaste o mapa ou mude as camadas.</li>';
  }
  function abrirLugar(l) {
    aberta = l;
    if (!passa(l)) { F.tipos.add(l.c); if (l.u) F.grupos.add(l.u[0]); if (l.p === 1) F.casas = true; pintarFiltros(); aplicar(); }
    const f = $('m-ficha');
    f.innerHTML = '<button type="button" class="fechar" aria-label="Fechar">&times;</button>' + S.ficha(l);
    f.hidden = false;
    gaveta(false);
    if (camadas) camadas.fechar();
    const vai = () => {
      mapa.getSource('sel').setData(S.col([S.ponto([l.lon, l.lat])]));
      mapa.easeTo({ center: [l.lon, l.lat], zoom: Math.max(mapa.getZoom(), 15.5), padding: { bottom: celular() ? f.offsetHeight : 0, right: celular() ? 0 : 400, top: 0, left: 0 }, duration: 600 });
    };
    if (pronto) vai(); else aoAbrir = vai;
    f.focus({ preventScroll: true });
  }
  function fechar(mudar) {
    if (!aberta) return;
    aberta = null;
    $('m-ficha').hidden = true;
    if (pronto) mapa.getSource('sel').setData(S.col([]));
    if (mudar) history.replaceState(null, '', '#/mapa');
  }
  function abrirBairro(b) {
    bairro = b;
    const c = $('m-bairro'), pos = S.bairros.filter(q => q.km > 2 && q.inc < b.inc).length / S.bairros.filter(q => q.km > 2).length;
    c.innerHTML = `<h2>${esc(b.nome)}</h2><p>${num(b.inc, 1)}% de inclinação média nas ruas. ${pos > .5 ? `Mais íngreme que ${num(pos * 100)}% dos bairros.` : `Mais plano que ${num((1 - pos) * 100)}% dos bairros.`}</p><button type="button" class="r-link" data-limpar-bairro>Tirar do mapa</button>`;
    c.hidden = false;
    const vai = () => {
      mapa.getSource('bairro').setData(S.col([{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: b.aneis } }]));
      mapa.fitBounds([[b.caixa[0], b.caixa[1]], [b.caixa[2], b.caixa[3]]], { padding: 60, duration: 700, maxZoom: 16, bearing: mapa.getBearing() });
    };
    if (pronto) vai(); else aoAbrir = vai;
  }

  // ---------------------------------------------------------------- filtros
  const quantos = c => S.lugares.filter(l => l.c === c && l.p > 1).length;
  const grupos = $('m-grupos');
  function pintarFiltros() {
    $('m-tipos').innerHTML = S.NOMES.map(([, v], c) => `<button type="button" data-tipo="${c}" aria-pressed="${F.tipos.has(c)}">${S.selo(c)}<span>${v}</span><b>${num(quantos(c))}</b></button>`).join('');
    const g = grupos;
    $('m-tipos').firstElementChild.after(g); // logo abaixo de "Botecos e mercados"
    g.hidden = !F.tipos.has(0);
    g.innerHTML = Object.entries(S.GRUPOS).map(([k, [, v]]) => `<button type="button" data-grupo="${k}" aria-pressed="${F.grupos.has(k)}">${S.selo(0, k)}<span>${v}</span><b>${num(S.lugares.filter(l => !l.c && l.u.includes(k)).length)}</b></button>`).join('');
    for (const k of ['casas', 'ladeiras', 'ciclovias', 'apoio']) $('m-' + k).checked = F[k];
  }
  legenda();
  $('m-tipos').addEventListener('click', ev => {
    const b = ev.target.closest('[data-tipo]');
    if (!b) return;
    const c = +b.dataset.tipo;
    // Com tudo ligado, tocar em um tipo mostra só ele. É o que se espera de quem quer "ver os botecos".
    if (F.tipos.size === 4) F.tipos = new Set([c]); else if (F.tipos.has(c)) F.tipos.delete(c); else F.tipos.add(c);
    if (!F.tipos.size) F.tipos = new Set([0, 1, 2, 3]);
    pintarFiltros(); aplicar();
    $('m-tipos').querySelector(`[data-tipo="${c}"]`).focus();
  });
  grupos.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    const g = b.dataset.grupo;
    // Mesmo gesto dos tipos: com tudo ligado, tocar em um grupo mostra só ele.
    if (F.grupos.size === 5) F.grupos = new Set([g]); else if (F.grupos.has(g)) F.grupos.delete(g); else F.grupos.add(g);
    if (!F.grupos.size) F.grupos = new Set('wsvfo');
    pintarFiltros(); aplicar();
    grupos.querySelector(`[data-grupo="${g}"]`).focus();
  });
  $('m-pins').addEventListener('click', () => {
    const b = mapa && S.naTela(mapa);
    S.exportarPins({ itens: S.itensPins(S.lugares.filter(passa).sort((p, q) => q.p - p.p || p.n.localeCompare(q.n))), tipos: S.TIPOS_PINS, nome: 'Lugares de Belo Horizonte', arquivo: 'pins-bh',
      perto: b && { rotulo: 'Só nesta tela', tem: i => b(S.lugares[i].lon, S.lugares[i].lat) } });
  });
  function ligar(k, sim) { F[k] = sim; if (k === 'casas' && sim) F.tipos.add(1); }
  for (const k of ['casas', 'ladeiras', 'ciclovias', 'apoio']) $('m-' + k).addEventListener('change', ev => { ligar(k, ev.target.checked); pintarFiltros(); aplicar(); });
  $('m-ficha').addEventListener('click', ev => { if (ev.target.closest('.fechar')) fechar(true); });
  $('m-ficha').addEventListener('keydown', ev => { if (ev.key === 'Escape') fechar(true); });
  $('m-bairro').addEventListener('click', ev => { if (!ev.target.closest('[data-limpar-bairro]')) return; bairro = null; $('m-bairro').hidden = true; mapa.getSource('bairro').setData(S.col([])); });
  function gaveta(abrir) { if (abrir && camadas) camadas.fechar(); $('m-painel').classList.toggle('aberto', abrir); $('m-puxador').setAttribute('aria-expanded', abrir); $('m-puxador').querySelector('.abrir').textContent = abrir ? 'Ver mapa' : 'Filtros'; }
  $('m-puxador').addEventListener('click', () => gaveta(!$('m-painel').classList.contains('aberto')));
  S.busca($('m-busca'), { rotulo: 'Lugar, rua ou bairro', achar: t => S.R ? S.R.achar(t) : S.acharLugar(t), escolher: a => {
    if (a.lugar) return void (location.hash = '#/lugar/' + a.lugar.slug);
    if (a.bairro) return void (location.hash = '#/mapa?bairro=' + a.bairro.slug);
    fechar(true);
    mapa.easeTo({ center: S.R.grau(a.no), zoom: 16, duration: 700 });
  } });
  pintarFiltros();

  S.mapa = {
    abrir(q = '') {
      const u = new URLSearchParams(q), t = S.TIPOS.indexOf(u.get('tipo'));
      const g = u.has('alma') ? 's' : u.get('grupo');
      if (t >= 0 || S.GRUPOS[g]) { F.tipos = new Set([t < 0 ? 0 : t]); F.grupos = new Set(S.GRUPOS[g] ? g : 'wsvfo'); pintarFiltros(); aplicar(); }
      if (u.has('ladeiras')) { F.ladeiras = true; pintarFiltros(); aplicar(); }
      if (u.has('ciclovias')) { F.ciclovias = true; F.ladeiras = false; pintarFiltros(); aplicar(); }
      fechar();
      S.biblioteca.then(() => { if (document.body.dataset.na === 'mapa') criar(); }, () => avisar(S.SEM_MAPA, true));
      const b = u.has('bairro') && S.bairros.find(x => x.slug === u.get('bairro'));
      if (b) abrirBairro(b);
    },
    abrirLugar(slug) { this.abrir(); const l = S.porSlug.get(slug); if (l) abrirLugar(l); else avisar('Lugar não encontrado. Ele pode ter mudado de nome.'); },
  };
})(window.BH);
