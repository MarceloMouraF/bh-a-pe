// Janela "Exportar pins": filtra, procura, marca e baixa só o que a pessoa escolheu, para abrir no Google My Maps.
(function (S) {
  const { esc, num, norm } = S, PASSO = 80, LIMITE = 2000; // o My Maps aceita até 2.000 itens por arquivo
  const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.500-5.700 6.500-10.700a6.500 6.500 0 1 0-13 0C5.500 15.300 12 21 12 21z"/><circle cx="12" cy="10.300" r="2.300"/></svg>';
  /** O que está marcado vale para o site todo, até recarregar a página. */
  S.pins = new Set();
  /** Abre o ponto exato no Google Maps, e não uma busca pelo nome. */
  S.pin = l => `https://www.google.com/maps/search/?api=1&query=${l.lat.toFixed(6)}%2C${l.lon.toFixed(6)}`;
  S.kml = (itens, nome) => `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(nome)}</name>\n${itens.map(l => `<Placemark><name>${esc(l.nome)}</name><description>${esc(l.desc || l.sub)}</description><Point><coordinates>${l.lon.toFixed(6)},${l.lat.toFixed(6)},0</coordinates></Point></Placemark>`).join('\n')}\n</Document></kml>\n`;
  S.baixar = async (texto, tipo, nome) => {
    // No aplicativo do iPhone, compartilhar é o jeito que funciona de salvar ou mandar o arquivo para outro app.
    const arquivo = S.instalado && navigator.maxTouchPoints && new File([texto], nome, { type: tipo });
    if (arquivo && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try { return await navigator.share({ files: [arquivo] }); } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 120000); // o iPhone pergunta antes de baixar e ainda precisa do arquivo
  };

  let j;
  /**
   * itens: { id, nome, sub, desc, lon, lat, tipos: [chaves], selo }   tipos: [[chave, nome, selo]]
   * perto: { rotulo, tem(id) } liga o filtro "só nesta tela"          aviso: frase no alto da janela
   */
  S.exportarPins = ({ itens, tipos = [], perto, aviso = '', nome, arquivo }) => {
    if (j) j.remove();
    j = document.createElement('dialog');
    j.className = 'pins';
    j.setAttribute('aria-labelledby', 'pins-t');
    const conta = new Map(), filtro = new Set();
    for (const i of itens) { i.chave = norm(i.nome + ' ' + i.sub); for (const k of i.tipos) conta.set(k, (conta.get(k) || 0) + 1); }
    const ha = tipos.filter(([k]) => conta.get(k));
    let soPerto = !!perto, lista = [], ate = 0;
    j.innerHTML = `<header><h2 id="pins-t">Exportar pins</h2><button type="button" class="pins-x" data-p="fechar" aria-label="Fechar">&times;</button></header>
      <div class="pins-filtros">${aviso ? `<p class="nota">${aviso}</p>` : ''}<input type="search" id="pins-q" autocomplete="off" placeholder="Procurar na lista" aria-label="Procurar na lista">
        ${ha.length > 1 || perto ? `<div class="pins-tipos" role="group" aria-label="Filtrar">${perto ? `<button type="button" data-perto aria-pressed="true">${perto.rotulo}</button>` : ''}${ha.length > 1 ? ha.map(([k, n, selo]) => `<button type="button" data-k="${k}" aria-pressed="false">${selo || ''}${n}</button>`).join('') : ''}</div>` : ''}
        <p class="pins-conta"><span id="pins-n" role="status"></span><button type="button" class="r-link" data-p="todos"></button></p></div>
      <ul class="pins-lista" tabindex="-1"></ul>
      <footer><button type="button" class="botao" data-p="baixar"></button><button type="button" class="r-link" data-p="limpar">Limpar</button>
        <details class="r-mais"><summary>Como abrir no Google Maps</summary><ol><li>No computador, entre no <a href="https://mymaps.google.com/" target="_blank" rel="noopener">Google My Maps</a> e crie um mapa.</li><li>Clique em "Importar" e escolha o arquivo baixado.</li><li>No celular, com a mesma conta, abra o app Google Maps, toque em "Salvos" e depois em "Mapas".</li></ol><p>Para ver um lugar só, toque no pin ao lado do nome.</p></details></footer>`;
    const ul = j.querySelector('ul'), q = j.querySelector('input'), todos = j.querySelector('[data-p=todos]'), baixa = j.querySelector('[data-p=baixar]'), limpa = j.querySelector('[data-p=limpar]');
    const escolhidos = () => itens.filter(i => S.pins.has(i.id));
    const linha = i => `<li><label><input type="checkbox" value="${i.id}"${S.pins.has(i.id) ? ' checked' : ''}>${i.selo || ''}<span><b>${esc(i.nome)}</b><small>${esc(i.sub)}</small></span></label><a class="r-pin" href="${S.pin(i)}" target="_blank" rel="noopener" title="Abrir o ponto no Google Maps" aria-label="${esc(i.nome)} no Google Maps">${PIN}</a></li>`;
    const mais = () => { if (ate < lista.length) { ul.insertAdjacentHTML('beforeend', lista.slice(ate, ate + PASSO).map(linha).join('')); ate += PASSO; } };
    function pe() {
      const n = escolhidos().length, tudo = lista.length && lista.every(i => S.pins.has(i.id));
      baixa.disabled = !n || n > LIMITE;
      baixa.textContent = n > LIMITE ? `${num(n)} marcados: o limite é ${num(LIMITE)}` : n ? `Baixar ${num(n)} ${n === 1 ? 'pin' : 'pins'}` : 'Marque pelo menos um';
      limpa.hidden = !n;
      todos.hidden = !lista.length;
      todos.textContent = tudo ? 'Desmarcar estes' : lista.length === 1 ? 'Marcar este' : 'Marcar todos estes';
    }
    function pintar() {
      const t = norm(q.value.trim()).split(/\s+/).filter(Boolean);
      lista = itens.filter(i => (!filtro.size || i.tipos.some(k => filtro.has(k))) && (!soPerto || perto.tem(i.id)) && t.every(p => i.chave.includes(p)));
      j.querySelector('#pins-n').textContent = lista.length ? `${num(lista.length)} na lista` : 'Nada com esse filtro';
      ul.innerHTML = '';
      ul.scrollTop = ate = 0;
      mais();
      pe();
    }
    ul.addEventListener('scroll', () => { if (ul.scrollTop + ul.clientHeight > ul.scrollHeight - 600) mais(); }, { passive: true });
    ul.addEventListener('change', ev => { const i = +ev.target.value; ev.target.checked ? S.pins.add(i) : S.pins.delete(i); pe(); });
    q.addEventListener('input', pintar);
    j.addEventListener('click', ev => {
      if (ev.target === j) return j.close(); // toque fora da janela
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.perto !== undefined) { soPerto = !soPerto; b.setAttribute('aria-pressed', soPerto); return pintar(); }
      if (b.dataset.k) { const k = b.dataset.k, sim = !filtro.has(k); sim ? filtro.add(k) : filtro.delete(k); b.setAttribute('aria-pressed', sim); return pintar(); }
      const rolagem = ul.scrollTop;
      switch (b.dataset.p) {
        case 'fechar': j.close(); break;
        case 'baixar': S.baixar(S.kml(escolhidos(), nome), 'application/vnd.google-earth.kml+xml', arquivo + '.kml'); break;
        case 'limpar': case 'todos': {
          const tira = b.dataset.p === 'limpar' || lista.every(i => S.pins.has(i.id));
          for (const i of b.dataset.p === 'limpar' ? itens : lista) tira ? S.pins.delete(i.id) : S.pins.add(i.id);
          ul.querySelectorAll('input').forEach(c => { c.checked = S.pins.has(+c.value); });
          ul.scrollTop = rolagem;
          pe();
        }
      }
    });
    j.addEventListener('close', () => { j.remove(); j = null; });
    document.body.append(j);
    pintar();
    j.showModal();
    if (matchMedia('(hover:none)').matches) ul.focus(); // no celular, não abre o teclado sozinho
  };
  window.addEventListener('hashchange', () => { if (j) j.close(); });
})(window.BH || window.SJC);
