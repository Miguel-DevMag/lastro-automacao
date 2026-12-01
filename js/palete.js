/* Representação do palete: vista isométrica (SVG) e mapa da camada (vista de cima) */
(function () {
  'use strict';

  const Painel = window.Painel;
  const { el, svg } = Painel.seg;

  // Projeção isométrica
  const COS = Math.cos(Math.PI / 6);
  const SEN = Math.sin(Math.PI / 6);
  const ESC = 56;      // pixels por unidade
  const ALT = 0.72;    // altura da caixa (unidade = largura de uma posição)
  const BASE = 0.32;   // altura do palete de madeira
  const FOLGA = 0.045; // espaço entre caixas

  const proj = (x, y, z) => [(x - y) * COS * ESC, ((x + y) * SEN - z) * ESC];
  const pontos = (lista) => lista.map((p) => proj(...p).map((n) => n.toFixed(1)).join(',')).join(' ');
  const poligono = (lista, classe) => svg('polygon', { points: pontos(lista), class: classe });

  function linha(a, b, classe) {
    const [x1, y1] = proj(...a);
    const [x2, y2] = proj(...b);
    return svg('line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), class: classe });
  }

  // Bloco com três faces visíveis (topo, esquerda, direita)
  function bloco(x0, y0, z0, x1, y1, z1, prefixo) {
    const g = svg('g');
    g.append(
      poligono([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], `${prefixo}-topo`),
      poligono([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], `${prefixo}-esq`),
      poligono([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], `${prefixo}-dir`)
    );
    return g;
  }

  // Posição (coluna, linha, camada) a partir do índice da caixa
  function posicao(indice, lote) {
    const porCamada = lote.colunas * lote.linhas;
    const k = Math.floor(indice / porCamada);
    const resto = indice % porCamada;
    return { c: resto % lote.colunas, r: Math.floor(resto / lote.colunas), k };
  }

  // Palete de madeira com vãos para o garfo da empilhadeira
  function paleteMadeira(C, R) {
    const g = svg('g', { class: 'madeira' });
    g.append(bloco(0, 0, -BASE, C, R, 0, 'mad'));
    const zA = -BASE + 0.05;
    const zB = -BASE * 0.42;
    for (const [a, b] of [[0.14, 0.42], [0.58, 0.86]]) {
      g.append(poligono([[C * a, R, zA], [C * b, R, zA], [C * b, R, zB], [C * a, R, zB]], 'mad-vao'));
      g.append(poligono([[C, R * a, zA], [C, R * b, zA], [C, R * b, zB], [C, R * a, zB]], 'mad-vao'));
    }
    for (let i = 1; i < 6; i += 1) g.append(linha([(C * i) / 6, 0, 0], [(C * i) / 6, R, 0], 'mad-tabua'));
    return g;
  }

  // Envelope tracejado com a altura final planejada
  function envelope(C, R, L) {
    const g = svg('g', { class: 'envelope' });
    const H = L * ALT;
    const cantos = [[0, 0], [C, 0], [C, R], [0, R]];
    cantos.forEach(([x, y], i) => {
      const [nx, ny] = cantos[(i + 1) % 4];
      g.append(linha([x, y, H], [nx, ny, H], 'env-linha'));
      g.append(linha([x, y, 0], [x, y, H], 'env-linha'));
    });
    return g;
  }

  let ultimaChave = '';
  let ultimoPalete = 0;
  let ultimaQtd = 0;

  // Desenha a vista isométrica
  function renderizarIso(alvo, l) {
    const { colunas: C, linhas: R, camadas: L } = l.lote;
    const emTroca = l.parada && l.parada.codigo === 'TROCA';
    const completo = l.caixasNoPalete >= l.porPalete;
    const chave = [l.paleteAtual, l.caixasNoPalete, l.estado, C, R, L, emTroca].join('|');
    if (chave === ultimaChave) return;
    ultimaChave = chave;

    const caiu = l.paleteAtual === ultimoPalete && l.caixasNoPalete === ultimaQtd + 1;
    ultimoPalete = l.paleteAtual;
    ultimaQtd = l.caixasNoPalete;

    // Área do desenho
    const minX = -R * COS * ESC - 24;
    const maxX = C * COS * ESC + 54;
    const minY = -L * ALT * ESC - 30;
    const maxY = ((C + R) * SEN + BASE) * ESC + 26;
    alvo.setAttribute('viewBox', `${minX.toFixed(0)} ${minY.toFixed(0)} ${(maxX - minX).toFixed(0)} ${(maxY - minY).toFixed(0)}`);
    alvo.replaceChildren();

    // Sombra no piso
    alvo.append(poligono([[-0.25, -0.1, -BASE], [C + 0.35, -0.1, -BASE], [C + 0.35, R + 0.35, -BASE], [-0.25, R + 0.35, -BASE]], 'sombra-piso'));
    alvo.append(paleteMadeira(C, R));
    alvo.append(envelope(C, R, L));

    // Lista de itens (caixas + próxima posição) em ordem de profundidade
    const itens = [];
    for (let i = 0; i < l.caixasNoPalete; i += 1) itens.push({ i, ...posicao(i, l.lote), tipo: 'caixa' });
    const mostrarProxima = !completo && (l.estado === 'OPERANDO' || l.estado === 'PARADO' || l.estado === 'FALHA');
    if (mostrarProxima) itens.push({ i: l.caixasNoPalete, ...posicao(l.caixasNoPalete, l.lote), tipo: 'proxima' });
    itens.sort((a, b) => a.k - b.k || (a.c + a.r) - (b.c + b.r) || a.c - b.c);

    for (const it of itens) {
      const x0 = it.c + FOLGA;
      const y0 = it.r + FOLGA;
      const x1 = it.c + 1 - FOLGA;
      const y1 = it.r + 1 - FOLGA;
      const z0 = it.k * ALT;
      const z1 = z0 + ALT - 0.03;

      if (it.tipo === 'proxima') {
        const g = bloco(x0, y0, z0, x1, y1, z1, 'prox');
        g.setAttribute('class', `proxima estado-${l.estado.toLowerCase()}`);
        alvo.append(g);
        continue;
      }

      const ultima = it.i === l.caixasNoPalete - 1;
      const g = bloco(x0, y0, z0, x1, y1, z1, 'cx');
      g.append(linha([x0, (y0 + y1) / 2, z1], [x1, (y0 + y1) / 2, z1], 'cx-fita'));
      let classe = 'caixa';
      if (ultima && !completo) classe += ' ultima';
      if (ultima && caiu) classe += ' caindo';
      g.setAttribute('class', classe);
      alvo.append(g);
    }

    // Rótulos das camadas
    for (let k = 0; k < L; k += 1) {
      const [tx, ty] = proj(C + 0.18, 0, k * ALT + ALT / 2);
      const t = svg('text', { x: (tx + 6).toFixed(1), y: (ty + 4).toFixed(1), class: 'rotulo-camada' });
      t.textContent = `C${k + 1}`;
      alvo.append(t);
    }

    alvo.setAttribute('aria-label',
      `Palete ${l.paleteAtual} de ${l.lote.paletes}: ${l.caixasNoPalete} de ${l.porPalete} caixas posicionadas.`);
  }

  // Desenha o mapa da camada selecionada (vista de cima)
  function renderizarMapa(abas, grade, resumo, l, camadaSel) {
    const { colunas: C, linhas: R, camadas: L } = l.lote;
    const porCamada = C * R;
    const atual = Math.min(Math.floor(l.caixasNoPalete / porCamada), L - 1);

    abas.replaceChildren();
    for (let k = 0; k < L; k += 1) {
      const ocupadas = Math.max(0, Math.min(porCamada, l.caixasNoPalete - k * porCamada));
      const pct = Math.round((ocupadas / porCamada) * 100);
      const botao = el('button', {
        classe: 'aba' + (k === camadaSel ? ' ativa' : '') + (k === atual ? ' atual' : ''),
        attrs: { type: 'button', role: 'tab', 'aria-selected': k === camadaSel, 'data-camada': k,
          'aria-label': `Camada ${k + 1}: ${pct}% preenchida` }
      }, [
        el('span', { classe: 'aba-nome', texto: `C${k + 1}` }),
        el('span', { classe: 'aba-barra' }, [el('span', { classe: 'aba-preench' })])
      ]);
      botao.querySelector('.aba-preench').style.setProperty('--p', pct + '%');
      abas.append(botao);
    }

    grade.replaceChildren();
    grade.style.setProperty('--colunas', C);
    grade.style.setProperty('--linhas', R);
    const ocupadasSel = Math.max(0, Math.min(porCamada, l.caixasNoPalete - camadaSel * porCamada));
    for (let r = 0; r < R; r += 1) {
      for (let c = 0; c < C; c += 1) {
        const indice = camadaSel * porCamada + r * C + c;
        let estado = 'vazia';
        let rotulo = 'vazia';
        if (indice < l.caixasNoPalete) { estado = 'ocupada'; rotulo = 'ocupada'; }
        if (indice === l.caixasNoPalete - 1) { estado = 'ocupada ultima'; rotulo = 'última posicionada'; }
        if (indice === l.caixasNoPalete && l.caixasNoPalete < l.porPalete && l.estado !== 'CONCLUIDO') {
          estado = `proxima estado-${l.estado.toLowerCase()}`;
          rotulo = 'próxima posição';
        }
        grade.append(el('div', {
          classe: 'celula ' + estado,
          attrs: { role: 'gridcell', 'aria-label': `Posição ${indice + 1}: ${rotulo}` }
        }, [el('span', { texto: indice + 1 })]));
      }
    }

    resumo.textContent = `Camada ${camadaSel + 1} de ${L} · ${ocupadasSel} de ${porCamada} posições ocupadas`;
    return atual;
  }

  // Força redesenho (ex.: novo lote)
  function reiniciar() {
    ultimaChave = '';
    ultimoPalete = 0;
    ultimaQtd = 0;
  }

  Painel.palete = Object.freeze({ renderizarIso, renderizarMapa, reiniciar });
})();
