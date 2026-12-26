// Botão "Camadas", giro e bússola dos mapas. É o mesmo arquivo nos sites de Belo Horizonte e de São José.
(function (S) {
  const celular = () => matchMedia('(max-width:860px)').matches;

  /** Opções do mapa para girar sem inclinar: dois dedos no celular, botão direito do mouse no computador. */
  S.GIRO = { dragRotate: true, pitchWithRotate: false, touchPitch: false, maxPitch: 0 };
  S.GIRO_TEXTOS = { 'NavigationControl.ResetBearing': 'Voltar para o norte' };
  /** Aproximar, afastar e a bússola. Com o mapa já no norte, a bússola explica como girar. */
  S.controles = (m, avisar) => {
    m.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), 'top-right');
    m.getContainer().querySelector('.maplibregl-ctrl-compass').addEventListener('click', () => {
      if (Math.abs(m.getBearing()) < .5) avisar(matchMedia('(pointer:coarse)').matches ? 'Gire o mapa com dois dedos. A bússola volta para o norte.' : 'Gire o mapa arrastando com o botão direito. A bússola volta para o norte.');
    });
  };
  /** Diz se um ponto está na tela, também com o mapa girado (getBounds dá um retângulo maior que a tela). */
  S.naTela = m => {
    const c = m.getContainer(), q = [[0, 0], [c.clientWidth, 0], [c.clientWidth, c.clientHeight], [0, c.clientHeight]].map(p => m.unproject(p));
    return (lon, lat) => {
      let lado = 0;
      for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4], k = (b.lng - a.lng) * (lat - a.lat) - (b.lat - a.lat) * (lon - a.lng);
        if (k && lado && k > 0 !== lado > 0) return false;
        lado = k || lado;
      }
      return true;
    };
  };

  const linha = i => `<button type="button" role="switch" aria-checked="${!!i.sim}" data-k="${i.k}">${i.selo || ''}<span>${i.nome}${i.qtd ? `<small>${i.qtd}</small>` : ''}</span></button>`;
  const escolha = g => `<div class="camadas-um" role="group" aria-label="${g.titulo}">${g.opcoes.map(([v, nome]) => `<button type="button" data-k="${g.k}" data-v="${v}" aria-pressed="${v === g.valor}">${nome}</button>`).join('')}</div>`;
  /**
   * Põe o botão no mapa. grupos() diz o que mostrar agora:
   *   { titulo, itens: [{ k, nome, selo, sim, qtd }] } para ligar e desligar, ou
   *   { titulo, k, valor, opcoes: [[valor, nome]] } para escolher um; os dois aceitam "nota".
   * mudar(k, valor) aplica a escolha. O painel fica aberto até a pessoa fechar.
   */
  S.camadas = (m, { grupos, mudar, aoAbrir = () => {} }) => {
    const caixa = document.createElement('div'), painel = document.createElement('div'), area = m.getContainer().parentElement;
    caixa.className = 'maplibregl-ctrl maplibregl-ctrl-group camadas-botao';
    caixa.innerHTML = '<button type="button" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.500 9 5-9 5-9-5zM3.500 12.800 12 17.500l8.500-4.700M3.500 16.800 12 21.500l8.500-4.700"/></svg>Camadas</button>';
    painel.className = 'camadas';
    painel.setAttribute('role', 'group');
    painel.setAttribute('aria-label', 'Camadas do mapa');
    painel.hidden = true;
    const botao = caixa.firstChild;
    m.addControl({ onAdd: () => caixa, onRemove: () => caixa.remove() }, 'top-right');
    area.append(painel);

    function pintar() {
      if (painel.hidden) return;
      const foco = painel.contains(document.activeElement) ? document.activeElement.dataset : null, y = painel.scrollTop;
      painel.innerHTML = '<button type="button" class="camadas-x" aria-label="Fechar as camadas">&times;</button>'
        + grupos().map(g => `<div><h3>${g.titulo}</h3>${g.itens ? `<div class="camadas-itens">${g.itens.map(linha).join('')}</div>` : escolha(g)}${g.nota ? `<p class="nota">${g.nota}</p>` : ''}</div>`).join('');
      painel.scrollTop = y;
      const volta = foco && foco.k && painel.querySelector(`[data-k="${foco.k}"]${foco.v === undefined ? '' : `[data-v="${foco.v}"]`}`);
      if (volta) volta.focus({ preventScroll: true });
    }
    /** Fecha e diz se estava aberto. */
    function fechar() {
      if (painel.hidden) return false;
      painel.hidden = true;
      botao.setAttribute('aria-expanded', false);
      return true;
    }
    function abrir() {
      aoAbrir();
      // No computador, abre embaixo do botão. No celular, fica no pé do mapa (CSS), para o efeito aparecer em cima.
      const a = area.getBoundingClientRect(), b = caixa.getBoundingClientRect(), topo = b.bottom - a.top + 8;
      painel.style.cssText = celular() ? '' : `top:${topo}px;right:${a.right - b.right}px;max-height:calc(100% - ${topo + 12}px)`;
      painel.hidden = false;
      botao.setAttribute('aria-expanded', true);
      pintar();
    }
    botao.addEventListener('click', () => fechar() || abrir());
    painel.addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.classList.contains('camadas-x')) { fechar(); return botao.focus(); }
      mudar(b.dataset.k, b.dataset.v === undefined ? b.getAttribute('aria-checked') !== 'true' : b.dataset.v);
      pintar();
    });
    painel.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fechar(); botao.focus(); } });
    // No celular, tocar no mapa com o painel aberto só fecha o painel, sem marcar ponto.
    return { pintar, fechar, tocou: () => celular() && fechar() };
  };
})(window.BH || window.SJC);
