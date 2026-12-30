# Definição do projeto: app de acompanhamento de glicemia

Última atualização: 30/12/2026

Como ler: **Decidido** veio da entrevista. **Proposto** é uma sugestão ainda não confirmada.

O desenho técnico está em [ARQUITETURA.md](ARQUITETURA.md).

## 1. Visão

App web para registrar a glicemia de forma rápida, no lugar do caderninho ou da planilha. Funciona no celular e no computador, em qualquer tamanho de tela.

**Critério de sucesso (proposto):** registrar uma medição básica (valor e momento) em até 15 segundos no celular.

## 2. Premissas decididas

| Tema | Decisão |
|---|---|
| Público | Uso pessoal e familiar, somente adultos. Não é um produto aberto ao público |
| Condições | Diabetes tipo 1 e tipo 2 |
| Entrada de dados | Digitação manual |
| Objetivo principal | Registro fácil |
| Acesso | Um login por pessoa, cada uma vê apenas os próprios dados. Contas criadas só por convite, enviado por um administrador |
| Valores fora da faixa | Só destaque por cor, sem aviso nem texto de orientação, inclusive abaixo de 54 mg/dL |
| Registro sem glicemia | Não permitido. Insulina, refeição, remédios e notas só entram junto com uma medição |
| Metas | Padrão inicial, editável por pessoa. Sem meta para "ao deitar" e "outro" |
| Sem internet | Permite registrar offline e sincroniza depois |
| Custo mensal | Zero, usando planos gratuitos |
| Tecnologia | Java com Quarkus no servidor, Angular com TypeScript na interface, banco PostgreSQL, app instalável (ver seção 7) |

## 3. Conceitos básicos

- **Glicemia:** quantidade de glicose no sangue. No Brasil, é medida em mg/dL.
- **Glicosímetro:** aparelho que mede a glicemia com uma gota de sangue do dedo.
- **Hipoglicemia:** glicose baixa, abaixo de 70 mg/dL. Abaixo de 54 é mais séria e exige ação imediata.
- **Hiperglicemia:** glicose alta.
- **Insulina:** hormônio que reduz a glicose no sangue. A *basal* age lentamente ao longo do dia; a *rápida* (ou bolus) é usada nas refeições e correções.
- **Carboidratos:** nutrientes que mais elevam a glicemia, como os de pão, arroz, massas e doces.
- **Tipo 1:** o corpo produz pouca ou nenhuma insulina. Exige insulina diária e, em geral, várias medições por dia.
- **Tipo 2:** o corpo responde mal à insulina. Tratado com hábitos, comprimidos e, às vezes, insulina.

**O que isso implica:** quem tem tipo 1 pode registrar várias vezes ao dia, e quem tem tipo 2 pode nunca usar insulina. Por isso, os campos além do valor devem ser opcionais e não atrapalhar o registro básico.

## 4. Escopo da primeira versão

### Registro

| Campo | Obrigatório | Detalhes |
|---|---|---|
| Glicemia | Sim | Número inteiro em mg/dL |
| Data e hora | Sim | Preenchidas com o momento atual, editáveis |
| Momento | Sim | Jejum, antes da refeição, depois da refeição, ao deitar, outro |
| Insulina | Não | Tipo (basal ou rápida) e dose em unidades |
| Refeição | Não | Descrição e carboidratos em gramas |
| Remédios | Não | Nome e dose |
| Notas | Não | Atividade física, sintomas, doença etc. |

A pessoa pode editar e excluir os próprios registros.

### Consulta

- **Lista por dia**, com os valores coloridos conforme a faixa.
- **Gráfico simples** de 7, 14, 30 ou 90 dias, com a faixa-meta ao fundo.
- **Resumo** do período: média, menor valor, maior valor e percentual de medições na faixa.

### Conta

- Criação de conta somente por convite, enviado por um administrador.
- Login individual e recuperação de acesso.
- Configuração das metas pessoais.

## 5. Faixas e cores

Valores iniciais, baseados em referências comuns para adultos que não estão grávidas. Cada pessoa deve ajustá-los conforme a orientação do seu médico.

| Momento | Meta inicial |
|---|---|
| Jejum e antes da refeição | 80 a 130 mg/dL |
| 1 a 2 horas depois do início da refeição | Abaixo de 180 mg/dL |
| Ao deitar e outro | Sem meta |

**Regras decididas**

- A cor "baixo" começa abaixo de 70 em qualquer momento. Assim, um valor de 70 a 79 antes de comer não é confundido com hipoglicemia.
- A cor vem sempre com um rótulo curto ("Baixo", "Na faixa", "Alto"), para quem não distingue cores.
- **Proposto:** em "ao deitar" e "outro", valores abaixo de 70 e leituras "LO" aparecem como "Baixo", e leituras "HI" como "Alto". Os demais ficam em cor neutra. Nenhuma medição desses momentos entra no percentual na faixa.

## 6. Requisitos gerais

- **Telas:** projetar primeiro para celular e adaptar para tablet e computador.
- **Offline:** o registro é salvo no aparelho e enviado quando a conexão voltar. O app mostra o que ainda não foi sincronizado. O primeiro login exige internet.
- **Privacidade:** dados de saúde são sensíveis segundo a LGPD. Usar conexão segura, isolar os dados por conta no servidor e não usar ferramentas de publicidade.
- **Validação:** pedir confirmação para valores incomuns, para evitar erros de digitação. **Proposto:** prever também as leituras "LO" e "HI", que o glicosímetro mostra quando o valor está fora do que consegue medir.
- **Idioma:** português do Brasil.

## 7. Tecnologia

- **Decidido:** Java com Quarkus no servidor.
- **Decidido:** Angular com TypeScript na interface.
- **Decidido:** banco de dados PostgreSQL.
- **Decidido:** app web instalável (PWA). Como o Quarkus roda no servidor, o registro offline fica a cargo do Angular, que guarda os dados no navegador e os sincroniza depois.
- **Decidido:** hospedagem gratuita, com o app no Render e o banco no Neon, ambos na Virgínia (EUA). Sem cartão cadastrado, passar do limite suspende o serviço em vez de gerar cobrança.
- **Atenção à hospedagem:** planos gratuitos costumam ter pouca memória. O Quarkus pode ser compilado como executável nativo, que consome menos memória e inicia mais rápido, mas a compilação é mais demorada.

## 8. Fora da primeira versão

- Cálculo ou sugestão de dose de insulina. **Não deve entrar sem avaliação clínica e regulatória.**
- Diagnóstico ou orientação de tratamento.
- Integração com sensores contínuos e importação de arquivos.
- Acesso de cuidador ou médico aos dados de outra pessoa.
- Lembretes e notificações a familiares.
- Registro de insulina, refeição ou remédio sem medição de glicemia.
- Exportação em PDF ou CSV.
- Metas específicas para diabetes gestacional.

## 9. Riscos

| Risco | Como tratar |
|---|---|
| A cor sozinha pode não transmitir a gravidade de um valor muito baixo | Risco aceito: decidido não exibir aviso. Reavaliar se o público mudar |
| Planos gratuitos podem pausar o serviço ou não incluir backup | Limites conferidos em 30/12/2026 (ver ARQUITETURA.md). Fazer uma cópia diária do banco fora do provedor |
| Dados de saúde ficam em servidores nos EUA | Risco aceito ao escolher o Render, que não tem região no Brasil. Reavaliar se o público mudar |
| O Render não recomenda o plano gratuito para produção | Aceito para uso familiar. O registro offline cobre as pausas |
| O mesmo registro editado offline em dois aparelhos | Definir uma regra de conflito, como manter a edição mais recente |
| Aparelho compartilhado expõe dados guardados offline | Apagar os dados locais ao sair da conta, após sincronizar |

## 10. Perguntas em aberto

Nenhuma no momento.
