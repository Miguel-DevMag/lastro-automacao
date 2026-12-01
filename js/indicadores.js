/* Cálculo e formatação dos indicadores de produção */
(function () {
  'use strict';

  const Painel = window.Painel;
  const JANELA_RITMO_MS = 60000;

  // Percentual: parte ÷ total × 100 (limitado a 100)
  function percentual(parte, total) {
    return total > 0 ? Math.min(100, (parte / total) * 100) : 0;
  }

  // Caixas por minuto no último minuto de processo
  function ritmo(colocacoes, tempoAtual, tempoAtivo) {
    const janela = Math.min(JANELA_RITMO_MS, tempoAtivo);
    if (janela < 5000) return null; // pouco tempo para estimar
    const recentes = colocacoes.filter((t) => tempoAtual - t <= janela).length;
    return recentes / (janela / 60000);
  }

  // Tempo médio por caixa (s)
  function cicloMedio(cxMin) {
    return cxMin > 0 ? 60 / cxMin : null;
  }

  // Previsão de término (ms) com base no ritmo atual
  function previsao(restantes, cxMin) {
    if (restantes <= 0) return 0;
    return cxMin > 0 ? (restantes / cxMin) * 60000 : null;
  }

  // Disponibilidade: tempo operando ÷ tempo do lote
  function disponibilidade(tempoOperando, tempoAtivo) {
    return tempoAtivo > 0 ? percentual(tempoOperando, tempoAtivo) : null;
  }

  // Formatações pt-BR
  const fmt1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const doisDig = (n) => String(n).padStart(2, '0');

  function duracao(ms) {
    if (ms === null || !Number.isFinite(ms)) return '—';
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${doisDig(h)}:${doisDig(m)}:${doisDig(s)}` : `${doisDig(m)}:${doisDig(s)}`;
  }

  function hora(data) {
    return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  Painel.ind = Object.freeze({
    percentual, ritmo, cicloMedio, previsao, disponibilidade, duracao, hora,
    num1: (v) => (v === null ? '—' : fmt1.format(v)),
    num0: (v) => (v === null ? '—' : fmt0.format(v))
  });
})();
