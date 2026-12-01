# Lastro Automação · Monitoramento de Paletização

Painel web para monitorar um processo automatizado de paletização, com dados simulados.
Projeto acadêmico do **Desafio de Ideias — Festo do Brasil** (SAGA SENAI de Inovação),
Escola SENAI Roberto Simonsen.

**Empresa (fictícia):** VisioLastro · **Sistema:** Lastro Automação

## Equipe
Leonardo da Silva Pinto · Miguel Angel · Pedro Lopes · Marcio Ramos · Kaique
Orientação: Prof.ª Noemi Paiva dos Santos — Escola SENAI Roberto Simonsen

## Como executar
1. Abra a pasta no VS Code.
2. Instale a extensão **Live Server** e clique em **Go Live**. Também funciona abrindo o `index.html` direto no navegador.
3. Informe seu nome, escolha o perfil e entre.
   - **Operador:** acompanha a produção e reconhece alertas.
   - **Supervisor:** também abre o botão **Simulação** (gerar falhas, pausar, mudar velocidade, configurar lote).

Não precisa de internet: fontes, ícones e scripts são locais.

## Funcionalidades
- Status do sistema (em operação, parado, falha, aguardando, concluído) com cor, ícone e texto.
- Caixas paletizadas × previstas, percentual, restantes e previsão de término.
- Palete atual, camada, ritmo (caixas/min) e disponibilidade.
- Palete em **3D isométrico** e **mapa da camada** (vista de cima), com a próxima posição destacada.
- Alertas com causa, ação recomendada e **reconhecimento** obrigatório para falhas críticas.
- Faixa vermelha de alarme, aviso sonoro e watchdog de **perda de comunicação**.
- Equipamentos da célula (esteiras, sensor, manipulador, garra e CLP).
- Histórico de eventos com responsável e exportação em CSV.
- Tema escuro/claro, tela cheia e layout responsivo.

## Estrutura
```
index.html          Estrutura da tela
css/style.css       Visual (tokens, layout, componentes, responsividade)
js/config.js        Nomes do sistema e parâmetros da simulação
js/seguranca.js     DOM seguro, validações, armazenamento, CSV
js/indicadores.js   Cálculos (percentual, ritmo, disponibilidade, previsão)
js/simulador.js     Fonte de dados simulada (máquina de estados)
js/palete.js        Desenho do palete (isométrico e mapa da camada)
js/alertas.js       Gestão de alertas e aviso sonoro
js/app.js           Liga a fonte de dados à interface
docs/               Planejamento de segurança e visual
assets/             Fonte, favicon, logo da empresa (assets/marca) e licenças
```

## Fórmulas
- **Percentual de produção** = caixas paletizadas ÷ caixas previstas × 100
- **Caixas previstas** = colunas × linhas × camadas × paletes
- **Ritmo** = caixas colocadas no último minuto de processo
- **Disponibilidade** = tempo operando ÷ tempo do lote × 100
- **Previsão de término** = caixas restantes ÷ ritmo

## Tecnologias
HTML5, CSS3 e JavaScript puro (sem frameworks).
Ícones [Lucide](https://lucide.dev) (ISC) e fonte [Inter](https://rsms.me/inter/) (OFL), ambos locais.
