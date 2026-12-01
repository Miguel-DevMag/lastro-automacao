# Registro de decisões técnicas — Lastro Automação

Sistema web de monitoramento da paletização · VisioLastro · Desafio de Ideias Festo (Fase 2)

Cada decisão registra **o que foi decidido**, **por quê** e **o que se deixou de lado**.

---

### DT-01 · HTML, CSS e JavaScript puro, sem framework
- **Decisão:** a interface usa só HTML5, CSS3 e JavaScript, sem React, Vue ou etapa de build.
- **Por quê:** é a restrição da demanda Festo ("não utilizar linguagens ou tecnologias diferentes de HTML, CSS e JavaScript"). Sem build, o sistema também abre direto no navegador da fábrica.
- **Alternativas descartadas:** React, Three.js e Chart.js. Seriam bibliotecas a mais, que pedem servidor ou CDN, e o resultado pode ser obtido sem elas.

### DT-02 · Código separado em módulos por responsabilidade
- **Decisão:** cada assunto fica em um arquivo: `config`, `seguranca`, `indicadores`, `simulador`, `palete`, `alertas` e `app`.
- **Por quê:** cada arquivo tem uma função clara, o que facilita trabalhar em equipe e testar. São scripts comuns (`defer`) e não módulos ES, para funcionar também ao abrir o arquivo com dois cliques (`file://`).

### DT-03 · Simulador com a mesma interface de uma fonte real
- **Decisão:** o simulador entrega leituras (`on('leitura')`) e eventos (`on('evento')`) e aceita comandos, como uma conexão real faria.
- **Por quê:** quando houver dados reais (WebSocket ou MQTT), basta trocar a fonte em `app.js`. A interface não muda. Veja `integracao-industrial.md`.

### DT-04 · Máquina de estados com transições controladas
- **Decisão:** cinco estados (`AGUARDANDO`, `OPERANDO`, `PARADO`, `FALHA`, `CONCLUIDO`) e uma tabela com as transições permitidas.
- **Por quê:** impede situações impossíveis, como sair de uma falha sem reconhecimento ou trocar de lote com a célula em movimento. Toda transição inválida é bloqueada e registrada no console.

### DT-05 · Fórmulas explícitas e visíveis
| Indicador | Fórmula |
|---|---|
| Percentual do lote | paletizadas ÷ previstas × 100 (limitado a 100%) |
| Caixas previstas | colunas × linhas × camadas × paletes |
| Ritmo | caixas colocadas no último minuto de processo (cx/min) |
| Ciclo médio | 60 ÷ ritmo (segundos por caixa) |
| Disponibilidade | tempo operando ÷ tempo do lote × 100 |
| Previsão de término | caixas restantes ÷ ritmo |

- **Por quê:** o operador precisa confiar no número. A fórmula do percentual aparece no próprio cartão, como recomenda a boa prática de dashboards de KPI.

### DT-06 · Metas nos indicadores
- **Decisão:** o ritmo e a disponibilidade são comparados com metas configuráveis (30 cx/min e 85%).
- **Por quê:** um número sozinho não diz se está bom ou ruim. Abaixo da meta, o aviso é **âmbar**. O vermelho fica reservado para falhas.

### DT-07 · Visual baseado em IHM de alto desempenho (ISA-101)
- **Decisão:** fundo neutro, com cor só para estados (verde = operando, âmbar = parado, vermelho = falha, cinza = ocioso).
- **Por quê:** em tela industrial, cor demais esconde o que é urgente. Todo estado também tem **ícone e texto**, para não depender só da cor (acessibilidade).

### DT-08 · Palete em SVG isométrico, sem biblioteca 3D
- **Decisão:** o palete é desenhado em SVG com projeção isométrica (30°) e acompanha o mapa da camada visto de cima.
- **Por quê:** dá noção de volume e de camadas sem WebGL nem Three.js, que seriam pesados para monitores industriais simples. O mapa da camada mostra a posição exata de cada caixa.

### DT-09 · Alarmes com reconhecimento (base ISA-18.2)
- **Decisão:** falhas críticas ficam ativas até o operador clicar em **Reconhecer**. Depois disso, a manutenção simulada corrige e a célula volta. Paradas comuns se resolvem sozinhas.
- **Por quê:** garante que nenhuma falha passe sem ser vista. Cada ação fica registrada com nome e hora.

### DT-10 · Watchdog de comunicação
- **Decisão:** sem leitura por mais de 4 s, o painel mostra **"Sem comunicação"** e esmaece os indicadores. Os eventos desse período ficam numa fila e são entregues quando a comunicação volta.
- **Por quê:** número congelado na tela é perigoso, porque o operador acha que está tudo certo.

### DT-11 · Segurança no front-end
- **Decisão:** CSP restritiva, nada de `innerHTML` com dados, validação de entradas e de leituras, CSV protegido contra injeção de fórmulas.
- **Detalhes:** `seguranca.md`.

### DT-12 · Recursos locais e gratuitos
- **Decisão:** fonte Inter (OFL) e ícones Lucide (ISC) ficam dentro do projeto.
- **Por quê:** a demanda pede ferramentas gratuitas. Com tudo local, o painel funciona em rede de fábrica sem internet. As licenças estão em `assets/licencas/`.

### DT-13 · Perfis Operador e Supervisor
- **Decisão:** o operador acompanha e reconhece alertas. O supervisor também acessa os controles de simulação.
- **Por quê:** separa quem observa de quem altera a demonstração. A identificação é demonstrativa. A autenticação real exige servidor, que está fora do escopo do front-end.

### DT-14 · Layout para monitor de 1920×1080 sem rolagem
- **Decisão:** em telas grandes, tudo cabe em uma única tela. Em telas menores, o layout se reorganiza em colunas.
- **Por quê:** o dispositivo de destino da demanda é um monitor industrial. O operador não deve precisar rolar a página para ver uma falha.
