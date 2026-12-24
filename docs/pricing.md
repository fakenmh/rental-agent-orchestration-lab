# Laboratório de precificação de locações / Rental pricing laboratory

Extensão independente do demo de orquestração. Ilustra como separar regras monetárias determinísticas do agente conversacional, mantendo a cotação auditável e a IA fora da aritmética. Todos os valores, tarifas e condições abaixo são fictícios e não representam regras comerciais ou preços reais.

## Arquitetura proposta

```mermaid
flowchart LR
    A[Pedido estruturado / subworkflow] --> B[Validação de período e campos]
    B --> C[Cálculo em centavos]
    C --> D[Recibo discriminado]
    D --> E[Resposta simulada]
    D -. integração futura .-> F[Adaptador de persistência não implementado]
```

O módulo `src/pricing.mjs` expõe `calculatePricing(input)`. É uma função pura, determinística e sem dependências. O fluxo acima descreve o desenho de integração: **não foi adicionado um workflow n8n novo**. Nenhuma API, banco, gateway, reserva, persistência ou evento financeiro real é acionado. A camada de persistência é propositalmente omitida.

## Contrato de entrada

| Campo | Tipo | Regra ilustrativa |
| --- | --- | --- |
| pickup / dropoff | string | ISO UTC com segundos e sufixo Z, datas válidas e devolução posterior à retirada |
| billingMode | string | daily ou monthly, escolhido explicitamente |
| extraKm | inteiro | Opcional, 0 a 10.000; quilometragem adicional pré-contratada |
| differentReturnLocation | boolean | Opcional, padrão false; indica taxa única de retorno diferente |
| paymentMethod | string | card ou pix |

Campos desconhecidos são rejeitados, inclusive tentativas de substituir diretamente uma tarifa. As datas representam instantes UTC, sem inferência sobre calendário local ou horário comercial. Na demonstração, uma unidade diária corresponde a cada bloco de 24 horas iniciado, com limite de 365 dias faturáveis.

## Tabela fictícia de cálculo

| Item | Valor |
| --- | ---: |
| Diária | 12.000 centavos |
| Bloco mensal (30 diárias faturáveis) | 240.000 centavos |
| Quilômetro extra | 175 centavos |
| Transferência (taxa única) | 8.500 centavos |
| Cartão | Sem ajuste |
| Pix | Desconto de 300 pontos-base (3%) sobre o subtotal |

O modo mensal exige no mínimo 30 diárias faturáveis. A cada bloco completo de 30, aplica-se a tarifa mensal; o restante é cobrado como diária. Não há escolha automática de regime. Não existe mês-calendário, tolerância, franquia implícita, parcelamento, juros, caução, tributo ou tabela dinâmica nesta simulação.

Todos os preços são inteiros em centavos. O desconto Pix é arredondado ao centavo mais próximo (empates para cima), e aplicado após a soma dos itens. O resultado inclui quantidade, preço unitário e valor de cada item, subtotal, desconto, total, moeda e versão fictícia da tarifa.

A função sempre marca `simulation: true` e `externalWrite: false`; em caso de sucesso, `paid: false` e `reserved: false`. Um resultado bem-sucedido é apenas uma proposta de preço, não comprovação de pagamento, autorização ou reserva.

## Executar

A partir da raiz do repositório, com Node.js 22 ou 24:

```bash
node --test test/pricing.test.mjs
node --input-type=module -e "import {readFileSync} from 'node:fs'; import {calculatePricing} from './src/pricing.mjs'; console.log(JSON.stringify(calculatePricing(JSON.parse(readFileSync('./examples/pricing-request.json'))),null,2))"
```

O exemplo mensal de 32 dias, 50 km extras, taxa de retorno e Pix produz:

| Componente | Valor em BRL |
|---|---:|
| 1 bloco mensal | R$ 2.400,00 |
| 2 diárias restantes | R$ 240,00 |
| 50 km extras | R$ 87,50 |
| Taxa de retorno | R$ 85,00 |
| Subtotal | R$ 2.812,50 |
| Desconto Pix | − R$ 84,38 |
| **Total simulado** | **R$ 2.728,12** |

Os testes cobrem datas impossíveis, períodos invertidos, arredondamento de duração e desconto, limites de quantidade, métodos de pagamento, diárias versus blocos mensais, adulteração do preço e invariantes do recibo.

## Como integrar futuramente

Mantenha o cálculo em uma ferramenta determinística de cotação. Valide o pedido, execute a função em um ambiente isolado e apresente somente o recibo retornado; em caso de erro, peça correção do campo sem inventar preço. Uma implementação real deve separar cálculo, persistência e confirmação de transações: o cálculo não faz nenhuma dessas duas últimas ações. Uma gravação futura exigiria controle de acesso, validação das tarifas no servidor e idempotência; somente o provedor poderia confirmar pagamento ou reserva.

A ferramenta de período do orquestrador original continua com seu limite demonstrativo de 30 dias. Este módulo usa seu próprio limite de 365 dias e não altera o comportamento ou a contagem de workflows existentes. Integrá-lo ao roteador requer uma decisão explícita sobre os limites do contrato e testes da integração; o import/runtime n8n desta extensão não foi testado.

## English summary

This independent pricing lab implements deterministic rental quoting using wholly fictional tariffs, strict UTC date validation, integer-cent accounting, daily or 30-day monthly blocks, optional extra mileage and transfer fee, and illustrative card/Pix treatment. It produces an itemized quote, not a transaction. Node.js tests run without dependencies; no external calls, database writes or n8n deployment are performed.
