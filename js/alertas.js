/* Gestão de alertas: lista ativa, reconhecimento, faixa de alarme e aviso sonoro */
(function () {
  'use strict';

  const Painel = window.Painel;
  const { el, icone, texto } = Painel.seg;
  const ind = Painel.ind;

  const ativos = new Map(); // código -> alerta
  let sequencia = 0;
  let somAtivo = true;
  let audio = null;

  const NOMES_EQUIP = Object.freeze({
    esteiraEntrada: 'M1 · Esteira de entrada', sensor: 'S1 · Sensor de presença',
    manipulador: 'R1 · Manipulador', garra: 'G1 · Garra a vácuo',
    esteiraSaida: 'M2 · Saída de paletes', clp: 'CLP · Controlador'
  });

  // Aviso sonoro curto para falha crítica
  function bipar() {
    if (!somAtivo) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22].forEach((atraso) => {
        const osc = audio.createOscillator();
        const ganho = audio.createGain();
        osc.type = 'square';
        osc.frequency.value = 880;
        ganho.gain.setValueAtTime(0.0001, audio.currentTime + atraso);
        ganho.gain.exponentialRampToValueAtTime(0.08, audio.currentTime + atraso + 0.02);
        ganho.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + atraso + 0.16);
        osc.connect(ganho).connect(audio.destination);
        osc.start(audio.currentTime + atraso);
        osc.stop(audio.currentTime + atraso + 0.18);
      });
    } catch { /* navegador sem áudio */ }
  }

  // Recebe eventos do simulador
  function processar(evento) {
    if (evento.tipo === 'alarme') {
      if (ativos.has(evento.codigo)) return;
      sequencia += 1;
      ativos.set(evento.codigo, {
        id: sequencia,
        codigo: evento.codigo,
        severidade: evento.severidade === 'critica' ? 'critica' : 'atencao',
        titulo: texto(evento.titulo, 80),
        causa: texto(evento.causa, 160),
        acao: texto(evento.acao, 160),
        equipamento: NOMES_EQUIP[evento.equipamento] || '',
        inicio: evento.hora,
        reconhecido: false,
        reconhecidoPor: '',
        reconhecidoEm: null
      });
      if (evento.severidade === 'critica') bipar();
    } else if (evento.tipo === 'reconhecido') {
      const a = ativos.get(evento.codigo);
      if (a) {
        a.reconhecido = true;
        a.reconhecidoPor = texto(evento.responsavel, 40);
        a.reconhecidoEm = evento.hora;
      }
    } else if (evento.tipo === 'normalizado') {
      ativos.delete(evento.codigo);
    }
  }

  // Ordena: críticos não reconhecidos primeiro, depois mais recentes
  function ordenados() {
    const peso = (a) => (a.severidade === 'critica' ? 0 : 2) + (a.reconhecido ? 1 : 0);
    return [...ativos.values()].sort((a, b) => peso(a) - peso(b) || b.id - a.id);
  }

  // Desenha a lista de alertas
  function renderizar(lista, vazio, contador, aoReconhecer) {
    const itens = ordenados();
    contador.textContent = String(itens.length);
    contador.dataset.nivel = itens.some((a) => a.severidade === 'critica') ? 'critica'
      : itens.length ? 'atencao' : 'nenhum';
    vazio.hidden = itens.length > 0;
    lista.replaceChildren();

    for (const a of itens) {
      const critico = a.severidade === 'critica';
      const tempo = el('span', { classe: 'alerta-tempo mono', attrs: { 'data-inicio': a.inicio.getTime() } });
      tempo.textContent = ind.duracao(Date.now() - a.inicio.getTime());

      const rodape = el('div', { classe: 'alerta-rodape' });
      if (critico && !a.reconhecido) {
        const botao = el('button', { classe: 'btn btn-perigo btn-p', attrs: { type: 'button' } },
          [icone('check'), el('span', { texto: 'Reconhecer' })]);
        botao.addEventListener('click', () => aoReconhecer(a.codigo));
        rodape.append(botao);
      } else if (a.reconhecido) {
        rodape.append(el('span', { classe: 'alerta-reconhecido' }, [
          icone('wrench'),
          el('span', { texto: `Reconhecido por ${a.reconhecidoPor} às ${ind.hora(a.reconhecidoEm)} · em correção` })
        ]));
      } else {
        rodape.append(el('span', { classe: 'alerta-auto' }, [icone('rotate-ccw'), el('span', { texto: 'Retorno automático' })]));
      }

      lista.append(el('li', {
        classe: `alerta ${a.severidade}${a.reconhecido ? ' reconhecido' : ''}`,
        attrs: { role: 'listitem' }
      }, [
        el('div', { classe: 'alerta-icone' }, [icone(critico ? 'octagon-x' : 'triangle-alert')]),
        el('div', { classe: 'alerta-corpo' }, [
          el('div', { classe: 'alerta-topo' }, [
            el('span', { classe: 'alerta-sev', texto: critico ? 'Falha crítica' : 'Atenção' }),
            el('span', { classe: 'alerta-cod mono', texto: a.codigo }),
            tempo
          ]),
          el('strong', { classe: 'alerta-titulo', texto: a.titulo }),
          el('p', { classe: 'alerta-causa', texto: a.causa }),
          el('p', { classe: 'alerta-acao' }, [icone('wrench'), el('span', { texto: a.acao })]),
          a.equipamento ? el('span', { classe: 'alerta-equip', texto: a.equipamento }) : null,
          rodape
        ])
      ]));
    }
  }

  // Primeiro alerta crítico não reconhecido (para a faixa do topo)
  function criticoPendente() {
    return ordenados().find((a) => a.severidade === 'critica' && !a.reconhecido) || null;
  }

  function limpar() {
    ativos.clear();
  }

  Painel.alertas = Object.freeze({
    processar, renderizar, criticoPendente, limpar,
    definirSom(ativo) { somAtivo = Boolean(ativo); },
    somAtivo: () => somAtivo,
    destravarAudio() {
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume();
      } catch { /* sem áudio */ }
    }
  });
})();
