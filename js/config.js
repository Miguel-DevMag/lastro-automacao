/* Configuração central do sistema: nomes, lote padrão e parâmetros da simulação */
(function () {
  'use strict';

  const Painel = (window.Painel = window.Painel || {});

  Painel.config = Object.freeze({
    // Identidade (troque aqui para renomear o sistema)
    empresa: 'VisioLastro',
    sistema: 'Lastro Automação',
    slogan: 'Monitoramento de Paletização',
    versao: '1.0.0',
    linha: 'Célula de Paletização 01',

    // Lote carregado ao iniciar
    lotePadrao: Object.freeze({
      id: 'LT-2611-01',
      produto: 'Caixa 400 × 300 × 250 mm',
      colunas: 4,
      linhas: 3,
      camadas: 4,
      paletes: 2
    }),

    // Metas de produção (comparadas nos indicadores)
    metas: Object.freeze({
      ritmo: 30,          // caixas por minuto
      disponibilidade: 85 // % do tempo em operação
    }),

    // Limites aceitos no cadastro de lote
    limites: Object.freeze({
      colunas: Object.freeze([1, 6]),
      linhas: Object.freeze([1, 6]),
      camadas: Object.freeze([1, 8]),
      paletes: Object.freeze([1, 10])
    }),

    // Tempos em milissegundos (velocidade 1x)
    cicloMs: 1800,             // tempo para posicionar uma caixa
    tickMs: 100,               // passo interno da simulação
    heartbeatMs: 500,          // intervalo de envio de leituras
    timeoutComunicacaoMs: 4000,// sem leitura por mais que isso = sem comunicação
    trocaPaleteMs: 5000,       // troca do palete completo
    correcaoFalhaMs: 6000,     // correção após reconhecimento da falha
    intervaloMinOcorrenciaMs: 10000, // tempo mínimo entre ocorrências automáticas

    // Chance de ocorrência por ciclo de caixa
    probParada: 0.035,
    probFalha: 0.02,

    // Limite do histórico de eventos em memória
    maxEventos: 300
  });
})();
