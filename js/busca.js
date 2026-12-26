// Campo de busca com sugestões: lugares, ruas e bairros.
(function (S) {
  const esc = S.esc;
  let serie = 0;
  /** Sem as ruas carregadas, procura só lugares e bairros. */
  S.acharLugar = texto => {
    const t = S.norm(texto.trim());
    if (t.length < 2) return [];
    const vale = c => c.startsWith(t) || c.includes(' ' + t), bom = (a, b) => b.chave.startsWith(t) - a.chave.startsWith(t);
    return [...S.bairros.filter(b => b.chave === t), ...S.lugares.filter(l => l.p > 1 && vale(l.chave)).sort((a, b) => bom(a, b) || b.p - a.p).slice(0, 6), ...S.bairros.filter(b => b.chave !== t && vale(b.chave)).slice(0, 3)]
      .map(q => q.aneis ? { nome: q.nome, sub: 'Bairro', bairro: q } : { nome: q.n, sub: S.NOMES[q.c][0], lugar: q });
  };
  S.busca = (caixa, { rotulo, dica = rotulo, achar, escolher, limpar = true }) => {
    const id = 'busca' + ++serie;
    caixa.classList.add('busca');
    caixa.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.500"/><path d="m15.500 15.500 5 5"/></svg><input type="text" id="${id}" role="combobox" aria-expanded="false" aria-controls="${id}-l" aria-label="${esc(rotulo)}" placeholder="${esc(dica)}" autocomplete="off"><ul class="sugestoes" id="${id}-l" role="listbox" hidden></ul>`;
    const campo = caixa.querySelector('input'), lista = caixa.querySelector('ul');
    let achados = [], marcado = 0;
    const abrir = sim => { lista.hidden = !sim; campo.setAttribute('aria-expanded', sim); };
    const usar = j => { const a = achados[j]; if (!a) return; abrir(false); campo.value = limpar ? '' : a.nome; escolher(a); };
    function sugerir() {
      achados = achar(campo.value);
      marcado = 0;
      lista.innerHTML = achados.length ? achados.map((a, j) => `<li role="option" data-j="${j}" aria-selected="${!j}"><b>${esc(a.nome)}</b><small>${esc(a.sub)}</small></li>`).join('') : '<li class="vazio">Nada com esse nome. Tente outro.</li>';
      abrir(campo.value.trim().length > 1);
    }
    campo.addEventListener('input', sugerir);
    campo.addEventListener('focus', () => { if (campo.value) sugerir(); });
    campo.addEventListener('blur', () => setTimeout(() => abrir(false), 150));
    campo.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') { ev.preventDefault(); usar(marcado); }
      if (ev.key === 'Escape') abrir(false);
      if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && achados.length) { ev.preventDefault(); marcado = (marcado + (ev.key === 'ArrowDown' ? 1 : achados.length - 1)) % achados.length; [...lista.children].forEach((li, j) => { li.setAttribute('aria-selected', j === marcado); if (j === marcado) li.scrollIntoView({ block: 'nearest' }); }); }
    });
    lista.addEventListener('mousedown', ev => ev.preventDefault());
    lista.addEventListener('click', ev => { const li = ev.target.closest('[data-j]'); if (li) usar(+li.dataset.j); });
    return { limpar: () => { campo.value = ''; }, campo };
  };
})(window.BH);
