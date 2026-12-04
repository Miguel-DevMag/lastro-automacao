# Testes e melhorias — Lastro Automação

Os testes foram feitos no Google Chrome (incluindo testes automatizados com navegador controlado por script),
nas resoluções 1920×1080, 1366×768 e 420×900 (celular), nos temas escuro e claro.

## 1. Testes funcionais

| # | Cenário | Como testar | Resultado esperado | Resultado |
|---|---|---|---|---|
| T01 | Identificação do operador | Entrar com nome vazio ou com números | Mensagem de erro no campo e entrada bloqueada | Aprovado |
| T02 | Entrada como Supervisor | Escolher o perfil Supervisor | Botão "Simulação" visível | Aprovado |
| T03 | Entrada como Operador | Escolher o perfil Operador | Botão "Simulação" oculto | Aprovado |
| T04 | Atualização automática | Observar por 10 s | Contador, percentual, palete e equipamentos atualizam sozinhos | Aprovado |
| T05 | Cálculo do percentual | 35 de 96 caixas | 36,5% (35 ÷ 96 × 100) | Aprovado |
| T06 | Representação do palete | Acompanhar uma camada inteira | Caixa nova cai no lugar e a próxima posição fica tracejada | Aprovado |
| T07 | Palete completo | Completar 48 caixas | Aviso "Palete completo", troca automática e início do palete 2 | Aprovado |
| T08 | Lote concluído | Completar todos os paletes | Estado "Lote concluído" e contador = previstas | Aprovado |
| T09 | Falha crítica | Gerar a falha F02 (perda de vácuo) | Faixa vermelha, alerta piscando, aviso sonoro e estado "Falha" | Aprovado |
| T10 | Reconhecimento | Clicar em "Reconhecer" | Alerta marcado com nome e hora; a célula volta após a correção | Aprovado |
| T11 | Parada automática | Aguardar uma ocorrência P01/P02 | Estado "Parado" em âmbar e retorno automático | Aprovado |
| T12 | Pausa e retomada | Pausar e retomar pelo supervisor | Sequência preservada, sem contar a mesma caixa duas vezes | Aprovado |
| T13 | Perda de comunicação | "Cortar comunicação 8 s" | Após 4 s: faixa "Sem comunicação" e indicadores esmaecidos; depois, "restabelecida" | Aprovado |
| T14 | Trocar lote em operação | Configurar lote com a célula operando | Bloqueado com mensagem para pausar antes | Aprovado |
| T15 | Novo lote com dados inválidos | Código "lt 01" ou 9 camadas | Erro no campo; lote não aceito | Aprovado |
| T16 | Lotes de tamanhos diferentes | 4×5×5, 6×6×8 e 4×1×2 | Palete e mapa da camada se ajustam sem sair do cartão | Aprovado (após a correção M05) |
| T17 | Exportar CSV | Clicar em "Exportar CSV" | Arquivo .csv gerado em UTF-8 com BOM (acentos corretos no Excel), separado por ponto e vírgula | Aprovado |
| T18 | Metas | Ritmo abaixo de 30 cx/min | Selo âmbar "abaixo"; acima da meta, selo verde | Aprovado |
| T19 | Tema claro/escuro | Alternar o tema e recarregar a página | Preferência mantida | Aprovado |
| T20 | Console do navegador | Executar todos os cenários | Nenhum erro de JavaScript nem de CSP | Aprovado |

## 2. Testes de segurança

| # | Teste | Resultado |
|---|---|---|
| S01 | Nome do operador com `<script>` | Recusado pela validação; mesmo assim, o texto nunca seria executado (`textContent`) |
| S02 | Script inline ou de CDN | Bloqueado pela política de segurança (CSP) |
| S03 | CSV com célula iniciando em `=` | Exportada como texto (`'=`), sem virar fórmula no Excel |
| S04 | Leitura com dados inconsistentes | Descartada e registrada no histórico |
| S05 | `localStorage` com dado corrompido | Ignorado e substituído pelo padrão, sem quebrar o painel |

## 3. Melhorias feitas a partir dos testes

| # | Problema encontrado | Correção |
|---|---|---|
| M01 | Em 1920×1080, os equipamentos e o histórico ficavam abaixo da tela | Altura fixa da grade em monitores grandes (tudo em uma tela) |
| M02 | A faixa de falha empurrava o painel para fora da tela | Faixa movida para dentro do layout principal |
| M03 | Eventos continuavam chegando durante a "perda de comunicação" | Eventos guardados em fila e entregues quando a comunicação volta |
| M04 | Texto do cartão "Caixas do lote" quebrava em telas menores | Informações reorganizadas em linhas curtas |
| M05 | O mapa da camada vazava do cartão em lotes com 5 ou mais linhas | Grade passou a se ajustar à altura disponível |
| M06 | A próxima posição (tracejada) deixava o palete confuso | Preenchimento mais sólido e animação de queda mais curta |
| M07 | Em 1366×768, o cabeçalho e os indicadores ficavam apertados | Novo arranjo da grade e informações secundárias ocultas |
| M08 | O número sozinho não dizia se o ritmo era bom | Comparação com a meta (verde acima, âmbar abaixo) |
| M09 | Texto "Normal · Em movimento" repetitivo nos equipamentos | Estado resumido em uma palavra, com "Falha ·" só quando há falha |

## 4. Pontos para evolução
- Testes com operadores reais, medindo o tempo para identificar uma falha.
- Conexão com o CLP da célula (ver `integracao-industrial.md`).
- Histórico persistente em servidor (hoje fica só na memória da aba).
