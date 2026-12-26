// Malha de ruas e cálculo das rotas. Não mexe na página: recebe pontos e devolve caminhos.
// As ruas, a altitude e a inclinação vêm de dados/ruas.js, gerado por 02_coleta/preparar_ruas.py.
(function (S) {
  const MY = 110703, MX = 104700, LAT0 = -20, LON0 = -44; // metros por grau na latitude de Belo Horizonte
  const x = lon => (lon - LON0) * MX, y = lat => (lat - LAT0) * MY;
  const PERTO = 20;            // metros: uma praça ou parque a até isto do caminho está "na rota"
  const FRENTE = 40;           // metros: o mesmo para um bar, uma igreja, um museu
  const SUBIR = 8;             // subir 1 m custa como correr 8 m a mais
  const DEGRAU = 2;            // metros: sobe e desce menor que isto é ruído da altitude
  const [AVENIDA, RODOVIA, ESCADA] = [2, 3, 5];
  // Quanto cada tipo de caminho "pesa": rua, calçadão, avenida, rodovia, trilha, escada, serviço.
  const PESO = [1, 1, 1.05, 3, 1.15, 1.4, 1.1], PESO_PASSEIO = [1, .95, 1.2, 4, 1.4, 1.6, 1.25], MENOR = .95;
  // De bicicleta: avenida e rodovia sem ciclovia pesam pelo trânsito, e subir 1 m custa o tempo de uns 14 m no plano.
  const PESO_BIKE = [1, 1.05, 1.5, 3.5, 1.5, 12, 1.1], NA_CICLOVIA = .8, DIVIDINDO = .9, PISO_RUIM = 1.6, EMPURRAR = 6, SUBIR_BIKE = 14;
  const KG = 90, ROLAR = .008, AR = .3, G = 9.81, FOLEGO = 75; // ciclista com a bicicleta, atrito do pneu, resistência do ar e os watts a mais que se faz na subida
  const ORDEM = [1, .6, .35, .2]; // valor do 1º, 2º, 3º e 4º lugar do ranking

  S.TIPOS = ['bares', 'historia', 'cultura', 'verde'];
  S.FAIXAS = [3, 6, 10, 15]; // % que separam as cinco faixas de inclinação
  S.faixa = i => { const a = Math.abs(i); let k = 0; while (k < 4 && a >= S.FAIXAS[k]) k++; return k; };

  S.abrirRuas = R => {
    // ---------------------------------------------------------------- esquinas e trechos
    const n = R.nx.length, m = R.ea.length, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float32Array(n);
    const qx = new Int32Array(n), qy = new Int32Array(n), qz = new Int32Array(n);
    for (let i = 0, a = 0, b = 0, c = 0; i < n; i++) {
      qx[i] = a += R.nx[i]; qy[i] = b += R.ny[i]; qz[i] = c += R.nz[i];
      X[i] = a / 1e5 * MX; Y[i] = b / 1e5 * MY; Z[i] = c / 10;
    }
    const A = new Int32Array(m), B = new Int32Array(m), C = new Uint8Array(m), ini = new Int32Array(m + 1);
    for (let e = 0, a = 0; e < m; e++) { A[e] = a += R.ea[e]; B[e] = a + R.eb[e]; C[e] = +R.ec[e]; ini[e + 1] = ini[e] + R.ek[e] + 2; }
    const np = ini[m], PX = new Float64Array(np), PY = new Float64Array(np), PZ = new Float32Array(np);
    const L = new Float64Array(m), SOBE = new Float32Array(m), DESCE = new Float32Array(m), INC = Uint8Array.from(R.ei);
    for (let e = 0, g = 0; e < m; e++) {
      let a = qx[A[e]], b = qy[A[e]], c = qz[A[e]], p = ini[e];
      PX[p] = X[A[e]]; PY[p] = Y[A[e]]; PZ[p] = Z[A[e]];
      for (let k = 0; k < R.ek[e]; k++) { a += R.eg[g++]; b += R.eg[g++]; c += R.eg[g++]; p++; PX[p] = a / 1e5 * MX; PY[p] = b / 1e5 * MY; PZ[p] = c / 10; }
      p++; PX[p] = X[B[e]]; PY[p] = Y[B[e]]; PZ[p] = Z[B[e]];
      for (let i = ini[e] + 1; i <= p; i++) {
        L[e] += Math.hypot(PX[i] - PX[i - 1], PY[i] - PY[i - 1]);
        const d = PZ[i] - PZ[i - 1];
        if (d > 0) SOBE[e] += d; else DESCE[e] -= d;
      }
    }
    const vi = new Int32Array(n + 1), ve = new Int32Array(2 * m);
    for (let e = 0; e < m; e++) { vi[A[e] + 1]++; vi[B[e] + 1]++; }
    for (let i = 0; i < n; i++) vi[i + 1] += vi[i];
    { const k = vi.slice(); for (let e = 0; e < m; e++) { ve[k[A[e]]++] = e; ve[k[B[e]]++] = e; } }
    const nomeDe = e => R.nomes[R.en[e]];
    // Bicicleta. MAO: 0 nos dois sentidos, 1 só de A para B, 2 só de B para A. ESPACO: 1 ciclovia ou ciclofaixa, 2 dividido. PISO: 1 ruim, 2 empurrando.
    const MAO = new Uint8Array(m), ESPACO = new Uint8Array(m), PISO = new Uint8Array(m);
    for (let e = 0; e < m; e++) { const v = parseInt(R.er[e], 36); MAO[e] = v % 3; ESPACO[e] = Math.floor(v / 3) % 3; PISO[e] = Math.floor(v / 9); }
    let BIKE = false; // muda em R.modo(): vale para todas as contas daqui para a frente
    const contramao = (e, deA) => BIKE && MAO[e] === (deA ? 2 : 1), empurra = (e, deA) => PISO[e] === 2 || contramao(e, deA);
    const pesoBike = e => PISO[e] === 2 ? C[e] === ESCADA ? PESO_BIKE[ESCADA] : EMPURRAR : (ESPACO[e] === 1 ? NA_CICLOVIA : ESPACO[e] === 2 ? DIVIDINDO : PESO_BIKE[C[e]]) * (PISO[e] ? PISO_RUIM : 1);

    // ---------------------------------------------------------------- lugares perto de cada trecho
    const LADO = 100, minmax = v => { let a = Infinity, b = -Infinity; for (const q of v) { if (q < a) a = q; if (q > b) b = q; } return [a, b]; };
    const dist2 = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / q)) : 0;
      return (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
    };
    const dentro = (aneis, px, py) => {
      let d = false;
      for (const a of aneis) for (let i = 0, j = a.length - 1; i < a.length; j = i++)
        if ((a[i][1] > py) !== (a[j][1] > py) && px < (a[j][0] - a[i][0]) * (py - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0]) d = !d;
      return d;
    };
    const ateAnel = (aneis, px, py) => {
      if (dentro(aneis, px, py)) return 0;
      let d = Infinity;
      for (const a of aneis) for (let i = 0, j = a.length - 1; i < a.length; j = i++) d = Math.min(d, dist2(px, py, a[i][0], a[i][1], a[j][0], a[j][1]));
      return Math.sqrt(d);
    };
    /** Distância de um ponto até o lugar: até a borda, se for praça ou parque. */
    const ateLugar = (l, px, py) => l.aneis ? ateAnel(l.aneis, px, py) : Math.hypot(l.x - px, l.y - py);
    const lugares = S.lugares.map((l, i) => {
      const q = { ...l, x: x(l.lon), y: y(l.lat), porta: R.portas[i] };
      if (l.g) {
        q.aneis = l.g.map(g => { const r = []; for (let k = 0, a = 0, b = 0; k < g.length; k += 2) r.push([(a += g[k]) / 1e5 * MX, (b += g[k + 1]) / 1e5 * MY]); return r; });
        const pts = q.aneis.flat(), a = minmax(pts.map(p => p[0])), b = minmax(pts.map(p => p[1]));
        q.caixa = [a[0], b[0], a[1], b[1]];
        q.contorno = q.aneis.map(a => [...a, a[0]].map(p => [LON0 + p[0] / MX, LAT0 + p[1] / MY]));
        q.raio = PERTO;
      } else {
        q.caixa = [q.x, q.y, q.x, q.y];
        // A rota passa "na frente" mesmo quando o prédio é grande e o ponto fica no meio dele.
        q.raio = Math.max(FRENTE, Math.hypot(X[q.porta] - q.x, Y[q.porta] - q.y) + 10);
      }
      return q;
    });
    const ai = new Int32Array(m + 1);
    let at;
    {
      const grade = new Map(), chave = (i, j) => i * 100003 + j;
      for (let e = 0; e < m; e++) for (let p = ini[e]; p < ini[e + 1] - 1; p++) {
        const i0 = Math.floor(Math.min(PX[p], PX[p + 1]) / LADO), i1 = Math.floor(Math.max(PX[p], PX[p + 1]) / LADO), j0 = Math.floor(Math.min(PY[p], PY[p + 1]) / LADO), j1 = Math.floor(Math.max(PY[p], PY[p + 1]) / LADO);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = chave(i, j), g = grade.get(k); g ? g.push(e, p) : grade.set(k, [e, p]); }
      }
      const pares = [], visto = new Int32Array(m).fill(-1);
      for (const l of lugares) {
        for (let i = Math.floor((l.caixa[0] - l.raio) / LADO); i <= Math.floor((l.caixa[2] + l.raio) / LADO); i++) for (let j = Math.floor((l.caixa[1] - l.raio) / LADO); j <= Math.floor((l.caixa[3] + l.raio) / LADO); j++) {
          const g = grade.get(chave(i, j)) || [];
          for (let q = 0; q < g.length; q += 2) {
            const e = g[q], p = g[q + 1];
            if (visto[e] === l.i) continue;
            const perto = l.aneis ? ateAnel(l.aneis, (PX[p] + PX[p + 1]) / 2, (PY[p] + PY[p + 1]) / 2) <= l.raio : dist2(l.x, l.y, PX[p], PY[p], PX[p + 1], PY[p + 1]) <= l.raio * l.raio;
            if (perto) { visto[e] = l.i; pares.push(e, l.i); ai[e + 1]++; }
          }
        }
      }
      for (let e = 0; e < m; e++) ai[e + 1] += ai[e];
      at = new Int32Array(pares.length / 2);
      const u = ai.slice();
      for (let i = 0; i < pares.length; i += 2) at[u[pares[i]]++] = pares[i + 1];
    }
    // Esquinas em volta de cada lugar: quem chega perto já ganha um pouco, e a rota é puxada para lá.
    const VOLTA = 260, vizinhas = lugares.map(() => []);
    {
      const grade = new Map(), k = (i, j) => i * 100003 + j;
      for (let i = 0; i < n; i++) { const c = k(Math.floor(X[i] / VOLTA), Math.floor(Y[i] / VOLTA)), g = grade.get(c); g ? g.push(i) : grade.set(c, [i]); }
      for (const l of lugares) {
        const a = Math.floor(l.x / VOLTA), b = Math.floor(l.y / VOLTA);
        for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const q of grade.get(k(i, j)) || []) { const d = Math.hypot(X[q] - l.x, Y[q] - l.y); if (d < VOLTA) vizinhas[l.i].push(q, 1 - d / VOLTA); }
        if (l.aneis) { l.portas = []; for (let q = 0; q < vizinhas[l.i].length; q += 2) if (ateAnel(l.aneis, X[vizinhas[l.i][q]], Y[vizinhas[l.i][q]]) <= PERTO) l.portas.push(vizinhas[l.i][q]); }
        if (!l.portas || !l.portas.length) l.portas = [l.porta];
      }
    }

    function noPerto(px, py) {
      let r = 0, d = Infinity;
      for (let i = 0; i < n; i++) { const q = (X[i] - px) ** 2 + (Y[i] - py) ** 2; if (q < d) { d = q; r = i; } }
      return r;
    }

    // ---------------------------------------------------------------- preferências
    // Cada preferência vira um custo por trecho, em metros "sentidos": rua com os lugares
    // escolhidos custa menos, ladeira e avenida custam mais. O menor caminho nesse custo é a rota.
    const guardados = new Map();

    /** ranking: tipos de lugar em ordem. subida: 'evitar', '' ou 'quero'. forca: 0 a 6. ciclovia: quanto pesa a mais a rua sem ela. */
    function perfil({ ranking = [], subida = '', forca = 2, ciclovia = 0 } = {}) {
      const chave = JSON.stringify([BIKE, ranking, subida, forca, ciclovia]);
      if (guardados.has(chave)) return guardados.get(chave);
      const valor = Float32Array.from(lugares, l => { const i = ranking.indexOf(S.TIPOS[l.c]); return (l.p * l.p / 25) * (ranking.length ? i < 0 ? .04 : ORDEM[i] : 1); });
      const perto = new Float32Array(n), dens = new Float32Array(m), ida = new Float32Array(m), volta = new Float32Array(m);
      for (const l of lugares) for (let q = 0, v = vizinhas[l.i]; q < v.length; q += 2) perto[v[q]] += valor[l.i] * v[q + 1];
      let soma = 0, quantos = 0;
      for (let e = 0; e < m; e++) {
        for (let q = ai[e]; q < ai[e + 1]; q++) dens[e] += valor[at[q]];
        dens[e] /= Math.max(L[e], 60);
        if (dens[e]) { soma += dens[e]; quantos++; }
      }
      const media = soma / quantos || 1;
      for (let e = 0; e < m; e++) {
        const g = 1 - Math.exp(-(dens[e] + .0022 * (perto[A[e]] + perto[B[e]])) / media / 1.2);
        // Ladeira pesa mais que proporcional: 10 m em um quarteirão cansam mais que 10 m em 1 km.
        const forte = INC[e] > 6 ? 1 + ((INC[e] - 6) / 5) ** 1.5 : 1;
        const vontade = (1 + forca * (1 - g)) * (ESPACO[e] === 1 ? 1 : 1 + ciclovia), base = BIKE ? L[e] * pesoBike(e) * vontade
          : L[e] * (forca ? PESO_PASSEIO : PESO)[C[e]] * vontade * (subida === 'evitar' && C[e] === ESCADA ? 2.5 : 1);
        const morro = (sobe, desce) => BIKE ? subida === 'quero' ? -Math.min(base * .5, sobe * 8) : sobe * SUBIR_BIKE * (subida === 'evitar' ? 3 * forte * (1 + forca * .5) : forca ? forte : 1)
          : subida === 'evitar' ? (sobe * 14 * forte + desce * 5 * (forte - 1)) * (1 + forca * .5) : subida === 'quero' ? -Math.min(base * .6, sobe * 14) : forca ? sobe * 3 * forte : 0;
        ida[e] = (contramao(e, true) ? Math.max(base, L[e] * EMPURRAR * vontade) : base) + morro(SOBE[e], DESCE[e]);
        volta[e] = (contramao(e, false) ? Math.max(base, L[e] * EMPURRAR * vontade) : base) + morro(DESCE[e], SOBE[e]);
      }
      const r = { valor, ida, volta, media, ranking, subida, forca, minimo: (BIKE ? NA_CICLOVIA : MENOR) * (subida === 'quero' ? .4 : 1), simetrico: !BIKE && !forca && !subida };
      if (guardados.size > 24) guardados.clear();
      guardados.set(chave, r);
      return r;
    }
    /** O caminho mais curto a pé, ou o mais rápido de bicicleta. */
    const direto = () => perfil({ forca: 0 });

    // ---------------------------------------------------------------- menor caminho
    const D = new Float64Array(n), ANT = new Int32Array(n), VEZ = new Int32Array(n), FEITO = new Int32Array(n), M = new Float64Array(n);
    let vez = 0, hk = new Float64Array(4096), hv = new Int32Array(4096), ht = 0;
    function por(k, v) {
      if (ht === hk.length) { const a = new Float64Array(2 * ht), b = new Int32Array(2 * ht); a.set(hk); b.set(hv); hk = a; hv = b; }
      let i = ht++;
      while (i) { const p = i - 1 >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
      hk[i] = k; hv[i] = v;
    }
    function tirar() {
      const r = hv[0], k = hk[--ht], v = hv[ht];
      let i = 0;
      for (;;) { let f = 2 * i + 1; if (f >= ht) break; if (f + 1 < ht && hk[f + 1] < hk[f]) f++; if (hk[f] >= k) break; hk[i] = hk[f]; hv[i] = hv[f]; i = f; }
      hk[i] = k; hv[i] = v;
      return r;
    }
    /** Procura a partir de um ponto. Com destino, para nele; sem destino, vai até o limite de metros. */
    function procurar(de, { p = direto(), ate = -1, limite = Infinity, uso = null, alvos = null } = {}) {
      vez++;
      ht = 0;
      D[de] = 0; M[de] = 0; ANT[de] = -1; VEZ[de] = vez;
      const h = ate < 0 ? () => 0 : i => p.minimo * Math.hypot(X[i] - X[ate], Y[i] - Y[ate]);
      let faltam = alvos ? new Set(alvos) : null;
      por(h(de), de);
      while (ht) {
        const u = tirar();
        if (FEITO[u] === vez) continue;
        FEITO[u] = vez;
        if (u === ate) return true;
        if (faltam && faltam.delete(u) && !faltam.size) return true;
        for (let q = vi[u]; q < vi[u + 1]; q++) {
          const e = ve[q], v = A[e] === u ? B[e] : A[e];
          if (FEITO[v] === vez) continue;
          const mt = M[u] + L[e];
          if (mt > limite) continue;
          const c = D[u] + (A[e] === u ? p.ida[e] : p.volta[e]) * (uso ? uso[e] || 1 : 1);
          if (VEZ[v] !== vez || c < D[v]) { VEZ[v] = vez; D[v] = c; M[v] = mt; ANT[v] = e; por(c + h(v), v); }
        }
      }
      return ate < 0;
    }
    const alcancou = i => FEITO[i] === vez || VEZ[i] === vez;
    /** Passos [trecho, esquina de saída, esquina de chegada] da última procura até o ponto. */
    function voltarDe(ate) {
      const r = [];
      for (let u = ate; ANT[u] >= 0;) { const e = ANT[u], v = A[e] === u ? B[e] : A[e]; r.push([e, v, u]); u = v; }
      return r.reverse();
    }
    function ligar(nos, p = direto(), uso = null) {
      const passos = [];
      for (let i = 1; i < nos.length; i++) {
        if (nos[i] === nos[i - 1]) continue;
        if (!procurar(nos[i - 1], { p, ate: nos[i], uso })) return null;
        const t = voltarDe(nos[i]);
        if (uso) for (const [e] of t) uso[e] = (uso[e] || 1) * 3.5;
        passos.push(...t);
      }
      return passos;
    }

    // ---------------------------------------------------------------- leitura de uma rota
    const comprimento = passos => passos.reduce((s, q) => s + L[q[0]], 0);
    /** Pontos [x, y, altitude] do caminho, na ordem em que se anda. */
    function desenho(passos) {
      const r = [];
      for (const [e, de] of passos) {
        const f = A[e] === de, k = ini[e + 1] - ini[e];
        for (let i = r.length ? 1 : 0; i < k; i++) { const p = f ? ini[e] + i : ini[e + 1] - 1 - i; r.push([PX[p], PY[p], PZ[p]]); }
      }
      return r;
    }
    /** Perfil a cada 20 m, com a altitude alisada, e as somas de subida e descida. */
    function perfilDe(pts) {
      const acum = [0];
      for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const total = acum[acum.length - 1], q = Math.max(1, Math.round(total / 20)), v = [];
      for (let k = 0, i = 1; k <= q; k++) {
        const d = total * k / q;
        while (i < pts.length - 1 && acum[i] < d) i++;
        const f = pts.length < 2 ? 0 : Math.max(0, Math.min(1, (d - acum[i - 1]) / (acum[i] - acum[i - 1] || 1))), a = pts[Math.max(0, i - 1)], b = pts[Math.min(i, pts.length - 1)];
        v.push({ d, x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f });
      }
      const z = v.map((_, i) => { let s = 0, w = 0; for (let j = -1; j <= 1; j++) if (v[i + j]) { const g = 2 - Math.abs(j); s += v[i + j].z * g; w += g; } return s / w; });
      v.forEach((p, i) => { p.z = z[i]; });
      // Em uma volta, a conta começa no ponto mais baixo: assim o que sobe é igual ao que desce.
      let conta = z;
      if (Math.hypot(v[0].x - v[q].x, v[0].y - v[q].y) < 30 && total > 200) { const k = z.indexOf(Math.min(...z)); conta = [...z.slice(k), ...z.slice(1, k + 1)]; }
      let sobe = 0, desce = 0, sentido = 0, fundo = conta[0], topo = conta[0];
      for (const a of conta) {
        if (sentido > 0) { if (a > topo) topo = a; else if (topo - a >= DEGRAU) { sobe += topo - fundo; sentido = -1; fundo = a; } }
        else if (sentido < 0) { if (a < fundo) fundo = a; else if (a - fundo >= DEGRAU) { desce += topo - fundo; sentido = 1; topo = a; } }
        else { fundo = Math.min(fundo, a); topo = Math.max(topo, a); if (a - fundo >= DEGRAU) sentido = 1; else if (topo - a >= DEGRAU) sentido = -1; }
      }
      if (sentido > 0) sobe += topo - fundo; else if (sentido < 0) desce += topo - fundo;
      // Inclinação medida em 40 m.
      const J = 1;
      let maxima = 0;
      v.forEach((p, i) => { const a = v[Math.max(0, i - J)], b = v[Math.min(q, i + J)]; p.i = b.d > a.d ? (b.z - a.z) / (b.d - a.d) : 0; if (b.d - a.d >= 30) maxima = Math.max(maxima, Math.abs(p.i)); });
      // Quantos metros em cada faixa de inclinação, e onde fica o pior trecho.
      const faixas = [0, 0, 0, 0, 0];
      let pior = 0;
      for (let i = 1; i <= q; i++) { faixas[S.faixa((v[i].i + v[i - 1].i) * 50)] += v[i].d - v[i - 1].d; if (Math.abs(v[i].i) > Math.abs(v[pior].i) && i > 1 && i < q - 1) pior = i; }
      return { pontos: v, total, sobe, desce, maxima, faixas, pior: v[pior] };
    }
    /** Lugares por onde a rota passa: índice do lugar e em que metro ele aparece. */
    function lugaresDe(passos) {
      const r = new Map();
      let d = 0;
      for (const [e, de] of passos) {
        for (let q = ai[e]; q < ai[e + 1]; q++) if (!r.has(at[q])) {
          const l = lugares[at[q]], a = A[e] === de ? [X[A[e]], Y[A[e]], X[B[e]], Y[B[e]]] : [X[B[e]], Y[B[e]], X[A[e]], Y[A[e]]], dx = a[2] - a[0], dy = a[3] - a[1];
          r.set(at[q], d + L[e] * Math.max(0, Math.min(1, ((l.x - a[0]) * dx + (l.y - a[1]) * dy) / (dx * dx + dy * dy || 1))));
        }
        d += L[e];
      }
      return r;
    }
    /** Parte do caminho que passa de novo pelo mesmo lugar, ou pela outra pista da mesma avenida. */
    function repetido(pontos) {
      const g = new Map(), k = p => Math.floor(p.x / 30) + ':' + Math.floor(p.y / 30), total = pontos[pontos.length - 1].d;
      for (const p of pontos) { const c = k(p); g.has(c) ? g.get(c).push(p) : g.set(c, [p]); }
      let r = 0;
      for (const p of pontos) {
        const i = Math.floor(p.x / 30), j = Math.floor(p.y / 30);
        let achou = false;
        for (let a = -1; a <= 1 && !achou; a++) for (let b = -1; b <= 1 && !achou; b++)
          achou = (g.get((i + a) + ':' + (j + b)) || []).some(o => { const s = Math.abs(o.d - p.d); return s > 160 && total - s > 160 && Math.hypot(o.x - p.x, o.y - p.y) < 28; });
        r += achou;
      }
      return r / pontos.length;
    }
    function ruasDe(passos) {
      const r = [];
      for (const [e] of passos) {
        const nome = nomeDe(e);
        if (!nome) continue;
        const u = r[r.length - 1];
        if (u && u.nome === nome) u.m += L[e]; else r.push({ nome, m: L[e] });
      }
      return r.filter((q, i) => q.m > 60 || !i).filter((q, i, l) => !i || l[i - 1].nome !== q.nome);
    }
    function montarResumo(pts, vistos, extra) {
      const perf = perfilDe(pts), tipos = { bares: 0, historia: 0, cultura: 0, verde: 0 }, lista = [...vistos].map(([i, d]) => ({ l: lugares[i], d })).sort((a, b) => a.d - b.d);
      let tombados = 0;
      for (const { l } of lista) { if (l.k) tombados++; if (l.p > 1) tipos[S.TIPOS[l.c]]++; }
      const km = perf.total / 1000;
      return { ...extra, km, metros: perf.total, sobe: perf.sobe, desce: perf.desce, maxima: perf.maxima, faixas: perf.faixas, pior: perf.pior, perfil: perf.pontos, repetido: perf.pontos.length > 2 ? repetido(perf.pontos) : 0,
        andando: km / 5 * 60 + perf.sobe / 10, lugares: lista, tipos, tombados, linha: pts.map(p => [LON0 + p[0] / MX, LAT0 + p[1] / MY, p[2]]) };
    }
    /** Tempo de corrida para uma meta de pace (min/km) no plano. Subir 1 m custa como correr mais 8 (regra de Naismith, conferida por Scarf, 2007). */
    function correr(r, pace) {
      const min = pace * (r.km + SUBIR * r.sobe / 1000), plano = pace * r.km, q = r.perfil, parciais = [];
      let bruto = 0;
      const ultimo = Math.max(0, Math.ceil(r.km - .1) - 1); // sobra de até 100 m entra no último km
      for (let i = 1; i < q.length; i++) {
        const a = q[i - 1].d / 1000, b = q[i].d / 1000, g = Math.max(0, q[i].z - q[i - 1].z);
        for (let d = a; b - d > 1e-9;) { // o trecho que cruza a virada do km é dividido entre os dois
          const k = Math.min(Math.floor(d + 1e-9), ultimo), ate = k === ultimo ? b : Math.min(b, k + 1), p = parciais[k] || (parciais[k] = { km: 0, ganho: 0 });
          p.km += ate - d; p.ganho += g * (ate - d) / (b - a); d = ate;
        }
        bruto += g;
      }
      for (const p of parciais) { p.min = pace * p.km + (bruto ? (min - plano) * p.ganho / bruto : 0); p.pace = p.min / p.km; }
      return { min, plano, parciais };
    }
    /** Quanto se pedala em cada inclinação (m/s), para quem faz "plano" m/s no plano. */
    function ritmoBike(plano) {
      const watts = plano * (KG * G * ROLAR + AR * plano * plano);
      return i => {
        if (i <= -.01) return Math.min(plano * 1.35, i < -.08 ? 6.5 : 8.5);
        if (i <= .003) return plano;
        const f = watts + FOLEGO * Math.min(1, i * 33);
        let a = .5, b = plano;
        for (let k = 0; k < 18; k++) { const v = (a + b) / 2; if (v * (KG * G * (ROLAR + i) + AR * v * v) > f) b = v; else a = v; }
        return Math.max(1.1, a); // abaixo de 4 km/h, desce e empurra
      };
    }
    /** Tempo de bicicleta: "vel" é a velocidade no plano, em km/h. Não conta sinal nem parada. */
    function pedalar(r, vel) {
      const v = ritmoBike(vel / 3.6), q = r.perfil, parciais = [], fora = r.metros ? (r.empurra || 0) / r.metros : 0;
      let min = 0, pe = 0;
      const ultimo = Math.max(0, Math.ceil(r.km - .1) - 1);
      for (let i = 1; i < q.length; i++) {
        const d = q[i].d - q[i - 1].d, w = v((q[i].z - q[i - 1].z) / d), m = d * ((1 - fora) / w + fora / 1.1) / 60, k = Math.min(Math.floor(q[i - 1].d / 1000), ultimo), p = parciais[k] || (parciais[k] = { km: 0, min: 0 });
        p.km += d / 1000; p.min += m; min += m;
        if (w <= 1.1) pe += d;
      }
      for (const p of parciais) p.pace = p.km / p.min * 60;
      return { min, plano: r.km / vel * 60, parciais, pe };
    }
    function resumir(passos, extra = {}) {
      if (!passos || !passos.length) return null;
      if (BIKE) {
        const soma = f => passos.reduce((s, [e, de]) => s + (f(e, A[e] === de) ? L[e] : 0), 0);
        extra = { bike: true, ciclovia: soma(e => ESPACO[e] === 1), dividida: soma(e => ESPACO[e] === 2), empurra: soma(empurra), ...extra };
      }
      const r = montarResumo(desenho(passos), lugaresDe(passos), { passos, ruas: ruasDe(passos), avenida: passos.reduce((s, [e]) => s + ((C[e] === AVENIDA || C[e] === RODOVIA) && !(BIKE && ESPACO[e] === 1) ? L[e] : 0), 0) / comprimento(passos), ...extra });
      let d = 0;
      for (const [e] of passos) { d += L[e]; if (d >= r.pior.d) { r.pior = { ...r.pior, rua: nomeDe(e) }; break; } }
      return r;
    }

    // ---------------------------------------------------------------- 1. a pessoa monta
    function montar(nos, { volta = '', p = direto(), variar = false } = {}) {
      if (nos.length < 2) return null;
      let passos = ligar(volta === 'fechar' ? [...nos, nos[0]] : nos, p, variar ? new Float32Array(m) : null); // variar: evita passar duas vezes na mesma rua
      if (passos && volta === 'mesmo') passos = [...passos, ...passos.slice().reverse().map(([e, a, b]) => [e, b, a])];
      return resumir(passos);
    }

    // ---------------------------------------------------------------- 2. rota sugerida
    const pausa = () => new Promise(r => setTimeout(r));
    const nota = (r, p, km) => {
      let v = 0;
      for (const { l } of r.lugares) v += p.valor[l.i];
      r.valor = v / r.km;
      const morro = r.sobe / r.km, forte = (r.faixas[3] + r.faixas[4]) / r.metros;
      const deBike = r.bike ? 1.6 * r.ciclovia / r.metros - 8 * r.empurra / r.metros - morro / 40 - 2 * forte : 0;
      return .9 * Math.log1p(r.valor * 2) - 3 * r.repetido - .8 * r.avenida - 6 * Math.abs(r.km - km) / km + deBike
        + (p.subida === 'evitar' ? -morro / 6 - 3 * forte : p.subida === 'quero' ? Math.min(morro, 90) / 9 : -morro / 60 - 1.5 * forte);
    };
    const comum = (a, b) => { const s = new Set(a.passos.map(q => q[0])); return b.passos.reduce((t, [e]) => t + (s.has(e) ? L[e] : 0), 0) / b.metros; };
    function melhores(lista, quantas) {
      const r = [];
      for (const c of lista.sort((a, b) => b.nota - a.nota)) if (r.length < quantas && r.every(o => comum(o, c) < .55)) r.push(c);
      return r;
    }
    /** Lugar mais atraente em volta de um ponto do desenho da volta. */
    function atracao(px, py, raio, p, alcance, z) { // alcance: esquinas a que dá para chegar
      const relevo = p.subida === 'evitar' ? -.03 : p.subida === 'quero' ? .02 : -.004;
      let r = -1, q = -Infinity;
      for (const i of alcance) {
        const dx = X[i] - px, dy = Y[i] - py;
        if (dx > raio || dx < -raio || dy > raio || dy < -raio) continue;
        const d = Math.hypot(dx, dy);
        if (d > raio) continue;
        let v = 0, w = 0;
        for (let k = vi[i]; k < vi[i + 1]; k++) { const e = ve[k]; v += L[e]; w += p.ida[e]; }
        const s = v / w - .35 * d / raio + relevo * Math.abs(Z[i] - z);
        if (s > q) { q = s; r = i; }
      }
      return r;
    }
    async function sugerir(de, km, { ranking = [], subida = '', voltar = true, quantas: qt = 3, aoAndar = () => {} } = {}) {
      const p = perfil({ ranking, subida }), alvo = km * 1000, lista = [];
      let relogio = Date.now();
      const respirar = async f => { if (Date.now() - relogio > 40) { aoAndar(f); await pausa(); relogio = Date.now(); } };
      const guardar = passos => {
        const r = resumir(passos);
        if (!r || Math.abs(r.km - km) / km > .15) return;
        r.nota = nota(r, p, km);
        lista.push(r);
      };
      if (voltar) {
        procurar(de, { limite: alvo * .62 });
        const da = [];
        for (let i = 0; i < n; i++) if (FEITO[i] === vez) da.push(i);
        const formas = [[60, 3.1], [100, 3.7], [35, 2.8]];
        for (let g = 0; g < 12; g++) for (const [abre, div] of formas) {
          const ang = (g * 30 + abre / 7) * Math.PI / 180, meio = abre * Math.PI / 360;
          let raio = alvo / div / 1.28;
          for (let volta = 0; volta < 4; volta++) {
            const a = atracao(X[de] + raio * Math.cos(ang - meio), Y[de] + raio * Math.sin(ang - meio), raio * .22, p, da, Z[de]);
            const b = atracao(X[de] + raio * Math.cos(ang + meio), Y[de] + raio * Math.sin(ang + meio), raio * .22, p, da, Z[de]);
            if (a < 0 || b < 0 || a === b) break;
            const passos = ligar([de, a, b, de], p, new Float32Array(m));
            if (!passos) break;
            const metros = comprimento(passos), fora = metros / alvo;
            if (Math.abs(fora - 1) < .15) guardar(passos);
            if (Math.abs(fora - 1) < .03) break;
            raio *= Math.max(.6, Math.min(1.6, 1 / fora));
          }
          await respirar((g * 3 + formas.findIndex(f => f[0] === abre)) / 36);
        }
      } else {
        // Só ida: uma procura alcança tudo; dela saem os melhores finais em cada direção.
        for (const forca of [1.2, 2.5, 4.5]) {
          const q = perfil({ ranking, subida, forca });
          procurar(de, { p: q, limite: alvo * 1.06 });
          const ordem = [], ganho = new Float64Array(n), setor = Array.from({ length: 16 }, () => []);
          for (let i = 0; i < n; i++) if (alcancou(i)) ordem.push(i);
          ordem.sort((a, b) => D[a] - D[b]);
          for (const i of ordem) {
            if (ANT[i] < 0) continue;
            const e = ANT[i], u = A[e] === i ? B[e] : A[e];
            let v = ganho[u];
            for (let k = ai[e]; k < ai[e + 1]; k++) v += p.valor[at[k]];
            ganho[i] = v;
            if (M[i] > alvo * .95) setor[Math.floor((Math.atan2(Y[i] - Y[de], X[i] - X[de]) / Math.PI + 1) * 8) % 16].push(i);
          }
          const rotas = [];
          for (const s of setor) { s.sort((a, b) => ganho[b] / M[b] - ganho[a] / M[a]); const e = []; for (const i of s) if (e.length < 3 && e.every(o => Math.hypot(X[o] - X[i], Y[o] - Y[i]) > alvo * .08)) e.push(i); rotas.push(...e.map(voltarDe)); }
          for (const r of rotas) { guardar(r); await respirar(.5); }
        }
      }
      // De preferência, a até 6% do pedido; se faltarem opções, aceita um pouco mais longe disso.
      const certas = melhores(lista.filter(r => Math.abs(r.km - km) / km <= .06), qt);
      return (certas.length < Math.min(2, qt) ? melhores(lista, qt) : certas).map(firmar);
    }

    // ---------------------------------------------------------------- 3. por lugares
    /** Por onde se chega: a esquina na porta ou, em praça e parque, até 6 espalhadas em volta. */
    /** De bike, as portas de uma praça são as que dão para a rua, e não as do passeio lá dentro. */
    const naRua = i => { for (let k = vi[i]; k < vi[i + 1]; k++) if (PISO[ve[k]] !== 2) return true; return false; };
    function portas(p) {
      const rua = BIKE ? p.portas.filter(naRua) : [], todas = rua.length ? rua : p.portas;
      const r = [todas.reduce((a, b) => Math.hypot(X[a] - p.x, Y[a] - p.y) < Math.hypot(X[b] - p.x, Y[b] - p.y) ? a : b)];
      while (r.length < Math.min(6, todas.length)) {
        const longe = todas.map(i => [Math.min(...r.map(o => Math.hypot(X[o] - X[i], Y[o] - Y[i]))), i]).reduce((a, b) => b[0] > a[0] ? b : a);
        if (longe[0] < 40) break;
        r.push(longe[1]);
      }
      return r;
    }
    const MAIS_LUGARES = 20, EXATO = 12;
    /** Custo a pé entre todos os pontos. "memoria" guarda o que já foi medido, para não medir de novo. */
    function medir(todos, p, memoria) {
      const falta = a => { const q = memoria.get(a); return q ? todos.filter(b => !q.has(b)) : todos; };
      for (const a of todos.slice().sort((a, b) => falta(b).length - falta(a).length)) {
        const alvos = falta(a);
        if (!alvos.length) continue;
        procurar(a, { p, alvos });
        if (!memoria.has(a)) memoria.set(a, new Map());
        for (const b of alvos) {
          const c = alcancou(b) ? D[b] : Infinity;
          memoria.get(a).set(b, c);
          if (p.simetrico) { if (!memoria.has(b)) memoria.set(b, new Map()); memoria.get(b).set(a, c); } // sem subida na conta, ida e volta custam igual
        }
      }
      return memoria;
    }
    /** Até 12 lugares: testa todas as ordens possíveis (Held-Karp). entre[0] é a saída. */
    function ordemExata(entre, voltar) {
      const k = entre.length - 1, cheio = 1 << k, T = new Float64Array(cheio * k).fill(Infinity), deOnde = new Int8Array(cheio * k).fill(-1);
      for (let j = 0; j < k; j++) T[(1 << j) * k + j] = entre[0][j + 1];
      for (let s = 1; s < cheio; s++) for (let j = 0; j < k; j++) {
        const at = T[s * k + j];
        if (at < Infinity) for (let q = 0; q < k; q++) if (!(s >> q & 1)) {
          const c = at + entre[j + 1][q + 1], t = (s | 1 << q) * k + q;
          if (c < T[t]) { T[t] = c; deOnde[t] = j; }
        }
      }
      const total = j => T[(cheio - 1) * k + j] + (voltar ? entre[j + 1][0] : 0);
      let fim = 0;
      for (let j = 1; j < k; j++) if (total(j) < total(fim)) fim = j;
      if (total(fim) === Infinity) return null;
      const ordem = [];
      for (let s = cheio - 1, j = fim; j >= 0;) { ordem.unshift(j); const a = deOnde[s * k + j]; s ^= 1 << j; j = a; }
      return ordem;
    }
    const custoDaOrdem = (o, entre, voltar) => { let c = entre[0][o[0] + 1]; for (let i = 1; i < o.length; i++) c += entre[o[i - 1] + 1][o[i] + 1]; return c + (voltar ? entre[o[o.length - 1] + 1][0] : 0); };
    /** Mais de 12: parte de várias ordens e vai trocando pedaços de lugar enquanto o caminho encurta. */
    function ordemBoa(entre, voltar, inicio, partidas) {
      const k = entre.length - 1, custo = o => custoDaOrdem(o, entre, voltar);
      let semente = 7;
      const sorte = q => { semente = semente * 48271 % 2147483647; return semente % q; };
      const melhorar = o => {
        let c = custo(o);
        for (let mudou = true; mudou;) {
          mudou = false;
          for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) { // inverte um pedaço
            const t = o.slice(0, i).concat(o.slice(i, j + 1).reverse(), o.slice(j + 1)), d = custo(t);
            if (d < c - 1e-6) { o = t; c = d; mudou = true; }
          }
          for (let tam = 1; tam <= 3; tam++) for (let i = 0; i + tam <= k; i++) { // leva um pedaço para outro lugar
            const parte = o.slice(i, i + tam), resto = o.slice(0, i).concat(o.slice(i + tam));
            let r = null;
            for (let q = 0; q <= resto.length; q++) for (const x of [parte, parte.slice().reverse()]) {
              const t = resto.slice(0, q).concat(x, resto.slice(q)), d = custo(t);
              if (d < c - 1e-6) { r = t; c = d; }
            }
            if (r) { o = r; mudou = true; }
          }
        }
        return [o, c];
      };
      let [melhor, menor] = melhorar(inicio);
      for (let v = 1; v < partidas; v++) {
        let o;
        if (v % 3 === 0) { // começo novo: a cada passo, uma das duas mais próximas
          o = [];
          for (let u = 0; o.length < k;) { const l = [...Array(k).keys()].filter(j => !o.includes(j)).sort((a, b) => entre[u][a + 1] - entre[u][b + 1]); const j = l[Math.min(sorte(2), l.length - 1)]; o.push(j); u = j + 1; }
        } else { // embaralha quatro pedaços da melhor ordem até aqui
          const [a, b, c] = [1 + sorte(k - 1), 1 + sorte(k - 1), 1 + sorte(k - 1)].sort((x, y) => x - y);
          o = [...melhor.slice(0, a), ...melhor.slice(b, c), ...melhor.slice(a, b), ...melhor.slice(c)];
        }
        const [t, d] = melhorar(o);
        if (d < menor - 1e-6) { melhor = t; menor = d; }
      }
      return menor === Infinity ? null : melhor;
    }
    /** Ordem para passar por todos os lugares escolhidos (até 20), e por qual lado de cada um. */
    function porLugares(de, escolhidas, { voltar = true, p = direto(), memoria = new Map(), partidas = 40 } = {}) {
      const k = escolhidas.length;
      if (!k || k > MAIS_LUGARES) return null;
      const grupos = [[de], ...escolhidas.map(portas)], ida = medir([...new Set(grupos.flat())], p, memoria);
      const entre = grupos.map(g => grupos.map(h => Math.min(...g.flatMap(a => h.map(b => ida.get(a).get(b))))));
      const ordem = k <= EXATO ? ordemExata(entre, voltar) : ordemBoa(entre, voltar, escolhidas.map((_, j) => j), partidas);
      if (!ordem) return null;
      const camadas = [[de], ...ordem.map(j => grupos[j + 1]), ...(voltar ? [[de]] : [])], custo = [[0]], veio = [[-1]];
      for (let c = 1; c < camadas.length; c++) { custo.push([]); veio.push([]); camadas[c].forEach((b, i) => { let r = Infinity, w = 0; camadas[c - 1].forEach((a, j) => { const v = custo[c - 1][j] + ida.get(a).get(b); if (v < r) { r = v; w = j; } }); custo[c][i] = r; veio[c][i] = w; }); }
      let i = custo[custo.length - 1].indexOf(Math.min(...custo[custo.length - 1]));
      const nos = [];
      for (let c = camadas.length - 1; c >= 0; c--) { nos.unshift(camadas[c][i]); i = veio[c][i]; }
      return resumir(ligar(nos, p), { ordem: ordem.map(j => escolhidas[j]) });
    }
    /** Lugares dos tipos pedidos que cabem na distância. Se couberem com folga, prefere os mais marcantes, mesmo mais longe. */
    async function encherDeLugares(de, km, { voltar = true, p = direto(), tipos = [], quantos = 8, aoAndar = () => {} } = {}) {
      const alvo = km * 1000, reto = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * 1.28, casa = { x: X[de], y: Y[de] }, memoria = new Map(), pesos = [1, 2.5, 5, 9], max = Math.min(quantos, MAIS_LUGARES);
      const candidatas = lugares.filter(q => reto(q, casa) < alvo * (voltar ? .5 : 1) && q.p >= 3 && (!tipos.length || tipos.includes(S.TIPOS[q.c])));
      let melhor = null;
      for (const peso of pesos) {
        const lista = [], fora = new Set();
        let desta = null;
        while (lista.length < max && fora.size < 5) {
          let r = null, menor = Infinity;
          for (const q of candidatas) {
            if (lista.includes(q) || fora.has(q)) continue;
            for (let i = 0; i <= lista.length; i++) {
              const a = i ? lista[i - 1] : casa, b = i < lista.length ? lista[i] : voltar ? casa : null;
              const c = (reto(a, q) + (b ? reto(q, b) - reto(a, b) : 0) + 60) / (.55 + q.p / 10) ** peso;
              if (c < menor) { menor = c; r = [q, i]; }
            }
          }
          if (!r) break;
          const tentativa = lista.slice();
          tentativa.splice(r[1], 0, r[0]);
          const rota = porLugares(de, tentativa, { voltar, p, memoria, partidas: 4 });
          aoAndar((pesos.indexOf(peso) + (lista.length + fora.size) / 25) / pesos.length);
          await pausa();
          if (!rota || rota.metros > alvo * 1.04) { fora.add(r[0]); continue; }
          desta = rota;
          lista.splice(0, lista.length, ...rota.ordem);
        }
        if (desta && lista.length > EXATO) desta = porLugares(de, lista, { voltar, p, memoria });
        if (desta && (!melhor || desta.metros > melhor.metros)) melhor = desta;
        if (melhor && melhor.metros > alvo * .88 || !melhor) break;
      }
      return melhor;
    }

    // ---------------------------------------------------------------- 5. de um lugar a outro
    /** De bicicleta, um trecho pode ser pior que o contorno que o link acharia. Aí vale o do link, para os dois serem sempre iguais. */
    function firmar(r) {
      if (!BIKE) return r;
      const z = resumir(ligar(essenciais(r.passos)));
      return Math.abs(z.metros - r.metros) > 5 ? { ...z, nota: r.nota, ...(r.jeito ? { jeito: r.jeito } : {}) } : r;
    }
    /** Até três caminhos. A pé: menos ladeira, mais para ver e mais curto. De bicicleta: menos ladeira, mais ciclovia e mais rápido. */
    function ateLa(de, ate, { ranking = [], subida = '', aMais = .25 } = {}) {
      const curto = resumir(ligar([de, ate]), { jeito: 'curto' });
      if (!curto) return [];
      const cabe = r => r && r.metros <= curto.metros * (1 + aMais) + 30, r = [];
      const esforco = q => q.sobe + 60 * (q.faixas[3] + q.faixas[4] * 2) / 1000 + q.metros / 200; // metros de subida, mais um peso para trecho forte
      let suave = null, ver = null, q = -Infinity;
      for (const forca of [.01, .3, .8, 1.6, 3]) {
        const o = resumir(ligar([de, ate], perfil({ subida: 'evitar', forca })), { jeito: 'suave' });
        if (cabe(o) && (!suave || esforco(o) < esforco(suave))) suave = o;
      }
      if (BIKE) {
        let melhor = null;
        for (const ciclovia of [.6, 1.2, 2.5, 5]) {
          const o = resumir(ligar([de, ate], perfil({ forca: 0, ciclovia })), { jeito: 'ciclovia' });
          if (cabe(o) && o.ciclovia > (melhor || curto).ciclovia + 150) melhor = o;
        }
        if (suave && esforco(suave) < esforco(curto) - 2) r.push(suave);
        if (melhor && r.every(q => comum(melhor, q) < .95)) r.push(melhor);
        if (r.every(q => comum(curto, q) < .97)) r.push(curto);
        return r.map(firmar);
      }
      const p0 = perfil({ ranking, subida });
      for (const forca of [.4, .8, 1.5, 2.5, 4, 6]) {
        const o = resumir(ligar([de, ate], perfil({ ranking, subida, forca })), { jeito: 'ver' });
        if (!cabe(o)) continue;
        const v = nota(o, p0, o.km);
        if (v > q) { q = v; ver = o; }
      }
      if (suave && esforco(suave) < esforco(curto) - 2) r.push(suave);
      if (ver && ver.lugares.length > curto.lugares.length && r.every(o => comum(ver, o) < .95)) r.push(ver);
      if (r.every(o => comum(curto, o) < .97)) r.push(curto);
      return r;
    }

    // ---------------------------------------------------------------- 6. rota que a pessoa já faz
    function lerTraco(pontos) {
      const pts = [], vistos = new Map();
      let naMalha = 0;
      for (const [lon, lat, alt] of pontos) {
        const a = [x(lon), y(lat), alt], u = pts[pts.length - 1];
        if (u && Math.hypot(a[0] - u[0], a[1] - u[1]) < 8) continue;
        const i = noPerto(a[0], a[1]), d = Math.hypot(X[i] - a[0], Y[i] - a[1]);
        if (d < 90) { naMalha++; let s = 0, w = 0; for (let k = vi[i]; k < vi[i + 1]; k++) for (let q = ini[ve[k]]; q < ini[ve[k] + 1]; q++) { const g = 1 / ((PX[q] - a[0]) ** 2 + (PY[q] - a[1]) ** 2 + 25); s += PZ[q] * g; w += g; } a[3] = s / w; }
        pts.push(a);
      }
      if (pts.length < 2) return null;
      const nossa = naMalha / pts.length > .9, temAltitude = nossa || pts.every(p => Number.isFinite(p[2]));
      let ultima = pts[0][3] || 0;
      for (const p of pts) { if (nossa) { if (p[3] !== undefined) ultima = p[3]; p[2] = ultima; } else if (!temAltitude) p[2] = 0; p.length = 3; }
      let feito = 0;
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]), passos = Math.max(1, Math.ceil(d / 25));
        for (let s = 0; s <= passos; s++) {
          const px = a[0] + (b[0] - a[0]) * s / passos, py = a[1] + (b[1] - a[1]) * s / passos;
          for (const l of lugares) if (!vistos.has(l.i) && px > l.caixa[0] - l.raio && px < l.caixa[2] + l.raio && py > l.caixa[1] - l.raio && py < l.caixa[3] + l.raio && ateLugar(l, px, py) <= l.raio) vistos.set(l.i, feito + d * s / passos);
        }
        feito += d;
      }
      return montarResumo(pts, vistos, { ruas: [], temAltitude, naCidade: naMalha / pts.length });
    }

    // ---------------------------------------------------------------- pontos que guardam a rota
    /** Os poucos pontos que, ligados pelo caminho mais direto, refazem a rota inteira. */
    function essenciais(passos) {
      const nos = [passos[0][1], ...passos.map(q => q[2])], r = [0];
      for (let i = 0; i < passos.length;) {
        const alvos = [];
        let j = i;
        while (j < passos.length && alvos.length < 400) alvos.push(nos[++j]);
        procurar(nos[i], { alvos });
        let k = i;
        while (k < passos.length && ANT[nos[k + 1]] === passos[k][0] && nos[k + 1] !== nos[i] && k - i < 400) k++;
        i = Math.max(k, i + 1);
        r.push(i);
      }
      return r.map(i => nos[i]);
    }
    /** Os pontos mais úteis para outro mapa, que escolhe o próprio caminho entre eles. */
    function paradas(passos, limite) {
      const nos = [passos[0][1], ...passos.map(q => q[2])], acum = [0];
      for (const [e] of passos) acum.push(acum[acum.length - 1] + L[e]);
      const usados = [0, nos.length - 1], igual = (a, b) => {
        const t = nos[a] === nos[b] ? [] : ligar([nos[a], nos[b]]), s = new Set((t || []).map(q => q[0]));
        let fora = 0, meio = a, ate = 0;
        for (let k = a; k < b; k++) if (!s.has(passos[k][0])) fora += L[passos[k][0]];
        for (let k = a; k < b && ate < fora / 2; k++) if (!s.has(passos[k][0])) { ate += L[passos[k][0]]; meio = k; }
        return [fora, meio];
      };
      while (usados.length < limite + 2) {
        let pior = 60, onde = -1;
        for (let i = 1; i < usados.length; i++) { const [fora, meio] = igual(usados[i - 1], usados[i]); if (fora > pior && meio > usados[i - 1] && meio < usados[i]) { pior = fora; onde = meio; } }
        if (onde < 0) break;
        usados.push(onde);
        usados.sort((a, b) => a - b);
      }
      let fora = 0;
      for (let i = 1; i < usados.length; i++) fora += igual(usados[i - 1], usados[i])[0];
      return { pontos: usados.map(i => grau(nos[i])), parecido: 1 - fora / acum[acum.length - 1] };
    }
    const grau = i => [LON0 + X[i] / MX, LAT0 + Y[i] / MY];

    // ---------------------------------------------------------------- procurar um lugar pelo nome
    let ruas;
    function achar(texto) {
      const t = S.norm(texto.trim());
      if (t.length < 2) return [];
      if (!ruas) {
        const por = new Map();
        for (let e = 0; e < m; e++) if (R.en[e]) { const l = por.get(R.en[e]); l ? l.push(e) : por.set(R.en[e], [e]); }
        ruas = [...por].map(([i, es]) => ({ nome: R.nomes[i], chave: S.norm(R.nomes[i]), es }));
      }
      const vale = c => c.startsWith(t) || c.includes(' ' + t), bom = (a, b) => b.chave.startsWith(t) - a.chave.startsWith(t);
      const meio = es => { const cx = es.reduce((s, e) => s + X[A[e]], 0) / es.length, cy = es.reduce((s, e) => s + Y[A[e]], 0) / es.length; return A[es.reduce((a, b) => Math.hypot(X[A[a]] - cx, Y[A[a]] - cy) < Math.hypot(X[A[b]] - cx, Y[A[b]] - cy) ? a : b)]; };
      const bairro = i => { const [lon, lat] = grau(i), b = S.bairros.find(q => S.dentro(q, lon, lat)); return b ? b.nome : ''; };
      const doBairro = b => ({ nome: b.nome, sub: 'Bairro', no: noPerto(x(b.r[0]), y(b.r[1])), bairro: b });
      return [
        ...S.bairros.filter(b => b.chave === t).map(doBairro),
        ...lugares.filter(l => l.p > 1 && vale(l.chave)).sort((a, b) => bom(a, b) || b.p - a.p).slice(0, 5).map(l => ({ nome: l.n, sub: `${S.NOMES[l.c][0]}${S.bairros[l.b] ? ', ' + S.bairros[l.b].nome : ''}`, no: portas(l)[0], lugar: l })),
        ...ruas.filter(r => vale(r.chave)).sort((a, b) => bom(a, b) || b.es.length - a.es.length).slice(0, 5).map(r => ({ nome: r.nome, sub: bairro(meio(r.es)) || 'Rua', no: meio(r.es) })),
        ...S.bairros.filter(b => b.chave !== t && vale(b.chave)).slice(0, 3).map(doBairro),
      ].filter((a, i, l) => l.findIndex(b => b.nome === a.nome && (b.sub === a.sub || b.lugar && !a.lugar && !a.bairro)) === i).slice(0, 8);
    }
    /** Nome de uma esquina: "Rua A com Rua B", ou o lugar que fica nela. */
    function nomeDoNo(i) {
      const p = lugares.find(q => q.aneis ? q.portas.includes(i) && dentro(q.aneis, X[i], Y[i]) : q.porta === i && q.p >= 8);
      if (p) return p.n;
      const s = new Set();
      for (let k = vi[i]; k < vi[i + 1]; k++) if (nomeDe(ve[k])) s.add(nomeDe(ve[k]));
      if (s.size) return [...s].slice(0, 2).join(' com ');
      // Caminho sem nome, como os de dentro dos parques: usa a rua mais próxima.
      for (let fila = [i], visto = new Set(fila); fila.length && visto.size < 400;) {
        const u = fila.shift();
        for (let k = vi[u]; k < vi[u + 1]; k++) { const e = ve[k], w = A[e] === u ? B[e] : A[e]; if (nomeDe(e)) return 'Perto da ' + nomeDe(e); if (!visto.has(w)) { visto.add(w); fila.push(w); } }
      }
      return 'Ponto no mapa';
    }

    /** Desenho de todas as ruas por faixa de inclinação, em blocos, para o mapa. */
    function ladeiras() {
      const g = new Map();
      for (let e = 0; e < m; e++) {
        const f = S.faixa(INC[e]);
        if (C[e] === RODOVIA || !f) continue;
        const k = f + ':' + Math.floor(X[A[e]] / 2500) + ':' + Math.floor(Y[A[e]] / 2500), linha = [];
        for (let p = ini[e]; p < ini[e + 1]; p++) linha.push([+(LON0 + PX[p] / MX).toFixed(5), +(LAT0 + PY[p] / MY).toFixed(5)]);
        g.has(k) ? g.get(k).c.push(linha) : g.set(k, { f, c: [linha] });
      }
      return { type: 'FeatureCollection', features: [...g.values()].map(({ f, c }) => ({ type: 'Feature', properties: { f }, geometry: { type: 'MultiLineString', coordinates: c } })) };
    }
    /** Rua mais perto de um ponto: nome, inclinação e altitude. */
    function ruaEm(lon, lat) {
      const px = x(lon), py = y(lat), i = noPerto(px, py);
      let r = -1, d = Infinity;
      for (const u of [i, ...[...ve.slice(vi[i], vi[i + 1])].map(e => A[e] === i ? B[e] : A[e])]) for (let k = vi[u]; k < vi[u + 1]; k++) for (let e = ve[k], p = ini[e]; p < ini[e + 1] - 1; p++) { const q = dist2(px, py, PX[p], PY[p], PX[p + 1], PY[p + 1]); if (q < d) { d = q; r = e; } }
      return d > 60 * 60 ? null : { nome: nomeDe(r) || 'Caminho sem nome', inc: INC[r], z: (Z[A[r]] + Z[B[r]]) / 2, longe: Math.sqrt(d) };
    }

    /** Liga ou desliga o modo bicicleta. */
    const modo = bike => { BIKE = !!bike; };

    return { n, m, lugares, data: R.data, modo, pedalar, perfil, montar, sugerir, porLugares, encherDeLugares, MAIS_LUGARES, ateLa, lerTraco, correr, essenciais, paradas, achar, nomeDoNo, portas, grau, resumir, ladeiras, ruaEm, nomeDaRua: nomeDe,
      paraGrau: p => [LON0 + p.x / MX, LAT0 + p.y / MY], paraMetro: (lon, lat) => [x(lon), y(lat)],
      no: (lon, lat) => { const i = noPerto(x(lon), y(lat)); return { i, longe: Math.hypot(X[i] - x(lon), Y[i] - y(lat)) }; },
      _: { A, B, C, L, X, Y, Z, INC, MAO, ESPACO, PISO, ai, at, ligar, comprimento, perfilDe, x, y, voltarDe, procurar, medir, ordemExata, ordemBoa, custoDaOrdem, dentro, ateLugar } };
  };
})(window.BH);
