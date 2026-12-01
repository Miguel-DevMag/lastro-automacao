/* Simulador da célula de paletização (fonte de dados fictícia)
   Mesma interface que uma futura fonte real: on('leitura'), on('evento') e comandos. */
(function () {
  'use strict';

  const Painel = window.Painel;
  const C = Painel.config;

  const E = Object.freeze({
    AGUARDANDO: 'AGUARDANDO', OPERANDO: 'OPERANDO', PARADO: 'PARADO', FALHA: 'FALHA', CONCLUIDO: 'CONCLUIDO'
  });

  // Transições permitidas (impede estados inválidos)
  const TRANSICOES = Object.freeze({
    AGUARDANDO: ['OPERANDO'],
    OPERANDO: ['PARADO', 'FALHA', 'CONCLUIDO'],
    PARADO: ['OPERANDO', 'FALHA', 'AGUARDANDO'],
    FALHA: ['OPERANDO'],
    CONCLUIDO: ['AGUARDANDO']
  });

  // Catálogo de falhas (exigem reconhecimento)
  const FALHAS = Object.freeze([
    { codigo: 'F01', titulo: 'Sensor de presença obstruído', equipamento: 'sensor',
      causa: 'Sensor S1 sem leitura válida há mais de 3 s.', acao: 'Limpar a lente e verificar o alinhamento do sensor S1.' },
    { codigo: 'F02', titulo: 'Perda de vácuo na garra', equipamento: 'garra',
      causa: 'Vácuo abaixo do mínimo (-40 kPa) durante o transporte.', acao: 'Inspecionar ventosas e mangueira de vácuo da garra G1.' },
    { codigo: 'F03', titulo: 'Erro de posição no eixo Z', equipamento: 'manipulador',
      causa: 'Diferença entre posição comandada e real acima de 2 mm.', acao: 'Referenciar o eixo Z e verificar o encoder do manipulador R1.' },
    { codigo: 'F04', titulo: 'Esteira de entrada travada', equipamento: 'esteiraEntrada',
      causa: 'Sobrecorrente no motor M1 da esteira de entrada.', acao: 'Remover a obstrução e rearmar o disjuntor do motor M1.' },
    { codigo: 'F05', titulo: 'Emergência acionada', equipamento: 'clp',
      causa: 'Botoeira de emergência pressionada na célula.', acao: 'Verificar a área, liberar a botoeira e rearmar o sistema.' }
  ].map(Object.freeze));

  // Catálogo de paradas (resolvem sozinhas)
  const PARADAS = Object.freeze([
    { codigo: 'P01', titulo: 'Aguardando caixa na entrada', equipamento: 'esteiraEntrada', duracao: [3000, 7000],
      causa: 'Nenhuma caixa no ponto de coleta da esteira.', acao: 'Verificar o abastecimento da linha anterior.' },
    { codigo: 'P02', titulo: 'Saída de palete ocupada', equipamento: 'esteiraSaida', duracao: [4000, 8000],
      causa: 'Posição de saída aguardando retirada do palete anterior.', acao: 'Solicitar a retirada do palete na saída.' }
  ].map(Object.freeze));

  const sortear = (min, max) => min + Math.random() * (max - min);
  const copiar = (o) => (o ? JSON.parse(JSON.stringify(o)) : null);

  // Estado interno (não é exposto diretamente)
  let s = null;
  let ouvintes = { leitura: [], evento: [] };
  let timer = null;
  let ultimoReal = 0;
  let ultimoEnvio = 0;
  let semComunicacaoAte = 0;
  let filaEventos = [];      // eventos retidos durante perda de comunicação

  function estadoInicial(lote) {
    return {
      estado: E.AGUARDANDO,
      estadoDesde: 0,
      tempo: 0,            // relógio do processo (ms)
      tempoAtivo: 0,       // tempo desde o início do lote
      tempoOperando: 0,    // tempo em operação
      lote: { ...lote },
      paleteAtual: 1,
      caixasNoPalete: 0,
      paletizadas: 0,
      ciclo: 0,            // progresso do ciclo atual (0 a 1)
      colocacoes: [],      // instantes das últimas colocações
      falha: null,
      falhaReconhecida: false,
      parada: null,
      retomarEm: null,
      proximaOcorrenciaPermitida: C.intervaloMinOcorrenciaMs,
      velocidade: 1,
      automaticas: true,
      contadores: s ? s.contadores : { falhas: 0, paradas: 0, paletes: 0, lotes: 0 }
    };
  }

  const porPalete = () => s.lote.colunas * s.lote.linhas * s.lote.camadas;
  const previstas = () => porPalete() * s.lote.paletes;

  function emitirEvento(evento) {
    const completo = { hora: new Date(), ...evento };
    if (Date.now() < semComunicacaoAte) { filaEventos.push(completo); return; } // entrega depois
    ouvintes.evento.forEach((fn) => fn(completo));
  }

  // Muda de estado somente se a transição for permitida
  function transitar(novo, motivo) {
    if (!TRANSICOES[s.estado].includes(novo)) {
      console.warn(`Transição bloqueada: ${s.estado} → ${novo}`);
      return false;
    }
    s.estado = novo;
    s.estadoDesde = s.tempo;
    s.motivo = motivo || '';
    return true;
  }

  // ---------- Ciclo de produção ----------
  function colocarCaixa() {
    if (s.caixasNoPalete >= porPalete() || s.paletizadas >= previstas()) return; // proteção extra
    s.caixasNoPalete += 1;
    s.paletizadas += 1;
    s.colocacoes.push(s.tempo);
    s.colocacoes = s.colocacoes.filter((t) => s.tempo - t <= 60000);

    if (s.caixasNoPalete === porPalete()) {
      s.contadores.paletes += 1;
      emitirEvento({ tipo: 'info', titulo: `Palete ${s.paleteAtual} de ${s.lote.paletes} concluído`, icone: 'package-check' });

      if (s.paletizadas >= previstas()) {
        transitar(E.CONCLUIDO, 'Todas as caixas do lote foram paletizadas');
        s.contadores.lotes += 1;
        emitirEvento({ tipo: 'normal', titulo: `Lote ${s.lote.id} concluído`, icone: 'circle-check' });
      } else {
        s.parada = { codigo: 'TROCA', titulo: 'Troca de palete', alerta: false,
          causa: 'Palete completo sendo retirado.', acao: 'Aguarde: retorno automático.' };
        s.retomarEm = s.tempo + C.trocaPaleteMs;
        transitar(E.PARADO, 'Troca de palete');
      }
    }
  }

  function iniciarParada(modelo) {
    const duracao = sortear(modelo.duracao[0], modelo.duracao[1]);
    s.parada = { ...modelo, alerta: true };
    s.retomarEm = s.tempo + duracao;
    s.contadores.paradas += 1;
    transitar(E.PARADO, modelo.titulo);
    emitirEvento({ tipo: 'alarme', severidade: 'atencao', ...s.parada });
  }

  function iniciarFalha(modelo) {
    s.falha = { ...modelo };
    s.falhaReconhecida = false;
    s.retomarEm = null;
    s.contadores.falhas += 1;
    transitar(E.FALHA, modelo.titulo);
    emitirEvento({ tipo: 'alarme', severidade: 'critica', ...modelo });
  }

  function encerrarParada() {
    const parada = s.parada;
    s.parada = null;
    s.retomarEm = null;
    if (parada && parada.codigo === 'TROCA') {
      s.paleteAtual += 1;
      s.caixasNoPalete = 0;
      emitirEvento({ tipo: 'info', titulo: `Palete ${s.paleteAtual} de ${s.lote.paletes} posicionado`, icone: 'layers' });
    } else if (parada && parada.alerta) {
      emitirEvento({ tipo: 'normalizado', codigo: parada.codigo, titulo: `${parada.titulo}: normalizado` });
    }
    s.proximaOcorrenciaPermitida = s.tempo + C.intervaloMinOcorrenciaMs;
    transitar(E.OPERANDO, 'Retorno à operação');
  }

  function encerrarFalha(responsavel) {
    const falha = s.falha;
    s.falha = null;
    s.falhaReconhecida = false;
    s.retomarEm = null;
    s.proximaOcorrenciaPermitida = s.tempo + C.intervaloMinOcorrenciaMs;
    transitar(E.OPERANDO, 'Retorno à operação');
    emitirEvento({ tipo: 'normalizado', codigo: falha.codigo, titulo: `${falha.titulo}: corrigida`, responsavel });
  }

  // Sorteia paradas e falhas proporcionalmente ao tempo
  function sortearOcorrencia(dt) {
    if (!s.automaticas || s.tempo < s.proximaOcorrenciaPermitida || s.caixasNoPalete < 2) return;
    const fator = dt / C.cicloMs;
    const r = Math.random();
    if (r < C.probFalha * fator) {
      iniciarFalha(FALHAS[Math.floor(Math.random() * FALHAS.length)]);
    } else if (r < (C.probFalha + C.probParada) * fator) {
      iniciarParada(PARADAS[Math.floor(Math.random() * PARADAS.length)]);
    }
  }

  // ---------- Equipamentos (valores simulados coerentes com o estado) ----------
  function equipamentos() {
    const op = s.estado === E.OPERANDO;
    const codFalha = s.falha ? s.falha.codigo : null;
    const codParada = s.parada ? s.parada.codigo : null;
    const fase = s.ciclo;
    const i = Math.min(s.caixasNoPalete, porPalete() - 1);
    const porCamada = s.lote.colunas * s.lote.linhas;
    const alvo = { c: i % s.lote.colunas, r: Math.floor((i % porCamada) / s.lote.colunas), k: Math.floor(i / porCamada) };
    const segurando = op && fase > 0.3 && fase < 0.85;

    const parado = (txt) => ({ status: 'parado', texto: txt });
    const lista = [];

    lista.push({ id: 'esteiraEntrada', tag: 'M1', nome: 'Esteira de entrada',
      ...(codFalha === 'F04' ? { status: 'falha', texto: 'Travada' }
        : codParada === 'P01' ? { status: 'atencao', texto: 'Sem caixa' }
        : op ? { status: 'ok', texto: 'Em movimento' } : parado('Parada')),
      detalhe: op ? '0,35 m/s' : '0,00 m/s' });

    lista.push({ id: 'sensor', tag: 'S1', nome: 'Sensor de presença',
      ...(codFalha === 'F01' ? { status: 'falha', texto: 'Obstruído' }
        : op ? { status: 'ok', texto: fase < 0.3 ? 'Caixa detectada' : 'Livre' } : { status: 'ocioso', texto: 'Livre' }),
      detalhe: 'Óptico difuso' });

    const x = Math.round(alvo.c * 400 + 200);
    const y = Math.round(alvo.r * 300 + 150);
    const z = Math.round(alvo.k * 250 + 250 + (op ? (1 - Math.abs(fase - 0.6) * 2) * 120 : 300));
    lista.push({ id: 'manipulador', tag: 'R1', nome: 'Manipulador cartesiano',
      ...(codFalha === 'F03' ? { status: 'falha', texto: 'Erro eixo Z' }
        : op ? { status: 'ok', texto: 'Posicionando' } : parado('Em repouso')),
      detalhe: `X ${x} · Y ${y} · Z ${z} mm` });

    lista.push({ id: 'garra', tag: 'G1', nome: 'Garra a vácuo',
      ...(codFalha === 'F02' ? { status: 'falha', texto: 'Sem vácuo' }
        : segurando ? { status: 'ok', texto: 'Segurando caixa' } : { status: op ? 'ok' : 'ocioso', texto: 'Liberada' }),
      detalhe: codFalha === 'F02' ? '-12 kPa' : segurando ? '-62 kPa' : '0 kPa' });

    lista.push({ id: 'esteiraSaida', tag: 'M2', nome: 'Saída de paletes',
      ...(codParada === 'P02' ? { status: 'atencao', texto: 'Ocupada' }
        : codParada === 'TROCA' ? { status: 'ok', texto: 'Transportando' }
        : { status: 'ocioso', texto: 'Livre' }),
      detalhe: `${s.contadores.paletes} palete(s) no turno` });

    lista.push({ id: 'clp', tag: 'CLP', nome: 'Controlador (CLP)',
      ...(codFalha === 'F05' ? { status: 'falha', texto: 'Emergência' }
        : { status: 'ok', texto: s.estado === E.AGUARDANDO ? 'Stop' : 'Run' }),
      detalhe: 'Ciclo de varredura 8 ms' });

    return lista;
  }

  // ---------- Leitura (cópia; a interface não altera o estado interno) ----------
  function montarLeitura() {
    return {
      versao: 1,
      ts: Date.now(),
      tempo: s.tempo,
      estado: s.estado,
      motivo: s.motivo || '',
      estadoDesde: s.estadoDesde,
      lote: copiar(s.lote),
      porPalete: porPalete(),
      previstas: previstas(),
      paletizadas: s.paletizadas,
      paleteAtual: s.paleteAtual,
      caixasNoPalete: s.caixasNoPalete,
      ciclo: s.estado === E.OPERANDO ? s.ciclo : 0,
      falha: copiar(s.falha),
      falhaReconhecida: s.falhaReconhecida,
      parada: copiar(s.parada),
      tempoAtivo: s.tempoAtivo,
      tempoOperando: s.tempoOperando,
      colocacoes: s.colocacoes.slice(),
      contadores: copiar(s.contadores),
      equipamentos: equipamentos(),
      velocidade: s.velocidade,
      automaticas: s.automaticas
    };
  }

  function enviarLeitura() {
    ultimoEnvio = performance.now();
    if (Date.now() < semComunicacaoAte) return; // simula perda de comunicação
    if (filaEventos.length) {
      const fila = filaEventos;
      filaEventos = [];
      fila.forEach((ev) => ouvintes.evento.forEach((fn) => fn(ev)));
    }
    const leitura = montarLeitura();
    ouvintes.leitura.forEach((fn) => fn(leitura));
  }

  // ---------- Laço principal ----------
  function tick() {
    const agora = performance.now();
    const dtReal = Math.min(agora - ultimoReal, 1000);
    ultimoReal = agora;
    const dt = dtReal * s.velocidade;
    s.tempo += dt;

    const estadoAntes = s.estado;
    const caixasAntes = s.paletizadas;

    if (s.estado !== E.AGUARDANDO && s.estado !== E.CONCLUIDO) s.tempoAtivo += dt;

    if (s.estado === E.OPERANDO) {
      s.tempoOperando += dt;
      s.ciclo += dt / C.cicloMs;
      if (s.ciclo >= 1) {
        s.ciclo = 0;
        colocarCaixa();
      } else {
        sortearOcorrencia(dt);
      }
    } else if (s.estado === E.PARADO && s.retomarEm !== null && s.tempo >= s.retomarEm) {
      encerrarParada();
    } else if (s.estado === E.FALHA && s.falhaReconhecida && s.retomarEm !== null && s.tempo >= s.retomarEm) {
      encerrarFalha('Manutenção');
    }

    // Envia na hora em mudanças importantes; senão, no intervalo do heartbeat
    const mudou = s.estado !== estadoAntes || s.paletizadas !== caixasAntes;
    if (mudou || agora - ultimoEnvio >= C.heartbeatMs) enviarLeitura();
  }

  // ---------- Comandos (com responsável para auditoria) ----------
  const ok = (msg) => ({ ok: true, msg });
  const erro = (msg) => ({ ok: false, msg });

  const api = {
    on(tipo, fn) {
      if (ouvintes[tipo] && typeof fn === 'function') ouvintes[tipo].push(fn);
    },

    ligar() {
      if (timer) return;
      if (!s) s = estadoInicial(C.lotePadrao);
      ultimoReal = performance.now();
      timer = setInterval(tick, C.tickMs);
      enviarLeitura();
    },

    leitura() {
      return s ? montarLeitura() : null;
    },

    iniciarLote(responsavel) {
      if (s.estado !== E.AGUARDANDO) return erro('O lote atual ainda não foi encerrado.');
      s.tempoAtivo = 0;
      s.tempoOperando = 0;
      s.proximaOcorrenciaPermitida = s.tempo + C.intervaloMinOcorrenciaMs;
      transitar(E.OPERANDO, 'Lote iniciado');
      emitirEvento({ tipo: 'acao', titulo: `Lote ${s.lote.id} iniciado (${previstas()} caixas)`, icone: 'play', responsavel });
      enviarLeitura();
      return ok(`Lote ${s.lote.id} iniciado.`);
    },

    configurarLote(lote, responsavel) {
      if (s.estado === E.OPERANDO || s.estado === E.FALHA) {
        return erro('Pause a célula ou resolva a falha antes de trocar o lote.');
      }
      if (s.estado === E.PARADO) {
        s.parada = null;
        s.retomarEm = null;
        transitar(E.AGUARDANDO, 'Novo lote configurado');
      } else if (s.estado === E.CONCLUIDO) {
        transitar(E.AGUARDANDO, 'Novo lote configurado');
      }
      const { velocidade, automaticas, tempo } = s;
      s = { ...estadoInicial(lote), velocidade, automaticas, tempo, estadoDesde: tempo };
      emitirEvento({ tipo: 'acao', titulo: `Lote ${lote.id} configurado`, icone: 'list-checks', responsavel });
      enviarLeitura();
      return ok(`Lote ${lote.id} configurado.`);
    },

    pausar(responsavel) {
      if (s.estado !== E.OPERANDO) return erro('A célula não está em operação.');
      s.parada = { codigo: 'PAUSA', titulo: 'Pausa solicitada', alerta: true, equipamento: 'clp',
        causa: 'Pausa manual solicitada pelo supervisor.', acao: 'Aguardar a liberação do supervisor.' };
      s.retomarEm = null;
      transitar(E.PARADO, 'Pausa solicitada pelo supervisor');
      emitirEvento({ tipo: 'alarme', severidade: 'atencao', ...s.parada });
      emitirEvento({ tipo: 'acao', titulo: 'Célula pausada', icone: 'pause', responsavel });
      enviarLeitura();
      return ok('Célula pausada.');
    },

    retomar(responsavel) {
      if (s.estado !== E.PARADO || !s.parada || s.parada.codigo !== 'PAUSA') return erro('Não há pausa manual ativa.');
      emitirEvento({ tipo: 'acao', titulo: 'Operação retomada', icone: 'play', responsavel });
      encerrarParada();
      enviarLeitura();
      return ok('Operação retomada.');
    },

    reconhecer(codigo, responsavel) {
      if (s.estado !== E.FALHA || !s.falha || s.falha.codigo !== codigo) return erro('Falha não encontrada.');
      if (s.falhaReconhecida) return erro('Falha já reconhecida.');
      s.falhaReconhecida = true;
      s.retomarEm = s.tempo + C.correcaoFalhaMs;
      s.motivo = 'Em correção pela manutenção';
      emitirEvento({ tipo: 'reconhecido', codigo, titulo: `${s.falha.titulo}: reconhecida`, icone: 'check', responsavel });
      enviarLeitura();
      return ok('Falha reconhecida. Manutenção acionada.');
    },

    // Comandos de demonstração
    forcarFalha(codigo, responsavel) {
      const modelo = FALHAS.find((f) => f.codigo === codigo);
      if (!modelo) return erro('Falha desconhecida.');
      if (s.estado !== E.OPERANDO && s.estado !== E.PARADO) return erro('Só é possível gerar falha com o lote em andamento.');
      if (s.estado === E.PARADO) {
        if (s.parada && s.parada.codigo === 'TROCA') return erro('Aguarde o fim da troca de palete.');
        if (s.parada && s.parada.alerta) emitirEvento({ tipo: 'normalizado', codigo: s.parada.codigo, titulo: `${s.parada.titulo}: encerrada` });
        s.parada = null;
      }
      emitirEvento({ tipo: 'acao', titulo: `Simulação: falha ${codigo} gerada`, icone: 'zap', responsavel });
      iniciarFalha(modelo);
      enviarLeitura();
      return ok('Falha simulada gerada.');
    },

    forcarParada(responsavel) {
      if (s.estado !== E.OPERANDO) return erro('A célula precisa estar em operação.');
      emitirEvento({ tipo: 'acao', titulo: 'Simulação: parada gerada', icone: 'zap', responsavel });
      iniciarParada(PARADAS[Math.floor(Math.random() * PARADAS.length)]);
      enviarLeitura();
      return ok('Parada simulada gerada.');
    },

    resolverFalha(responsavel) {
      if (s.estado !== E.FALHA) return erro('Não há falha ativa.');
      if (!s.falhaReconhecida) {
        emitirEvento({ tipo: 'reconhecido', codigo: s.falha.codigo, titulo: `${s.falha.titulo}: reconhecida`, icone: 'check', responsavel });
      }
      encerrarFalha(responsavel);
      enviarLeitura();
      return ok('Falha resolvida.');
    },

    definirVelocidade(v) {
      if (![1, 2, 4].includes(v)) return erro('Velocidade inválida.');
      s.velocidade = v;
      enviarLeitura();
      return ok(`Velocidade ${v}x.`);
    },

    definirAutomaticas(ativo) {
      s.automaticas = Boolean(ativo);
      enviarLeitura();
      return ok(ativo ? 'Ocorrências automáticas ligadas.' : 'Ocorrências automáticas desligadas.');
    },

    perderComunicacao(ms, responsavel) {
      emitirEvento({ tipo: 'acao', titulo: 'Simulação: perda de comunicação', icone: 'wifi-off', responsavel });
      semComunicacaoAte = Date.now() + Math.min(Math.max(ms, 1000), 30000);
      return ok('Comunicação interrompida temporariamente.');
    }
  };

  Painel.FALHAS = FALHAS;
  Painel.ESTADOS = E;
  Painel.simulador = Object.freeze(api);
})();
