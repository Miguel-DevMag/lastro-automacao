# Pesquisa: integração futura com equipamentos industriais

Como o painel **Lastro Automação** poderá receber dados reais da célula de paletização no lugar do simulador.

## 1. Arquitetura proposta

```
 Chão de fábrica                 Borda (gateway)                 Supervisão
┌───────────────┐   OPC UA    ┌──────────────────┐  WebSocket  ┌─────────────────────┐
│ CLP (CODESYS) │ ──────────▶ │ Node-RED         │ ──────────▶ │ Painel web          │
│ sensores,     │             │ (coleta, valida, │  (WSS)      │ Lastro Automação    │
│ robô, esteiras│             │  converte)       │             │ (HTML/CSS/JS)       │
└───────────────┘             └──────┬───────────┘             └─────────────────────┘
                                     │ MQTT (TLS)         ▲ API REST (histórico, lotes)
                                     ▼                    │
                              ┌──────────────┐    ┌───────┴───────┐
                              │ Broker MQTT  │    │ Banco de dados│
                              └──────────────┘    └───────────────┘
```

1. O **CLP** controla a célula e publica as variáveis: estado, contador, falhas e posição.
2. Um **servidor OPC UA** (nativo em CLPs CODESYS e Festo CPX) expõe essas variáveis.
3. O **Node-RED** lê o OPC UA, valida e transforma os dados no formato do painel.
4. O painel recebe as leituras por **WebSocket** e consulta o histórico por **API REST**.
5. O **MQTT** distribui os mesmos dados para outros sistemas (MES, manutenção).

## 2. Comparação das tecnologias

| Tecnologia | O que é | Papel no projeto | Vantagens | Cuidados |
|---|---|---|---|---|
| **OPC UA** | Padrão industrial (IEC 62541) para trocar dados entre máquinas e sistemas | Ler variáveis do CLP | Padrão aberto, com modelo de dados e segurança embutida (certificados, criptografia) | Configuração mais complexa; o navegador não conecta direto |
| **MQTT** | Protocolo leve de publicação/assinatura (ISO/IEC 20922) | Distribuir eventos para vários sistemas | Muito leve, tolera rede instável, um dado chega a muitos assinantes | Precisa de um broker (Mosquitto, por exemplo); exige TLS e controle de acesso |
| **Node-RED** | Ferramenta gratuita de fluxos visuais em Node.js | Gateway: OPC UA → validação → WebSocket/MQTT | Rápido de montar, com nós prontos para OPC UA, MQTT e WebSocket | É um serviço a mais para manter e proteger |
| **WebSocket** | Canal bidirecional permanente entre navegador e servidor | Enviar leituras ao painel em tempo real | Nativo do navegador, baixa latência, sem recarregar a página | Exige reconexão automática (o watchdog do painel já detecta a perda) |
| **API REST** | Requisições HTTP (GET/POST) em JSON | Histórico, cadastro de lotes, relatórios | Simples, padrão da web, fácil de testar | Não serve para tempo real (precisaria consultar o tempo todo) |

**Conclusão:** OPC UA no chão de fábrica, Node-RED como ponte, **WebSocket para o tempo real** do painel e REST para histórico e cadastros. O MQTT entra quando outros sistemas precisarem dos mesmos dados.

## 3. Como o código já está preparado
- `js/simulador.js` tem a mesma interface de uma fonte real: `on('leitura')`, `on('evento')`, `reconhecer()`.
- Toda leitura passa por `Painel.seg.validarLeitura()` antes de aparecer na tela.
- O watchdog de 4 s já trata a queda de conexão.

Exemplo de fonte real (para quando houver gateway):

```js
// Fonte WebSocket com a mesma interface do simulador
const socket = new WebSocket('wss://gateway.fabrica.local/paletizacao');
socket.addEventListener('message', (msg) => {
  const dado = JSON.parse(msg.data);
  if (dado.tipo === 'leitura') ouvintes.leitura.forEach((fn) => fn(dado.conteudo));
  if (dado.tipo === 'evento') ouvintes.evento.forEach((fn) => fn(dado.conteudo));
});
```

Na CSP do `index.html`, basta liberar o endereço do gateway: `connect-src 'self' wss://gateway.fabrica.local`.

## 4. Mapeamento de variáveis (exemplo de tags do CLP)

| Tag no CLP | Tipo | Campo no painel |
|---|---|---|
| `Celula.Estado` | INT (0 a 4) | `estado` |
| `Celula.CaixasPaletizadas` | DINT | `paletizadas` |
| `Lote.CaixasPrevistas` | DINT | `previstas` |
| `Palete.Numero` / `Palete.Caixas` | INT | `paleteAtual` / `caixasNoPalete` |
| `Falha.Codigo` / `Falha.Ativa` | STRING / BOOL | `falha` |
| `R1.PosX` / `PosY` / `PosZ` | REAL (mm) | equipamento `manipulador` |
| `G1.Vacuo` | REAL (kPa) | equipamento `garra` |
| `S1.Presenca` | BOOL | equipamento `sensor` |

## 5. Segurança na integração
- WebSocket seguro (**WSS**) e HTTPS com certificado.
- MQTT na porta 8883 com TLS, usuário por dispositivo e permissões por tópico.
- OPC UA com política *Basic256Sha256* e modo *Sign & Encrypt*.
- Painel e gateway em rede separada da rede de controle (norma IEC 62443).
- O painel continua **somente leitura**: comandos à máquina ficam no CLP e nos dispositivos físicos de segurança.

## 6. Próximos passos sugeridos
1. Montar o Node-RED com um servidor OPC UA de teste e as tags acima.
2. Criar a fonte WebSocket no painel e alternar entre "Simulado" e "Real" pelo `config.js`.
3. Testar com o CLP da bancada Festo, sempre em leitura.
