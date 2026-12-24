# Rental Agent Orchestration Lab

> Laboratório independente de orquestração de atendimento de locação de veículos, com n8n e JavaScript. Dados inventados, execução manual e nenhuma integração real de reservas ou pagamentos.

Este case demonstra como decompor um atendimento comercial complexo em ferramentas especializadas, com contratos de entrada e saída claros, validação e testes. O desenho é inspirado na experiência com arquitetura modular de agentes e automação, mas o código, regras, dados e fluxos aqui são **reimplementações educacionais independentes**.

## Arquitetura

```mermaid
flowchart LR
    A[Evento estruturado de teste] --> B[Roteador principal]
    B --> C[01 Validar período]
    B --> D[02 Resolver localidades]
    B --> E[03 Consultar ofertas]
    B --> F[04 Preparar fechamento]
    B --> G[05 Pré-reserva simulada]
    B --> H[06 Pagamento simulado]
    B --> I[07 Status simulado]
    J[09 QA de fixtures] --> K[Validação de regras]
    C --> R[Resultado JSON]
    D --> R
    E --> R
    F --> R
    G --> R
    H --> R
    I --> R
```

**O que a demo mostra:** o roteador escolhe uma ferramenta por ação explícita; cada filho trata a entrada e retorna JSON estruturado. Nenhum serviço externo é chamado.

| Workflow | Papel |
| --- | --- |
| 01 period | Valida período UTC, ordem de retirada/devolução e limite fictício |
| 02 locations | Lista locais fictícios de uma cidade conhecida |
| 03 offers | Seleciona ofertas e calcula valor inteiro em centavos |
| 04 checkout | Recalcula uma oferta e sinaliza confirmação necessária |
| 05 pre-reservation | Exige confirmação explícita; produz identificador determinístico de teste |
| 06 payment | Valida referência e confirmação; retorna simulação, sem cobrança |
| 07 status | Consulta apenas referência derivada de fixture, não estado real |
| 08 main-router | Aciona um dos 7 filhos conforme ação estruturada |
| 09 qa | Executa 6 regressões diretamente no Code node |

## Testar sem n8n

Node.js 22 ou superior. Não é necessário instalar dependências, informar credenciais ou acessar rede.

```bash
npm test
npm run build
```

Os testes de orquestração cobrem 31 casos, incluindo datas inválidas, destinos desconhecidos, oferta inexistente, regra de confirmação, conflito de referência, cálculo de valores, roteamento com configuração ausente, integridade dos JSONs e execução dos códigos de ferramentas em uma VM JavaScript local. Os arquivos JSON são gerados pelo mesmo código testado em `src/domain.mjs`.

**Validação realizada:** 31 testes originais de orquestração e 26 testes do módulo complementar de precificação (57 no total) passaram localmente em Node.js 24.24.0. A primeira execução do [GitHub Actions](https://github.com/fakenmh/rental-agent-orchestration-lab/actions/runs/51463827397) foi concluída com sucesso. A [CI da versão com precificação](https://github.com/fakenmh/rental-agent-orchestration-lab/actions/runs/51500079251) também foi concluída com sucesso.

## Motor complementar de precificação

O módulo independente `src/pricing.mjs` demonstra regras fictícias de diária, blocos mensais, quilometragem, taxa de retorno, cartão e desconto Pix, com valores em centavos inteiros, validação de períodos e recibo discriminado. Os 26 testes adicionais verificam limites, arredondamento, opções e rejeição de entradas inválidas. Não altera os nove workflows acima, não grava em banco e não executa cobrança.

[Documentação técnica e exemplo de precificação →](docs/pricing.md)

## Importação em n8n (ambiente descartável)

A exportação usa nodes core e está inativa. Não há webhooks públicos, APIs, banco ou operações financeiras. O n8n não estava instalado neste ambiente de desenvolvimento, portanto a compatibilidade do runtime e a importação na GUI **não foram verificadas**; valide os nodes em uma instância isolada antes de usar.

1. Importe separadamente os sete JSONs **01–07** em `workflows/`. Salve cada workflow sem ativá-lo.
2. Importe `08-main-router.json`. Abra o node **Route action** e substitua apenas os valores `REPLACE_…` do mapa pelos IDs atribuídos pelo n8n aos sete filhos importados.
3. Confira o node **Call linked tool**: origem por banco de workflows, ID por expressão `{{ $json.workflowId }}`, aguardar conclusão. Se a interface exigir outro formato, remapeie para a versão disponível mantendo a transferência do item inteiro, com o campo `input`. Execute manualmente.
4. O node **Select demo request** contém um pedido de período fictício. Modifique seu JSON para outro caso, como o de `examples/request.json`. Os períodos são artificiais e a demo valida intervalos, não disponibilidade real nem "hoje".
5. Importe `09-qa.json` e execute manualmente. Esperam-se seis linhas com `pass: true`. Esse workflow testa regras de fixture em um único Code node, não substitui um teste end-to-end do roteador.
6. Nunca habilite uso real das ferramentas de pré-reserva/pagamento. Elas são demonstrações sem persistência.

Exemplo de requisição de checkout:

```json
{"action":"checkout","input":{
  "pickup":"2030-05-01T10:00:00Z",
  "dropoff":"2030-05-03T10:00:00Z",
  "locationId":"city-demo",
  "offerId":"eco-basic"
}}
```

A resposta esperada traz valor em centavos inteiros e `requiresConfirmation: true`. Selecionar/confirmar são etapas separadas; sem confirmação não há nem mesmo recibo fictício.

## Limites e próximos passos

- O roteador é determinístico e recebe uma intenção já estruturada; não é uma integração LLM, WhatsApp ou provedor de locação.
- A demo não simula histórico conversacional, estado durável, autenticação, concorrência distribuída nem persistência de reservas. Identificadores determinísticos e referências fictícias **não são provas de idempotência, autorização ou pagamento**.
- Em produção, usaria adaptadores de entrada, estado segregado por conversa, validação dos retornos do provedor, persistência transacional e reconciliação de chamadas ambíguas. Qualquer cobrança/booking exigiria autorização real e confirmação do sistema responsável.
- O repositório não contém material de clientes, prompts privados, credenciais ou endpoints de serviços reais.

## English summary

A dependency-free, synthetic vehicle-rental workflow orchestration lab: seven modular mock tools, one manual n8n router, and a QA workflow. The reproducible Node.js tests validate contracts, routing, generated Code node logic and confirmation guards. All results are synthetic; no actual availability, payment, reservation or external API is involved. GUI import/running n8n itself has not been verified.
