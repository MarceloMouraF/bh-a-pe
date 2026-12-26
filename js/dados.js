// Abre os lugares, os bairros e os números da cidade gerados por 02_coleta/preparar_ruas.py.
window.BH = {};
(function (S) {
  const D = window.BH_LUGARES, LON0 = -44, LAT0 = -20;
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`]/g, '');
  S.norm = norm;
  S.num = (x, casas = 0) => x.toLocaleString('pt-BR', { maximumFractionDigits: casas });
  S.esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  S.dataBR = iso => iso.split('-').reverse().join('/');
  S.plural = (q, um, varios) => `${S.num(q)} ${q === 1 ? um : varios}`;

  // Tipos de lugar, na ordem em que o arquivo os numera: [um, vários, chave, cor]
  S.NOMES = [['Boteco ou mercado', 'Botecos e mercados'], ['História e patrimônio', 'História e patrimônio'], ['Cultura', 'Cultura'], ['Praça, parque ou mirante', 'Praças, parques e mirantes']];
  S.CURTOS = ['Botecos', 'História', 'Cultura', 'Verde'];
  S.TIPOS = ['bares', 'historia', 'cultura', 'verde'];

  // Grupos de bar, com o símbolo de cada um. Um bar pode estar em mais de um; o desenho é o do primeiro da lista.
  S.GRUPOS = { w: ['Premiado', 'Premiados no Comida di Buteco'], s: ['Bar com Alma', 'Bares com Alma'], v: ['Bar antigo', 'Outros com 30 anos ou mais'], f: ['Mercado', 'Mercados e feiras'], o: ['Bar', 'Outros bares'] };
  const ANTIGO = 1996;
  const grupos = l => {
    if (l.c) return '';
    const mercado = /^(Mercado|Feira)/.test(l.n), g = (l.m ? 'w' : '') + (l.s ? 's' : '') + (!l.s && !mercado && (l.v || l.a && l.a <= ANTIGO) ? 'v' : '') + (mercado ? 'f' : '');
    return g || 'o';
  };

  // Cada lugar: n nome, c tipo, p peso (1 a 10), t texto, a ano, e endereço, s Bares com Alma, m prêmio, v ano da empresa no cadastro, k tombado, x local aproximado, f fonte, g contorno, u grupos de bar
  S.lugares = D.lugares.map((l, i) => {
    const slug = norm(l.n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return { ...l, i, u: grupos(l), lon: LON0 + l.o[0] / 1e5, lat: LAT0 + l.o[1] / 1e5, slug, chave: norm(l.n + (l.s ? ' bar com alma' : '')) };
  });
  // Nomes repetidos ("Bar do João") ganham um número, para cada um ter o seu endereço no site.
  S.porSlug = new Map();
  for (const l of S.lugares) { let s = l.slug, k = 2; while (S.porSlug.has(s)) s = `${l.slug}-${k++}`; l.slug = s; S.porSlug.set(s, l); }

  const abrir = d => { const r = []; for (let k = 0, x = 0, y = 0; k < d.length; k += 2) r.push([LON0 + (x += d[k]) / 1e5, LAT0 + (y += d[k + 1]) / 1e5]); r.push(r[0]); return r; };
  const area = (b, i) => {
    const aneis = b.g.map(abrir), pts = aneis.flat();
    return { i, nome: b.n, inc: b.i, km: b.km, r: b.r, aneis, chave: norm(b.n), slug: norm(b.n).replace(/[^a-z0-9]+/g, '-'),
      caixa: [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))] };
  };
  S.bairros = D.bairros.map(area);
  S.regioes = D.regioes.map(area);
  S.dentro = (b, x, y) => {
    if (x < b.caixa[0] || x > b.caixa[2] || y < b.caixa[1] || y > b.caixa[3]) return false;
    let d = false;
    for (const a of b.aneis) for (let i = 0, j = a.length - 1; i < a.length; j = i++)
      if ((a[i][1] > y) !== (a[j][1] > y) && x < (a[j][0] - a[i][0]) * (y - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
    return d;
  };
  S.bairroEm = (x, y) => S.bairros.find(b => S.dentro(b, x, y));
  for (const l of S.lugares) { const b = S.bairroEm(l.lon, l.lat); l.b = b ? b.i : -1; }

  S.ladeiras = D.ladeiras;
  S.data = D.data;
  S.cidade = D.cidade.map(abrir);
  S.apoio = D.apoio;
  S.arvores = D.arvores;
  // Ciclovias do cadastro da prefeitura: t 1 ciclovia ou ciclofaixa, 2 espaço dividido com carros ou pedestres
  S.ciclovias = D.ciclovias.map(([t, d]) => { const c = []; for (let k = 0, x = 0, y = 0; k < d.length; k += 2) c.push([LON0 + (x += d[k]) / 1e5, LAT0 + (y += d[k + 1]) / 1e5]); return { t, c, km: c.slice(1).reduce((s, p, i) => s + Math.hypot((p[0] - c[i][0]) * 104.7, (p[1] - c[i][1]) * 110.703), 0) }; });
  S.par = v => { const r = []; for (let k = 0; k < v.length; k += 2) r.push([LON0 + v[k] / 1e5, LAT0 + v[k + 1] / 1e5]); return r; };
  S.limites = [[-44.02, -19.985], [-43.875, -19.835]]; // onde está a maior parte dos lugares
})(window.BH);
// Números citados nos textos: saem dos dados, para não ficarem velhos quando eles forem atualizados.
if (window.document) (function (S) {
  const bares = S.lugares.filter(l => !l.c), doGrupo = g => bares.filter(l => l.u.includes(g)).length, ciclo = t => S.num(S.ciclovias.filter(c => !t || c.t === t).reduce((s, c) => s + c.km, 0));
  const n = { km: S.num(S.ladeiras.km.reduce((a, b) => a + b, 0)), media: S.num(S.ladeiras.media, 1), data: S.dataBR(S.data), alma: doGrupo('s'), premiados: doGrupo('w'), antigos: doGrupo('v'), bares: S.num(bares.length),
    escolhidos: S.lugares.filter(l => l.t && !l.s).length, arvores: S.num(S.arvores.length / 2), ciclovias: ciclo(), ciclo1: ciclo(1), ciclo2: ciclo(2), pracas: S.num(S.lugares.filter(l => l.c === 3).length), tombados: S.num(S.lugares.filter(l => l.k).length) };
  document.querySelectorAll('[data-numero]').forEach(e => { e.textContent = n[e.dataset.numero]; });
})(window.BH);
