/* Utilitários de segurança: DOM seguro, validação, armazenamento e CSV */
(function () {
  'use strict';

  const Painel = window.Painel;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Remove caracteres de controle e limita o tamanho
  function texto(valor, max = 120) {
    return String(valor ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, max);
  }

  // Inteiro dentro do intervalo, ou null se inválido
  function inteiro(valor, min, max) {
    const n = Number(valor);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  }

  // Padrões aceitos nos formulários
  const REGRAS = Object.freeze({
    nome: /^[A-Za-zÀ-ÖØ-öø-ÿ' ]{2,40}$/,
    lote: /^[A-Z0-9-]{3,20}$/
  });

  // Cria elemento HTML sem innerHTML (evita XSS)
  function el(tag, opcoes = {}, filhos = []) {
    const no = document.createElement(tag);
    if (opcoes.classe) no.className = opcoes.classe;
    if (opcoes.texto !== undefined) no.textContent = String(opcoes.texto);
    if (opcoes.attrs) {
      for (const [chave, valor] of Object.entries(opcoes.attrs)) {
        if (/^on/i.test(chave)) continue; // bloqueia eventos inline
        no.setAttribute(chave, String(valor));
      }
    }
    for (const filho of filhos) if (filho) no.append(filho);
    return no;
  }

  // Cria elemento SVG
  function svg(tag, attrs = {}) {
    const no = document.createElementNS(SVG_NS, tag);
    for (const [chave, valor] of Object.entries(attrs)) no.setAttribute(chave, String(valor));
    return no;
  }

  // Ícone do sprite Lucide
  function icone(nome, classe = 'ico') {
    const raiz = svg('svg', { class: classe, 'aria-hidden': 'true', focusable: 'false' });
    raiz.append(svg('use', { href: '#i-' + nome }));
    return raiz;
  }

  // Troca o ícone de um <svg><use> existente
  function trocarIcone(svgEl, nome) {
    const use = svgEl && svgEl.querySelector('use');
    if (use) use.setAttribute('href', '#i-' + nome);
  }

  // Armazenamento com tratamento de erro e validação
  const armazenamento = Object.freeze({
    _area(tipo) {
      return tipo === 'sessao' ? window.sessionStorage : window.localStorage;
    },
    ler(chave, validar, tipo = 'local') {
      try {
        const bruto = this._area(tipo).getItem(chave);
        if (bruto === null) return null;
        const dado = JSON.parse(bruto);
        return validar(dado) ? dado : null;
      } catch {
        return null;
      }
    },
    gravar(chave, valor, tipo = 'local') {
      try { this._area(tipo).setItem(chave, JSON.stringify(valor)); } catch { /* sem armazenamento */ }
    },
    remover(chave, tipo = 'local') {
      try { this._area(tipo).removeItem(chave); } catch { /* sem armazenamento */ }
    }
  });

  // Célula CSV protegida contra injeção de fórmulas
  function celulaCsv(valor) {
    let s = String(valor ?? '').replace(/[\r\n]+/g, ' ').slice(0, 500);
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  // Valida uma leitura antes de exibir (vale para simulador e fonte real)
  const ESTADOS_VALIDOS = new Set(['AGUARDANDO', 'OPERANDO', 'PARADO', 'FALHA', 'CONCLUIDO']);
  const numOk = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

  function validarLeitura(l) {
    if (!l || typeof l !== 'object') return false;
    if (!ESTADOS_VALIDOS.has(l.estado)) return false;
    const numeros = [l.tempo, l.previstas, l.paletizadas, l.porPalete, l.caixasNoPalete,
      l.paleteAtual, l.tempoAtivo, l.tempoOperando, l.ciclo];
    if (!numeros.every(numOk)) return false;
    if (l.paletizadas > l.previstas || l.caixasNoPalete > l.porPalete) return false;
    if (!l.lote || !REGRAS.lote.test(l.lote.id)) return false;
    if (!Array.isArray(l.colocacoes) || !Array.isArray(l.equipamentos)) return false;
    return true;
  }

  Painel.seg = Object.freeze({
    texto, inteiro, REGRAS, el, svg, icone, trocarIcone, armazenamento, celulaCsv, validarLeitura
  });
})();
