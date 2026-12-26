// Caixinha com as informações de uma barra: aparece ao passar o mouse, com o teclado ou com um toque.
(function () {
  const d = document.createElement('div');
  d.className = 'dica';
  d.hidden = true;
  d.setAttribute('role', 'tooltip');
  document.body.append(d);
  let dono = null;
  function mostrar(e, x) {
    dono = e;
    d.innerHTML = e.dataset.dica;
    d.hidden = false;
    const q = e.getBoundingClientRect(), l = d.offsetWidth, meio = x === undefined ? q.left + q.width / 2 : x, a = Math.max(8, Math.min(innerWidth - l - 8, meio - l / 2)), cima = q.top - d.offsetHeight - 12;
    d.classList.toggle('embaixo', cima < 8);
    d.style.left = a + 'px';
    d.style.top = (cima < 8 ? q.bottom + 12 : cima) + 'px';
    d.style.setProperty('--ponta', Math.max(14, Math.min(l - 14, meio - a)) + 'px');
  }
  const sair = () => { d.hidden = true; dono = null; };
  const alvo = ev => ev.target.closest && ev.target.closest('[data-dica]');
  document.addEventListener('pointermove', ev => { if (ev.pointerType !== 'mouse') return; const e = alvo(ev); if (e) mostrar(e, ev.clientX); else if (dono) sair(); });
  document.addEventListener('click', ev => { const e = alvo(ev); if (e) mostrar(e, ev.clientX || undefined); else if (dono) sair(); });
  document.addEventListener('focusin', ev => { const e = alvo(ev); if (e && e.matches(':focus-visible')) mostrar(e); });
  document.addEventListener('focusout', sair);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') sair(); });
  document.addEventListener('scroll', sair, { capture: true, passive: true });
  window.addEventListener('hashchange', sair);
})();
