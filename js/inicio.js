// Página inicial: a subida da Afonso Pena, as rotas prontas, o mapa da inclinação dos bairros, a linha do tempo e os bares.
(function (S) {
  const $ = id => document.getElementById(id), esc = S.esc, num = S.num, A = window.BH_ABERTURA;
  const celular = () => matchMedia('(max-width:860px)').matches, parado = matchMedia('(prefers-reduced-motion:reduce)').matches;

  // ---------------------------------------------------------------- a avenida
  const total = (A.z.length - 1) * A.passo;
  const alturaEm = d => { const k = Math.max(0, Math.min(A.z.length - 1.001, d / A.passo)), i = Math.floor(k); return A.z[i] + (A.z[i + 1] - A.z[i]) * (k - i); };
  const inclinacaoEm = d => { const a = Math.max(0, d - 60), b = Math.min(total, d + 60); return (alturaEm(b) - alturaEm(a)) / (b - a) * 100; };
  let X, Y;
  function desenharAvenida() {
    const caixa = $('abre'), L = caixa.clientWidth, H = caixa.clientHeight;
    if (!L) return;
    const peq = celular(), chao = H - (peq ? 118 : 104), topoAv = H * (peq ? .6 : .46), z0 = Math.min(...A.z), z1 = Math.max(...A.z), lado = peq ? 20 : 48;
    X = d => lado + d / total * (L - 2 * lado);
    Y = z => chao - (z - z0) / (z1 - z0) * (chao - topoAv);
    // Serra do Curral vista do Centro, em três distâncias, com a altura real de cada ponto.
    const zs = A.serra.flat(), s0 = Math.min(...zs), s1 = Math.max(...zs), alto = H * (peq ? .47 : .2), baixo = H * (peq ? .8 : .78);
    const crista = s => 'M' + s.map((z, i) => `${(i / (s.length - 1) * L).toFixed(1)} ${(baixo - (z - s0) / (s1 - s0) * (baixo - alto)).toFixed(1)}`).join('L') + `L${L} ${H}L0 ${H}Z`;
    const pts = A.z.map((z, i) => [X(i * A.passo), Y(z)]);
    let av = '';
    for (let i = 1, k = 0; i < pts.length; i++) {
      const f = j => S.faixa(inclinacaoEm((j + .5) * A.passo));
      if (i === pts.length - 1 || f(i) !== f(i - 1)) { av += `<path stroke="${f(i - 1) ? S.COR_FAIXA[f(i - 1)] : '#8fb6ee'}" d="M${pts.slice(k, i + 1).map(p => p.map(q => q.toFixed(1)).join(' ')).join('L')}"/>`; k = i; }
    }
    // Cada nome fica em cima do risco dele; se encostar no anterior, sobe uma linha. O que bater no texto ou nos botões não entra.
    const base = caixa.getBoundingClientRect(), blocos = [...caixa.querySelectorAll('.abre-texto h1, .abre-texto > p, .abre-texto .botao')].map(e => { const q = e.getBoundingClientRect(); return { a: q.left - base.left - 6, b: q.right - base.left + 6, y: q.bottom - base.top + 4 }; });
    let postos = [], bateu = [];
    const marco = ([n, d]) => {
      const x = X(d), y = Y(alturaEm(d)), larg = n.length * (peq ? 8.2 : 8.8), tapa = Y(alturaEm(Math.min(total, d + larg / 2 / (X(total) - X(0)) * total))) < y - 34, lado = d > total * .8 || tapa ? 'end' : d < total * .1 ? 'start' : 'middle', a = x - (lado === 'end' ? larg : lado === 'middle' ? larg / 2 : 0);
      let alto = y - 42;
      while (postos.some(q => a < q.b + 10 && a + larg > q.a - 10 && Math.abs(alto - q.alto) < 24 || x > q.a - 6 && x < q.b + 6 && q.alto > alto && q.alto < y)) { alto -= 6; if (y - alto > 130) break; }
      if (blocos.some(q => a < q.b && a + larg > q.a && alto - 16 < q.y)) { bateu.push(n); return ''; }
      postos.push({ a, b: a + larg, alto });
      return `<g class="marco"><path d="M${x.toFixed(1)} ${(y - 6).toFixed(1)}V${(alto + 8).toFixed(1)}"/><text x="${x.toFixed(1)}" y="${alto.toFixed(1)}" text-anchor="${lado}">${n}</text></g>`;
    };
    const nomes = A.marcos.filter(([n]) => !peq || /Sete|Contorno|Bandeira/.test(n));
    let marcos = nomes.map(marco).join('');
    if (bateu.includes('Praça Sete')) { postos = []; bateu = []; marcos = nomes.filter(([n]) => n !== 'Praça Rio Branco').map(marco).join(''); } // a Praça Sete é a mais conhecida: a vizinha cede o lugar
    $('abre-arte').setAttribute('viewBox', `0 0 ${L} ${H}`);
    $('abre-arte').innerHTML = `${[2, 1, 0].map((k, i) => `<path class="serra s${i}" d="${crista(A.serra[k])}"/>`).join('')}
      <path class="chao" d="M0 ${pts[0][1]}L${pts.map(p => p.map(q => q.toFixed(1)).join(' ')).join('L')}L${L} ${pts[pts.length - 1][1]}V${H}H0Z"/>
      ${marcos}
      <g class="avenida">${av}</g><g id="abre-ponto"><circle r="17"/><circle r="8"/></g>`;
    $('abre-km').style.setProperty('--lado-av', lado + 'px');
    andar(+$('abre-regua').value);
  }
  function andar(v) {
    const d = v / 1000 * total, z = alturaEm(d), inc = inclinacaoEm(d), perto = A.marcos.reduce((a, b) => Math.abs(a[1] - d) < Math.abs(b[1] - d) ? a : b);
    const p = $('abre-ponto');
    if (p) p.setAttribute('transform', `translate(${X(d).toFixed(1)} ${Y(z).toFixed(1)})`);
    const texto = Math.abs(inc) < 1 ? 'plano' : `${inc > 0 ? 'subindo' : 'descendo'} ${num(Math.abs(inc))}%`;
    $('abre-leitura').innerHTML = `<span><b>${num(d / 1000, 1)}</b> km</span><span><b>${num(z)}</b> m de altitude</span><span><b>${texto}</b></span><span class="onde">${Math.abs(perto[1] - d) < 130 ? perto[0] : 'Avenida Afonso Pena'}</span>`;
    $('abre-regua').setAttribute('aria-valuetext', `${num(d / 1000, 1)} quilômetros, ${num(z)} metros de altitude, ${texto}`);
  }
  let vez = 0;
  function subir() {
    if (parado || vez) return andar(+$('abre-regua').value);
    const eu = ++vez, t0 = performance.now(), T = 7000;
    const quadro = t => { if (vez !== eu) return; const f = Math.min(1, (t - t0) / T); $('abre-regua').value = 1000 * (.5 - Math.cos(f * Math.PI) / 2) * .74; andar(+$('abre-regua').value); if (f < 1) requestAnimationFrame(quadro); };
    requestAnimationFrame(quadro);
  }
  $('abre-regua').addEventListener('input', ev => { vez++; andar(+ev.target.value); });
  $('abre-regua').addEventListener('pointerdown', () => vez++);
  $('abre-resumo').textContent = `A Avenida Afonso Pena, da rodoviária à Praça da Bandeira: ${num(total / 1000, 1)} km e ${num(Math.max(...A.z) - A.z[0])} metros de subida, quase toda na segunda metade. Ao fundo, a Serra do Curral. Altura aumentada para caber no desenho.`;

  // ---------------------------------------------------------------- rotas prontas
  for (const [id, bike] of [['i-prontas', false], ['i-prontas-bike', true]]) $(id).innerHTML = (window.BH_ROTAS || []).map((r, i) => !!r.bike === bike ? S.cartaoRota(r, i) : '').join('');

  // ---------------------------------------------------------------- quanto BH sobe
  const km = S.ladeiras.km, soma = km.reduce((a, b) => a + b, 0), pct = v => num(v / soma * 100);
  $('i-forte').textContent = `${pct(km[3] + km[4])}%`;
  const SENTE = ['Dá para andar e pedalar sem perceber.', 'A respiração muda um pouco. De bike, pede uma marcha mais leve.', 'Dá para conversar, mas com pausas. De bike, já é treino.', 'Cansa em um quarteirão. De bike, muita gente desce e empurra.', 'É das ruas em que o carro também sofre. Procure outra, se puder.'];
  $('i-faixas').innerHTML = `<div class="faixas grande" role="group" aria-label="Ruas de BH por inclinação">${km.map((v, i) => `<button type="button" style="flex:${v};background:${S.COR_FAIXA[i]}" data-dica="<b>${S.NOME_FAIXA[i][0].toUpperCase() + S.NOME_FAIXA[i].slice(1)}, ${S.TEXTO_FAIXA[i]}</b><span>${num(v)} km de rua, ${pct(v)}% do total</span><span>${SENTE[i]}</span>" aria-label="${S.NOME_FAIXA[i]}, ${S.TEXTO_FAIXA[i]}: ${num(v)} km de rua, ${pct(v)}% do total"></button>`).join('')}</div>
    <ul class="faixas-texto">${km.map((v, i) => `<li><i style="background:${S.COR_FAIXA[i]}"></i><b>${pct(v)}%</b> ${S.TEXTO_FAIXA[i]}<small>${S.NOME_FAIXA[i]}</small></li>`).join('')}</ul>`;
  const grandes = S.bairros.filter(b => b.km > 4).sort((a, b) => b.inc - a.inc);
  function desenharBairros() {
    const pts = S.cidade.flat(), a = Math.min(...pts.map(p => p[0])), b = Math.max(...pts.map(p => p[0])), c = Math.min(...pts.map(p => p[1])), d = Math.max(...pts.map(p => p[1])), k = .946, E = 1000 / (d - c);
    const P = p => `${((p[0] - a) * k * E).toFixed(1)} ${((d - p[1]) * E).toFixed(1)}`, L = ((b - a) * k * E).toFixed(0);
    $('i-mapa').setAttribute('viewBox', `-4 -4 ${+L + 8} 1008`);
    $('i-mapa').innerHTML = S.bairros.map(q => `<path data-b="${q.i}" fill="${S.corBairro(q)}" d="${q.aneis.map(r => 'M' + r.map(P).join('L') + 'Z').join('')}"/>`).join('') + '<path id="i-contorno" fill="none"/>';
    $('i-escala').innerHTML = S.COR_BAIRRO.map((t, i) => `<li><i style="background:${t}"></i>${S.TEXTO_BAIRRO[i]}</li>`).join('');
  }
  function verBairro(b, fixar) {
    const pos = grandes.filter(q => q.inc < b.inc).length / grandes.length, el = $('i-mapa').querySelector(`[data-b="${b.i}"]`);
    $('i-contorno').setAttribute('d', el.getAttribute('d'));
    $('i-bairro').innerHTML = `<b>${esc(b.nome)}</b><span class="valor">${num(b.inc, 1)}%</span><span>${b.km < 1 ? 'Quase não tem ruas mapeadas.' : pos >= .5 ? `Mais íngreme que ${num(pos * 100)}% dos bairros.` : `Mais plano que ${num((1 - pos) * 100)}% dos bairros.`}</span>${fixar ? `<a href="#/mapa?bairro=${b.slug}">Ver as ruas dele no mapa</a>` : ''}`;
  }
  desenharBairros();
  let fixo = S.bairros.find(b => b.nome === 'Santo Antônio') || grandes[0];
  verBairro(fixo, true);
  const doEvento = ev => { const p = ev.target.closest('[data-b]'); return p && S.bairros[+p.dataset.b]; };
  $('i-mapa').addEventListener('pointermove', ev => { const b = doEvento(ev); if (b && ev.pointerType === 'mouse') verBairro(b); });
  $('i-mapa').addEventListener('pointerleave', () => verBairro(fixo, true));
  $('i-mapa').addEventListener('click', ev => { const b = doEvento(ev); if (b) verBairro(fixo = b, true); });
  S.busca($('i-busca'), { rotulo: 'Procurar o seu bairro', achar: t => { const q = S.norm(t.trim()); return q.length < 2 ? [] : S.bairros.filter(b => b.chave.startsWith(q) || b.chave.includes(' ' + q)).slice(0, 8).map(b => ({ nome: b.nome, sub: num(b.inc, 1) + '%', b })); }, escolher: a => verBairro(fixo = a.b, true) });
  const barras = (l, max) => l.map(b => `<li><button type="button" data-ver="${b.i}" data-dica="<b>${esc(b.nome)}</b><span>${num(b.inc, 1)}% de inclinação média</span><span>${num(b.km, 1)} km de rua</span>"><span>${esc(b.nome)}</span><i><em style="width:${(b.inc / max * 100).toFixed(0)}%;background:${b.inc < 4 ? '#d9b98f' : S.corBairro(b)}"></em></i><b>${num(b.inc, 1)}%</b></button></li>`).join('');
  $('i-ingremes').innerHTML = barras(grandes.slice(0, 5), grandes[0].inc);
  $('i-planos').innerHTML = barras(grandes.slice(-5).reverse(), grandes[0].inc);
  $('subidas').addEventListener('click', ev => { const b = ev.target.closest('[data-ver]'); if (b) verBairro(fixo = S.bairros[+b.dataset.ver], true); });

  // ---------------------------------------------------------------- ano a ano
  const comAno = S.lugares.filter(l => l.a && l.t).sort((a, b) => a.a - b.a), colunas = [];
  for (const l of comAno) { const k = l.a < 1897 ? 0 : Math.floor(l.a / 10) * 10, c = colunas.find(q => q.k === k); if (c) c.l.push(l); else colunas.push({ k, l: [l] }); }
  const nomeDecada = k => !k ? 'Antes de BH' : k === 1890 ? '1897 a 1899' : k === 2000 ? 'Anos 2000' : k > 2000 ? `Anos ${k}` : `Anos ${k}`;
  let decada = 1940;
  function pintarTempo() {
    $('i-tempo').innerHTML = colunas.map(c => `<button type="button" data-k="${c.k}" aria-pressed="${c.k === decada}" aria-label="${nomeDecada(c.k)}, ${S.plural(c.l.length, 'lugar', 'lugares')}">${[...c.l].sort((a, b) => b.c - a.c).map(l => S.selo(l.c)).join('')}<span>${c.k || 'antes'}</span></button>`).join('');
    const c = colunas.find(q => q.k === decada);
    $('i-decada').innerHTML = `<h3>${nomeDecada(decada)}</h3><ol>${c.l.map(l => `<li><a href="#/lugar/${l.slug}">${S.selo(l.c)}<span><b>${esc(l.n)}</b><small>${l.a}</small>${esc(l.t)}</span></a></li>`).join('')}</ol>`;
  }
  $('i-tempo').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; decada = +b.dataset.k; pintarTempo(); $('i-tempo').querySelector(`[data-k="${decada}"]`).focus({ preventScroll: true }); });
  $('i-chave').innerHTML = S.CURTOS.map((n, c) => `<li>${S.selo(c)}${n}</li>`).join('');
  pintarTempo();

  // ---------------------------------------------------------------- botecos
  const ESCOLHA = ['bar-do-orlando', 'cafe-palhares', 'bolao-santa-tereza', 'bar-do-alaor', 'bar-do-pangare', 'bar-do-ze-luiz'];
  const EXPLICA = { w: 'Venceram o Comida di Buteco ou ficaram entre os primeiros.', s: 'Mais de 30 anos e um jeito de ser da cidade, segundo a Belotur.', v: 'A empresa existe há 30 anos ou mais.', f: 'Bancas, queijo, cachaça e almoço no balcão.', o: 'Do cadastro da prefeitura e do OpenStreetMap.' };
  $('i-grupos').innerHTML = Object.entries(S.GRUPOS).map(([k, [, v]]) => `<li><a href="#/mapa?grupo=${k}">${S.selo(0, k)}<span><b>${num(S.lugares.filter(l => !l.c && l.u.includes(k)).length)}</b> ${v}<small>${EXPLICA[k]}</small></span></a></li>`).join('');
  $('i-botecos').innerHTML = ESCOLHA.map(s => S.porSlug.get(s)).filter(Boolean).map(l => `<li><a href="#/lugar/${l.slug}"><b>${esc(l.n)}</b><span>${esc(l.t)}</span><small>${l.a ? 'Desde ' + l.a + ', ' : ''}${esc((S.bairros[l.b] || {}).nome || '')}</small></a></li>`).join('');

  S.inicio = { abrir() { desenharAvenida(); subir(); } };
  if (document.fonts) document.fonts.ready.then(() => { if (document.body.dataset.na === 'inicio') desenharAvenida(); }); // a letra definitiva muda o tamanho do título
  let espera;
  window.addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(() => { if (document.body.dataset.na === 'inicio') desenharAvenida(); }, 80); });
})(window.BH);
