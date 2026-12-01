# Planejamento visual — Lastro Automação

## 1. Identidade
| Item | Definição |
|---|---|
| Empresa (fictícia) | **VisioLastro** — "visão" + "lastro": enxergar a carga inteira e garantir que ela fique estável |
| Sistema | **Lastro Automação** — lastro é o peso que dá estabilidade; aqui, a base segura de cada palete montado |
| Slogan | Monitoramento de Paletização |
| Logo | Camada de cima em forma de **olho** (a visão) sobre duas camadas empilhadas (o lastro, a base estável). Slogan: **"Enxergue cada camada"**. Arquivos em `assets/marca/` |

Os nomes estão em `js/config.js` e podem ser trocados em um só lugar.

## 2. Referência de design: IHM de alto desempenho (ISA-101)
- Fundo **neutro** (cinza-azulado escuro). A cor fica reservada para o que importa.
- **Verde** = operando · **Âmbar** = parado/atenção · **Vermelho** = falha · **Cinza** = ocioso · **Azul** = marca/informação.
- Estado sempre com **cor + ícone + texto**, para ser acessível a quem não distingue cores.
- Números com largura fixa (`tabular-nums`), para não "pularem" durante a atualização.

## 3. Tela de destino
Monitor de computador ou monitor industrial **1920×1080**, visto a distância.
A tela é adaptada para 1366×768, tablet e celular (layout em colunas).

## 4. Organização da tela

```
┌──────────────────────────────────────────────────────────────────────────┐
│ [Logo] Lastro | Linha · Lote · Turno   [Simulado][Conexão][Hora][Usuário]│
├──────────────────┬──────────┬──────────┬──────────┬──────────────────────┤
│ STATUS (grande)  │ Caixas   │ Palete   │ Ritmo    │ Disponibilidade      │
│ Em operação      │ do lote  │ atual    │ cx/min   │ % e ocorrências      │
├──────────────────┴──────────┼──────────┴──────────┼──────────────────────┤
│ FORMAÇÃO DO PALETE (3D      │ MAPA DA CAMADA      │ ALERTAS E FALHAS     │
│ isométrico, caixas caindo)  │ (vista de cima,     │ (crítico primeiro,   │
│                             │ abas por camada)    │ botão Reconhecer)    │
├─────────────────────────────┴─────────────────────┼──────────────────────┤
│ EQUIPAMENTOS DA CÉLULA (esteiras, sensor, robô,   │ HISTÓRICO DE EVENTOS │
│ garra, CLP)                                       │ (exportar CSV)       │
└───────────────────────────────────────────────────┴──────────────────────┘
```

Hierarquia: **status → indicadores → palete → alertas → detalhes**.
Quando há falha crítica, uma **faixa vermelha no topo** cobre a largura da tela com o botão "Reconhecer".

## 5. Componentes
| Componente | Conteúdo |
|---|---|
| Status | Estado em letras grandes, motivo, tempo no estado e barra do ciclo |
| Caixas do lote | Anel de progresso, paletizadas/previstas, restantes, previsão de término e fórmula do % |
| Palete atual | Caixas no palete, camada atual e número do palete no lote |
| Ritmo | Caixas por minuto (último minuto) e ciclo médio |
| Disponibilidade | Tempo operando ÷ tempo do lote, quantidade de falhas e paradas |
| Palete 3D | Vista isométrica em SVG, com a última caixa destacada e a próxima posição tracejada |
| Mapa da camada | Grade vista de cima, com posições ocupadas, próxima e vazias |
| Alertas | Gravidade, causa, ação recomendada, equipamento e tempo ativo |
| Equipamentos | Tag, estado e leitura de cada equipamento (simulados) |
| Histórico | Hora, evento e responsável |

## 6. Tipografia e ícones
- Fonte **Inter** (licença OFL), arquivo local, sem depender da internet.
- Ícones **Lucide** (licença ISC), embutidos em SVG no próprio HTML: traço uniforme e visual profissional.

## 7. Temas e interação
- Tema **escuro** (padrão, menos ofuscamento em ambiente industrial) e tema **claro**.
- Botões de tela cheia, som de alarme ligado/desligado e troca de operador.
- Animações curtas; são desativadas para quem usa "reduzir movimento" no sistema.
