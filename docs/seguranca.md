# Segurança do sistema — Lastro Automação

Documento de planejamento da segurança do painel de monitoramento da paletização.
Escopo da equipe: **front-end** (HTML, CSS e JavaScript), com dados simulados.

---

## 1. Princípio principal: o painel monitora, não comanda a máquina

| Regra | Motivo |
|---|---|
| O painel é **somente leitura** em relação ao processo real. | Um erro na interface web nunca pode movimentar o robô ou a esteira. |
| A parada de emergência é **física** (botoeira na célula). | Exigência de segurança de máquinas (NR-12). Botão na tela não substitui emergência. |
| Os controles de simulação ficam separados, só para o perfil **Supervisor**, e marcados como "Simulação". | Evita confundir demonstração com operação real. |
| O selo **"Dados simulados"** fica sempre visível no topo. | Integridade: ninguém confunde valores fictícios com medições reais. |

## 2. Proteções implementadas no front-end

### 2.1 Content Security Policy (CSP)
Definida em `index.html`:

```
default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:;
font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'
```

- Só carrega arquivos do próprio sistema: **sem CDN**, sem scripts externos.
- Bloqueia scripts e estilos inline (`<script>...</script>`, `onclick=""`, `style=""`).
- Benefício extra: o painel funciona **offline**, na rede isolada da fábrica.

### 2.2 Prevenção de XSS (injeção de código)
- Nenhum dado é inserido com `innerHTML`. Todo texto usa `textContent`.
- Função `Painel.seg.el()` cria elementos com segurança e ignora atributos `on*`.
- Textos recebidos passam por `Painel.seg.texto()` (remove caracteres de controle e limita o tamanho).

### 2.3 Validação de entradas
| Campo | Regra |
|---|---|
| Nome do operador | Letras e espaços, 2 a 40 caracteres |
| Código do lote | `A-Z`, `0-9` e hífen, 3 a 20 caracteres |
| Colunas / linhas / camadas / paletes | Inteiros dentro dos limites de `config.js` |

Valores inválidos mostram a mensagem no próprio campo e não são aceitos.

### 2.4 Validação das leituras (gateway de dados)
Toda leitura que chega ao painel passa por `Painel.seg.validarLeitura()` antes de ser exibida:
estado conhecido, números finitos e não negativos, paletizadas ≤ previstas etc.
Leitura inválida é **descartada** e registrada no histórico.
A mesma validação vale para a futura fonte real (WebSocket/MQTT).

### 2.5 Integridade da lógica (máquina de estados)
- Só são aceitas transições previstas (ex.: `FALHA → OPERANDO` só depois do reconhecimento).
- O contador nunca passa da quantidade prevista e uma posição não é contada duas vezes.
- Não é permitido trocar de lote com a célula **em operação** ou **em falha**.
- Configurações ficam congeladas com `Object.freeze`.

### 2.6 Watchdog de comunicação
Se o painel ficar mais de **4 s** sem receber dados, ele mostra **"Sem comunicação"**
e apaga visualmente os indicadores. Assim o operador não confia em números congelados.

### 2.7 Gestão de alarmes (base ISA-18.2)
- Falhas críticas exigem **reconhecimento** do operador.
- Cada alarme mostra causa e ação recomendada.
- Alarmes não dependem só da cor: sempre têm ícone e texto.

### 2.8 Rastreabilidade (auditoria)
- O operador se identifica ao entrar (nome, perfil e turno).
- Cada ação (reconhecer alarme, pausar, iniciar lote) fica registrada com hora e responsável.
- O histórico pode ser exportado em CSV **protegido contra injeção de fórmulas**
  (células que começam com `=`, `+`, `-` ou `@` recebem um apóstrofo).

### 2.9 Armazenamento local
- `localStorage` guarda só a preferência de tema e de som.
- `sessionStorage` guarda a identificação do operador durante a sessão.
- Leitura sempre com `try/catch` e validação. **Nenhuma senha é armazenada.**

## 3. Limites conhecidos (honestidade técnica)
- A identificação do operador é **demonstrativa**. Autenticação real exige servidor
  (login, senha com hash, tokens). Isso fica fora do escopo de front-end.
- Cabeçalhos como `X-Frame-Options` e `frame-ancestors` precisam ser enviados pelo servidor web.

## 4. Segurança na integração futura com a fábrica
| Camada | Recomendação |
|---|---|
| Transporte | WebSocket seguro (**WSS**) e HTTPS com TLS |
| MQTT | Porta 8883 com TLS, usuário/senha por dispositivo, ACL por tópico |
| OPC UA | Política *Basic256Sha256*, modo *Sign & Encrypt*, certificados |
| Servidor | Autenticação, perfis de acesso e registro de auditoria |
| Rede | Painel em rede separada da rede de controle (norma IEC 62443) |
| Comandos | Painel continua só de leitura; comandos à máquina ficam no CLP |
