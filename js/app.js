/* Aplicação: liga a fonte de dados à interface e trata as ações do usuário */
(function () {
  'use strict';

  const Painel = window.Painel;
  const C = Painel.config;
  const { el, icone, trocarIcone, texto, inteiro, REGRAS, armazenamento, celulaCsv, validarLeitura } = Painel.seg;
  const ind = Painel.ind;
  const fonte = Painel.simulador; // futura troca: fonte WebSocket/MQTT com a mesma interface

  const $ = (id) => document.getElementById(id);

  // ---------- Estado da interface ----------
  const ui = {
    usuario: null,         // { nome, perfil, turno }
    leitura: null,         // última leitura válida
    recebidaEm: 0,         // Date.now() da última leitura
    semComunicacao: false,
    camadaSel: 0,
    acompanharCamada: true,
    eventos: [],
    loteIniciadoUmaVez: false
  };

  // Aparência de cada estado
  const VISUAL = Object.freeze({
    AGUARDANDO: { titulo: 'Aguardando início', icone: 'hourglass' },
    OPERANDO: { titulo: 'Em operação', icone: 'activity' },
    PARADO: { titulo: 'Parado', icone: 'circle-pause' },
    FALHA: { titulo: 'Falha', icone: 'octagon-x' },
    CONCLUIDO: { titulo: 'Lote concluído', icone: 'circle-check' }
  });

  const ICONES_EQUIP = Object.freeze({
    esteiraEntrada: 'arrow-right-to-line', sensor: 'scan-line', manipulador: 'move-3d',
    garra: 'hand-grab', esteiraSaida: 'arrow-right-from-line', clp: 'cpu'
  });

  // ---------- Identidade (preenche nomes a partir da configuração) ----------
  function aplicarIdentidade() {
    document.querySelectorAll('[data-cfg]').forEach((no) => {
      const valor = C[no.dataset.cfg];
      if (typeof valor === 'string') no.textContent = valor;
    });
    document.title = `${C.sistema} · ${C.slogan}`;
  }

  // ---------- Avisos rápidos ----------
  function avisar(msg, tipo = 'info') {
    const icones = { info: 'info', ok: 'circle-check', erro: 'circle-alert' };
    const aviso = el('div', { classe: `aviso ${tipo}` }, [icone(icones[tipo] || 'info'), el('span', { texto: msg })]);
    $('avisos').append(aviso);
    setTimeout(() => aviso.classList.add('saindo'), 3200);
    setTimeout(() => aviso.remove(), 3600);
  }

  // Executa um comando e mostra o resultado
  function executar(resultado) {
    avisar(resultado.msg, resultado.ok ? 'ok' : 'erro');
    return resultado.ok;
  }

  // ---------- Confirmação ----------
  function confirmar(titulo, mensagem, textoBotao = 'Confirmar') {
    const dlg = $('dlgConfirmar');
    $('confirmarTitulo').textContent = titulo;
    $('confirmarTexto').textContent = mensagem;
    $('confirmarSim').textContent = textoBotao;
    return new Promise((resolver) => {
      const form = dlg.querySelector('form');
      const aoEnviar = (ev) => {
        ev.preventDefault();
        dlg.close();
        form.removeEventListener('submit', aoEnviar);
        dlg.removeEventListener('cancel', aoCancelar);
        resolver(ev.submitter && ev.submitter.value === 'sim');
      };
      const aoCancelar = () => {
        form.removeEventListener('submit', aoEnviar);
        dlg.removeEventListener('cancel', aoCancelar);
        resolver(false);
      };
      form.addEventListener('submit', aoEnviar);
      dlg.addEventListener('cancel', aoCancelar);
      dlg.showModal();
    });
  }

  // ---------- Histórico de eventos ----------
  const TIPOS_EVENTO = Object.freeze({
    alarme: { rotulo: 'Alarme', icone: 'triangle-alert' },
    normalizado: { rotulo: 'Normalizado', icone: 'circle-check' },
    reconhecido: { rotulo: 'Reconhecido', icone: 'check' },
    info: { rotulo: 'Produção', icone: 'package' },
    normal: { rotulo: 'Produção', icone: 'circle-check' },
    acao: { rotulo: 'Ação', icone: 'user' },
    sistema: { rotulo: 'Sistema', icone: 'info' }
  });

  function registrarEvento(evento) {
    const tipo = TIPOS_EVENTO[evento.tipo] ? evento.tipo : 'sistema';
    let classe = tipo;
    if (tipo === 'alarme') classe = evento.severidade === 'critica' ? 'critica' : 'atencao';
    ui.eventos.unshift({
      hora: evento.hora instanceof Date ? evento.hora : new Date(),
      tipo,
      classe,
      icone: evento.icone || TIPOS_EVENTO[tipo].icone,
      titulo: texto(evento.titulo, 120),
      responsavel: texto(evento.responsavel || (tipo === 'acao' ? '' : 'Sistema'), 40)
    });
    if (ui.eventos.length > C.maxEventos) ui.eventos.length = C.maxEventos;
    renderizarEventos();
  }

  function renderizarEventos() {
    const corpo = $('eventos');
    corpo.replaceChildren();
    for (const ev of ui.eventos.slice(0, 80)) {
      corpo.append(el('tr', { classe: `ev-${ev.classe}` }, [
        el('td', { classe: 'mono', texto: ind.hora(ev.hora) }),
        el('td', {}, [el('span', { classe: 'ev-desc' }, [icone(ev.icone), el('span', { texto: ev.titulo })])]),
        el('td', { classe: 'ev-resp', texto: ev.responsavel || '—' })
      ]));
    }
  }

  function exportarCsv() {
    if (!ui.eventos.length) { avisar('Não há eventos para exportar.', 'erro'); return; }
    const linhas = [['Data', 'Hora', 'Tipo', 'Evento', 'Responsável'].map(celulaCsv).join(';')];
    for (const ev of ui.eventos) {
      linhas.push([
        ev.hora.toLocaleDateString('pt-BR'), ind.hora(ev.hora), TIPOS_EVENTO[ev.tipo].rotulo, ev.titulo, ev.responsavel
      ].map(celulaCsv).join(';'));
    }
    const blob = new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { attrs: { href: url, download: `historico-paletizacao-${Date.now()}.csv` } });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    registrarEvento({ tipo: 'acao', titulo: 'Histórico exportado em CSV', icone: 'download', responsavel: ui.usuario?.nome });
  }

  // ---------- Comparação com a meta ----------
  function renderizarMeta(alvo, valor, meta, unidade) {
    alvo.replaceChildren();
    const textoMeta = `Meta ${ind.num1(meta)}${unidade}`;
    if (valor === null) {
      alvo.className = 'meta neutra';
      alvo.append(icone('flag'), el('span', { texto: textoMeta }));
      return;
    }
    const diferenca = valor - meta;
    const acima = diferenca >= 0;
    alvo.className = `meta ${acima ? 'acima' : 'abaixo'}`;
    alvo.append(
      icone(acima ? 'trending-up' : 'trending-down'),
      el('span', { texto: Math.abs(diferenca) < 0.05 ? `${textoMeta} · na meta`
        : `${textoMeta} · ${acima ? '+' : '−'}${ind.num1(Math.abs(diferenca))} ${acima ? 'acima' : 'abaixo'}` })
    );
  }

  // ---------- Renderização da leitura ----------
  function renderizarStatus(l) {
    const card = $('cardStatus');
    const visual = VISUAL[l.estado];
    card.dataset.estado = l.estado;
    trocarIcone($('statusIcone'), visual.icone);
    if ($('statusTitulo').textContent !== visual.titulo) $('statusTitulo').textContent = visual.titulo;

    let motivo = l.motivo || '—';
    if (l.estado === 'OPERANDO') {
      const porCamada = l.lote.colunas * l.lote.linhas;
      motivo = `Posicionando caixa ${l.caixasNoPalete + 1} de ${l.porPalete} · camada ${Math.floor(l.caixasNoPalete / porCamada) + 1}`;
    } else if (l.estado === 'FALHA' && l.falha) {
      motivo = `${l.falha.codigo} · ${l.falha.titulo} — ${l.falhaReconhecida ? 'em correção pela manutenção' : 'aguardando reconhecimento'}`;
    } else if (l.estado === 'PARADO' && l.parada) {
      motivo = l.parada.codigo === 'PAUSA' ? 'Pausa manual · aguardando liberação do supervisor'
        : `${l.parada.titulo} · retorno automático`;
    } else if (l.estado === 'AGUARDANDO') {
      motivo = `Lote ${l.lote.id} pronto · ${l.previstas} caixas previstas`;
    }
    $('statusMotivo').textContent = motivo;
    $('statusCiclo').style.setProperty('--p', (l.ciclo * 100).toFixed(1) + '%');
    $('statusVelocidade').hidden = l.velocidade === 1;
    $('statusVelocidade').textContent = `Simulação ${l.velocidade}x`;
  }

  function renderizarKpis(l) {
    const pct = ind.percentual(l.paletizadas, l.previstas);
    const ritmo = ind.ritmo(l.colocacoes, l.tempo, l.tempoAtivo);
    const restantes = l.previstas - l.paletizadas;
    const porCamada = l.lote.colunas * l.lote.linhas;
    const camada = Math.min(Math.floor(l.caixasNoPalete / porCamada) + 1, l.lote.camadas);
    const disp = ind.disponibilidade(l.tempoOperando, l.tempoAtivo);

    $('kpiPercentual').textContent = ind.num1(pct).replace(',0', '') + '%';
    $('anelValor').style.setProperty('--p', pct.toFixed(2));
    $('kpiPaletizadas').textContent = l.paletizadas;
    $('kpiPrevistas').textContent = l.previstas;
    $('kpiRestantes').textContent = restantes;
    $('kpiEta').textContent = l.estado === 'CONCLUIDO' ? 'concluído'
      : l.estado === 'OPERANDO' ? ind.duracao(ind.previsao(restantes, ritmo)) : '—';

    $('kpiNoPalete').textContent = l.caixasNoPalete;
    $('kpiPorPalete').textContent = l.porPalete;
    $('barraPalete').style.setProperty('--p', ind.percentual(l.caixasNoPalete, l.porPalete).toFixed(1) + '%');
    $('kpiPaleteNum').textContent = l.paleteAtual;
    $('kpiPaletes').textContent = l.lote.paletes;
    $('kpiCamada').textContent = camada;
    $('kpiCamadas').textContent = l.lote.camadas;

    $('kpiRitmo').textContent = ind.num1(ritmo);
    const ciclo = ind.cicloMedio(ritmo);
    $('kpiCiclo').textContent = ciclo === null ? '—' : ind.num1(ciclo) + ' s';
    $('kpiPaletesTurno').textContent = l.contadores.paletes;

    $('kpiDisp').textContent = ind.num1(disp);
    renderizarMeta($('metaRitmo'), ritmo, C.metas.ritmo, ' cx/min');
    renderizarMeta($('metaDisp'), disp, C.metas.disponibilidade, '%');
    $('kpiOperando').textContent = ind.duracao(l.tempoOperando);
    $('kpiAtivo').textContent = ind.duracao(l.tempoAtivo);
    $('kpiFalhas').textContent = `${l.contadores.falhas} ${l.contadores.falhas === 1 ? 'falha' : 'falhas'}`;
    $('kpiParadas').textContent = `${l.contadores.paradas} ${l.contadores.paradas === 1 ? 'parada' : 'paradas'}`;

    $('topoLote').textContent = l.lote.id;
    $('topoProduto').textContent = l.lote.produto;
  }

  function renderizarPalete(l) {
    Painel.palete.renderizarIso($('paleteSvg'), l);
    $('paleteTag').textContent = `Palete ${l.paleteAtual} de ${l.lote.paletes}`;

    const completo = l.caixasNoPalete >= l.porPalete;
    $('paleteCompleto').hidden = !completo;
    $('paleteCompletoSub').textContent = l.estado === 'CONCLUIDO' ? 'Lote finalizado' : 'Troca de palete em andamento';

    const atual = Math.min(Math.floor(l.caixasNoPalete / (l.lote.colunas * l.lote.linhas)), l.lote.camadas - 1);
    if (ui.acompanharCamada) ui.camadaSel = atual;
    ui.camadaSel = Math.min(ui.camadaSel, l.lote.camadas - 1);
    Painel.palete.renderizarMapa($('abasCamadas'), $('gradeCamada'), $('camadaResumo'), l, ui.camadaSel);
    $('btnAcompanhar').hidden = ui.acompanharCamada;
  }

  function renderizarEquipamentos(l) {
    const area = $('equipamentos');
    area.replaceChildren();
    for (const eq of l.equipamentos) {
      area.append(el('article', { classe: `equip st-${eq.status}` }, [
        el('div', { classe: 'equip-topo' }, [
          el('span', { classe: 'equip-icone' }, [icone(ICONES_EQUIP[eq.id] || 'cpu')]),
          el('span', { classe: 'equip-tag mono', texto: eq.tag })
        ]),
        el('strong', { classe: 'equip-nome', texto: eq.nome }),
        el('span', { classe: 'equip-status' }, [
          el('span', { classe: 'ponto' }),
          el('span', { texto: eq.status === 'falha' ? `Falha · ${eq.texto}` : eq.texto })
        ]),
        el('span', { classe: 'equip-detalhe mono', texto: eq.detalhe })
      ]));
    }
  }

  function renderizarAlertas() {
    Painel.alertas.renderizar($('listaAlertas'), $('alertasVazio'), $('alertasContador'), reconhecer);
    const pendente = Painel.alertas.criticoPendente();
    $('faixaAlarme').hidden = !pendente;
    document.body.classList.toggle('com-alarme', Boolean(pendente));
    if (pendente) {
      $('faixaTitulo').textContent = `${pendente.codigo} · ${pendente.titulo}`;
      $('faixaCausa').textContent = pendente.causa;
      $('faixaReconhecer').dataset.codigo = pendente.codigo;
    }
  }

  function renderizarControlesSimulacao(l) {
    $('simIniciar').disabled = l.estado !== 'AGUARDANDO';
    const pausado = l.estado === 'PARADO' && l.parada && l.parada.codigo === 'PAUSA';
    const btnPausar = $('simPausar');
    btnPausar.disabled = !(l.estado === 'OPERANDO' || pausado);
    trocarIcone(btnPausar.querySelector('svg'), pausado ? 'play' : 'pause');
    btnPausar.querySelector('span').textContent = pausado ? 'Retomar' : 'Pausar';
    $('simResolver').disabled = l.estado !== 'FALHA';
    $('simFalha').disabled = !(l.estado === 'OPERANDO' || l.estado === 'PARADO');
    $('simParada').disabled = l.estado !== 'OPERANDO';
    document.querySelectorAll('#simVelocidade button').forEach((b) => {
      b.setAttribute('aria-checked', String(Number(b.dataset.v) === l.velocidade));
    });
    $('simAutomaticas').checked = l.automaticas;
  }

  // Recebe leitura da fonte de dados
  function aoReceberLeitura(l) {
    if (!validarLeitura(l)) {
      registrarEvento({ tipo: 'sistema', titulo: 'Leitura inválida descartada', icone: 'circle-alert' });
      return;
    }
    if (ui.semComunicacao) {
      ui.semComunicacao = false;
      registrarEvento({ tipo: 'sistema', titulo: 'Comunicação restabelecida', icone: 'wifi' });
    }
    ui.leitura = l;
    ui.recebidaEm = Date.now();
    atualizarConexao();

    renderizarStatus(l);
    renderizarKpis(l);
    renderizarPalete(l);
    renderizarEquipamentos(l);
    renderizarControlesSimulacao(l);
  }

  function aoReceberEvento(evento) {
    Painel.alertas.processar(evento);
    registrarEvento(evento);
    renderizarAlertas();
  }

  // ---------- Watchdog de comunicação ----------
  function atualizarConexao() {
    const conexao = $('conexao');
    conexao.dataset.estado = ui.semComunicacao ? 'perdida' : 'ok';
    trocarIcone(conexao.querySelector('svg'), ui.semComunicacao ? 'wifi-off' : 'wifi');
    $('conexaoTexto').textContent = ui.semComunicacao ? 'Sem comunicação' : 'Conectado';
    $('faixaComunicacao').hidden = !ui.semComunicacao;
    document.body.classList.toggle('desatualizado', ui.semComunicacao);
  }

  function verificarComunicacao() {
    if (!ui.leitura || ui.semComunicacao) return;
    if (Date.now() - ui.recebidaEm > C.timeoutComunicacaoMs) {
      ui.semComunicacao = true;
      $('ultimaLeitura').textContent = ind.hora(new Date(ui.recebidaEm));
      registrarEvento({ tipo: 'sistema', titulo: 'Sem comunicação com a célula', icone: 'wifi-off' });
      atualizarConexao();
    }
  }

  // ---------- Atualizações a cada segundo ----------
  function aCadaSegundo() {
    $('relogio').textContent = ind.hora(new Date());
    verificarComunicacao();
    const l = ui.leitura;
    if (l && !ui.semComunicacao) {
      $('statusTempo').textContent = ind.duracao(l.tempo - l.estadoDesde);
    }
    document.querySelectorAll('.alerta-tempo').forEach((t) => {
      t.textContent = ind.duracao(Date.now() - Number(t.dataset.inicio));
    });
  }

  // ---------- Ações do usuário ----------
  function reconhecer(codigo) {
    if (!ui.usuario) return;
    executar(fonte.reconhecer(codigo, ui.usuario.nome));
  }

  // ---------- Sessão do operador ----------
  const validarSessao = (d) => d && REGRAS.nome.test(d.nome) && ['operador', 'supervisor'].includes(d.perfil) && ['1', '2', '3'].includes(d.turno);

  function aplicarUsuario() {
    const u = ui.usuario;
    $('usuarioNome').textContent = u.nome;
    $('usuarioPerfil').textContent = u.perfil === 'supervisor' ? 'Supervisor' : 'Operador';
    $('usuarioAvatar').textContent = u.nome.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
    $('topoTurno').textContent = `${u.turno}º turno`;
    $('btnSimulacao').hidden = u.perfil !== 'supervisor';
    if (u.perfil !== 'supervisor') fecharGaveta();
  }

  function entrar(usuario) {
    ui.usuario = usuario;
    armazenamento.gravar('painel.sessao', usuario, 'sessao');
    aplicarUsuario();
    registrarEvento({ tipo: 'acao', titulo: `Entrada no painel (${usuario.perfil})`, icone: 'user', responsavel: usuario.nome });
    Painel.alertas.destravarAudio();

    // Na primeira entrada, a célula começa a produzir
    fonte.ligar();
    if (!ui.loteIniciadoUmaVez) {
      ui.loteIniciadoUmaVez = true;
      const l = fonte.leitura();
      if (l && l.estado === 'AGUARDANDO') fonte.iniciarLote('Sistema');
    }
  }

  function abrirLogin() {
    const form = $('formLogin');
    form.reset();
    form.querySelectorAll('.erro').forEach((e) => { e.textContent = ''; });
    $('dlgLogin').showModal();
    $('loginNome').focus();
  }

  function configurarLogin() {
    const dlg = $('dlgLogin');
    dlg.addEventListener('cancel', (ev) => ev.preventDefault()); // identificação obrigatória
    $('formLogin').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const nome = texto($('loginNome').value, 40).replace(/\s+/g, ' ');
      const erroNome = document.querySelector('[data-erro="loginNome"]');
      if (!REGRAS.nome.test(nome)) {
        erroNome.textContent = 'Use de 2 a 40 letras (sem números ou símbolos).';
        $('loginNome').setAttribute('aria-invalid', 'true');
        $('loginNome').focus();
        return;
      }
      erroNome.textContent = '';
      $('loginNome').removeAttribute('aria-invalid');
      const perfil = document.querySelector('input[name="perfil"]:checked')?.value;
      const turno = $('loginTurno').value;
      const usuario = { nome, perfil, turno };
      if (!validarSessao(usuario)) return;
      dlg.close();
      entrar(usuario);
    });

    $('btnSair').addEventListener('click', async () => {
      const ok = await confirmar('Trocar operador', 'Encerrar a sessão atual e identificar outro operador?', 'Trocar');
      if (!ok) return;
      registrarEvento({ tipo: 'acao', titulo: 'Saída do painel', icone: 'log-out', responsavel: ui.usuario?.nome });
      armazenamento.remover('painel.sessao', 'sessao');
      ui.usuario = null;
      fecharGaveta();
      abrirLogin();
    });
  }

  // ---------- Gaveta de simulação ----------
  function abrirGaveta() {
    if (!ui.usuario || ui.usuario.perfil !== 'supervisor') return;
    preencherFormLote();
    $('gaveta').hidden = false;
    requestAnimationFrame(() => $('gaveta').classList.add('aberta'));
    $('btnSimulacao').setAttribute('aria-expanded', 'true');
    $('btnFecharGaveta').focus();
  }

  function fecharGaveta() {
    const g = $('gaveta');
    if (g.hidden) return;
    g.classList.remove('aberta');
    $('btnSimulacao').setAttribute('aria-expanded', 'false');
    setTimeout(() => { g.hidden = true; }, 220);
  }

  // Sugere o próximo código de lote
  function proximoCodigo(atual) {
    const m = /^(.*-)(\d+)$/.exec(atual);
    return m ? m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0') : atual + '-2';
  }

  function preencherFormLote() {
    const l = ui.leitura ? ui.leitura.lote : C.lotePadrao;
    $('loteId').value = proximoCodigo(l.id);
    $('loteProduto').value = l.produto;
    $('loteColunas').value = l.colunas;
    $('loteLinhas').value = l.linhas;
    $('loteCamadas').value = l.camadas;
    $('lotePaletes').value = l.paletes;
    for (const [id, chave] of [['loteColunas', 'colunas'], ['loteLinhas', 'linhas'], ['loteCamadas', 'camadas'], ['lotePaletes', 'paletes']]) {
      $(id).min = C.limites[chave][0];
      $(id).max = C.limites[chave][1];
    }
    atualizarCalculoLote();
  }

  // Lê e valida o formulário de lote
  function lerFormLote() {
    const erros = {};
    const id = texto($('loteId').value, 20).toUpperCase();
    const produto = texto($('loteProduto').value, 40) || 'Caixa padrão';
    if (!REGRAS.lote.test(id)) erros.loteId = 'Use 3 a 20 caracteres: letras maiúsculas, números e hífen.';
    const L = C.limites;
    const colunas = inteiro($('loteColunas').value, L.colunas[0], L.colunas[1]);
    const linhas = inteiro($('loteLinhas').value, L.linhas[0], L.linhas[1]);
    const camadas = inteiro($('loteCamadas').value, L.camadas[0], L.camadas[1]);
    const paletes = inteiro($('lotePaletes').value, L.paletes[0], L.paletes[1]);
    if ([colunas, linhas, camadas, paletes].includes(null)) {
      erros.loteNumeros = `Limites: colunas ${L.colunas.join('–')}, linhas ${L.linhas.join('–')}, camadas ${L.camadas.join('–')}, paletes ${L.paletes.join('–')}.`;
    }
    return { erros, lote: { id, produto, colunas, linhas, camadas, paletes } };
  }

  function atualizarCalculoLote() {
    const { erros, lote } = lerFormLote();
    $('loteCalculo').textContent = erros.loteNumeros ? '—'
      : `${lote.colunas} × ${lote.linhas} × ${lote.camadas} = ${lote.colunas * lote.linhas * lote.camadas} caixas por palete · ${lote.colunas * lote.linhas * lote.camadas * lote.paletes} no lote`;
  }

  function configurarGaveta() {
    $('btnSimulacao').addEventListener('click', () => ($('gaveta').hidden ? abrirGaveta() : fecharGaveta()));
    $('btnFecharGaveta').addEventListener('click', fecharGaveta);
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fecharGaveta(); });

    const select = $('simFalhaTipo');
    Painel.FALHAS.forEach((f) => select.append(el('option', { texto: `${f.codigo} · ${f.titulo}`, attrs: { value: f.codigo } })));

    const quem = () => ui.usuario?.nome || 'Supervisor';
    $('simIniciar').addEventListener('click', () => executar(fonte.iniciarLote(quem())));
    $('simPausar').addEventListener('click', () => {
      const l = ui.leitura;
      const pausado = l && l.estado === 'PARADO' && l.parada && l.parada.codigo === 'PAUSA';
      executar(pausado ? fonte.retomar(quem()) : fonte.pausar(quem()));
    });
    $('simFalha').addEventListener('click', () => executar(fonte.forcarFalha(select.value, quem())));
    $('simParada').addEventListener('click', () => executar(fonte.forcarParada(quem())));
    $('simResolver').addEventListener('click', () => executar(fonte.resolverFalha(quem())));
    $('simComunicacao').addEventListener('click', () => executar(fonte.perderComunicacao(8000, quem())));
    $('simAutomaticas').addEventListener('change', (ev) => executar(fonte.definirAutomaticas(ev.target.checked)));
    $('simVelocidade').addEventListener('click', (ev) => {
      const botao = ev.target.closest('button[data-v]');
      if (botao) executar(fonte.definirVelocidade(Number(botao.dataset.v)));
    });

    $('formLote').addEventListener('input', atualizarCalculoLote);
    $('formLote').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const { erros, lote } = lerFormLote();
      document.querySelectorAll('#formLote .erro').forEach((e) => { e.textContent = erros[e.dataset.erro] || ''; });
      $('loteId').toggleAttribute('aria-invalid', Boolean(erros.loteId));
      if (Object.keys(erros).length) return;

      const total = lote.colunas * lote.linhas * lote.camadas * lote.paletes;
      const ok = await confirmar('Configurar novo lote',
        `O lote ${lote.id} (${total} caixas em ${lote.paletes} palete(s)) substituirá o lote atual. Deseja continuar?`, 'Configurar');
      if (!ok) return;
      if (executar(fonte.configurarLote(lote, quem()))) {
        Painel.palete.reiniciar();
        ui.acompanharCamada = true;
        preencherFormLote();
      }
    });
  }

  // ---------- Preferências (tema, som, tela cheia) ----------
  function aplicarTema(tema) {
    document.documentElement.dataset.tema = tema;
    trocarIcone($('btnTema').querySelector('svg'), tema === 'escuro' ? 'sun' : 'moon');
  }

  function aplicarSom(ativo) {
    Painel.alertas.definirSom(ativo);
    trocarIcone($('btnSom').querySelector('svg'), ativo ? 'volume-2' : 'volume-x');
    $('btnSom').setAttribute('aria-label', ativo ? 'Desligar som dos alarmes' : 'Ligar som dos alarmes');
    $('btnSom').classList.toggle('desligado', !ativo);
  }

  function configurarPreferencias() {
    const pref = armazenamento.ler('painel.preferencias',
      (d) => d && ['escuro', 'claro'].includes(d.tema) && typeof d.som === 'boolean') || { tema: 'escuro', som: true };
    aplicarTema(pref.tema);
    aplicarSom(pref.som);

    const salvar = () => armazenamento.gravar('painel.preferencias', pref);
    $('btnTema').addEventListener('click', () => {
      pref.tema = pref.tema === 'escuro' ? 'claro' : 'escuro';
      aplicarTema(pref.tema);
      Painel.palete.reiniciar();
      salvar();
    });
    $('btnSom').addEventListener('click', () => {
      pref.som = !pref.som;
      aplicarSom(pref.som);
      salvar();
    });
    $('btnTelaCheia').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => avisar('Tela cheia indisponível.', 'erro'));
    });
    document.addEventListener('fullscreenchange', () => {
      trocarIcone($('btnTelaCheia').querySelector('svg'), document.fullscreenElement ? 'minimize' : 'maximize');
    });
  }

  // ---------- Inicialização ----------
  function iniciar() {
    aplicarIdentidade();
    configurarPreferencias();
    configurarLogin();
    configurarGaveta();

    fonte.on('leitura', aoReceberLeitura);
    fonte.on('evento', aoReceberEvento);

    $('faixaReconhecer').addEventListener('click', (ev) => reconhecer(ev.currentTarget.dataset.codigo));
    $('btnExportar').addEventListener('click', exportarCsv);
    $('abasCamadas').addEventListener('click', (ev) => {
      const aba = ev.target.closest('[data-camada]');
      if (!aba || !ui.leitura) return;
      ui.camadaSel = Number(aba.dataset.camada);
      ui.acompanharCamada = false;
      renderizarPalete(ui.leitura);
    });
    $('btnAcompanhar').addEventListener('click', () => {
      ui.acompanharCamada = true;
      if (ui.leitura) renderizarPalete(ui.leitura);
    });

    renderizarAlertas();
    aCadaSegundo();
    setInterval(aCadaSegundo, 1000);

    // Retoma sessão aberta na aba, senão pede identificação
    const sessao = armazenamento.ler('painel.sessao', validarSessao, 'sessao');
    if (sessao) entrar(sessao);
    else abrirLogin();
  }

  document.addEventListener('DOMContentLoaded', iniciar);
})();
