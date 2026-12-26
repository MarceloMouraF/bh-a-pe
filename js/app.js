// Troca de páginas pelo endereço (#/mapa, #/rotas/ate, #/lugar/mercado-central...).
(function (S) {
  const NOME = 'BH a pé e de bike', titulos = { inicio: NOME, mapa: 'Mapa', rotas: 'Rotas', gpx: 'Como usar o GPX', app: 'No celular', sobre: 'Sobre' };
  let anterior = null;
  function rota(ev) {
    const [caminho, q = ''] = location.hash.replace(/^#\/?/, '').split('?'), [nome, valor] = caminho.split('/');
    const lugar = nome === 'lugar' && valor, pagina = lugar ? 'mapa' : titulos[nome] ? nome : 'inicio';
    document.querySelectorAll('[data-pagina]').forEach(p => { p.hidden = p.dataset.pagina !== pagina; });
    document.querySelectorAll('[data-rota]').forEach(a => a.dataset.rota === (pagina === 'gpx' ? 'rotas' : pagina) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    document.body.classList.toggle('no-mapa', pagina === 'mapa' || pagina === 'rotas');
    document.body.dataset.na = pagina;
    const l = lugar && S.porSlug.get(valor);
    document.title = l ? `${l.n}, ${NOME}` : pagina === 'inicio' ? 'BH a pé e de bike: rotas, bares, história e ladeiras' : `${titulos[pagina]}, ${NOME}`;
    if (lugar) S.mapa.abrirLugar(valor);
    else if (pagina === 'mapa') S.mapa.abrir(q);
    else if (pagina === 'rotas') S.rotas.abrir(valor, q);
    else if (pagina === 'inicio') S.inicio.abrir();
    else if (pagina === 'gpx') {
      const v = document.getElementById('gpx-voltar'), antes = ev && ev.oldURL ? ev.oldURL.split('#')[1] || '' : '';
      if (antes !== '/gpx') {
        const havia = antes.startsWith('/rotas/');
        v.href = havia ? '#' + antes : '#/rotas';
        v.textContent = havia ? 'Voltar para a rota' : 'Fazer uma rota';
      }
    }
    if (pagina !== anterior) {
      window.scrollTo(0, 0);
      if (anterior) document.getElementById('conteudo').focus({ preventScroll: true });
    }
    anterior = pagina;
  }
  window.addEventListener('hashchange', rota);
  rota();
})(window.BH);
