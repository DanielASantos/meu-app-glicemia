# Arquitetura: app de acompanhamento de glicemia

Última atualização: 30/12/2026

Este documento descreve como construir o que está definido em [PROJETO.md](PROJETO.md). As escolhas técnicas abaixo são propostas, exceto as já decididas lá.

## 1. Visão geral

```
Navegador (celular ou computador)          Servidor gratuito
+-------------------------------+          +------------------+      +------------+
| Angular (PWA)                 |  HTTPS   | Quarkus          |      | PostgreSQL |
| IndexedDB: cópia local e fila | <------> | API REST         | <--> |            |
+-------------------------------+          | arquivos Angular |      +------------+
                                           +------------------+
```

- **Uma única publicação:** o Quarkus entrega a API e os arquivos do Angular no mesmo endereço. Isso simplifica o login e ocupa só um serviço gratuito. Endereços que só existem no Angular, como `/historico`, recebem a página inicial. Só os arquivos com código no nome ficam em cache; os demais são conferidos a cada acesso, para as atualizações chegarem logo.
- **Local primeiro:** as telas leem e gravam no IndexedDB, o banco de dados do navegador. A sincronização acontece em segundo plano, com o app aberto.
- **Cores e resumo calculados no Angular:** assim funcionam offline, com a regra em um só lugar. Mudar a meta recalcula também o histórico.

## 2. Tecnologias

| Parte | Escolha |
|---|---|
| API | Quarkus REST, com Hibernate Validator |
| Acesso ao banco | Hibernate ORM com Panache |
| Evolução do banco | Flyway |
| Interface | Angular, com o suporte oficial a PWA |
| Banco local | IndexedDB, com a biblioteca Dexie |
| Testes | JUnit e REST Assured no servidor, Playwright nas telas |

Versões adotadas na etapa 1: Java 25 (LTS), Quarkus 3.40 (LTS), Angular 22 e PostgreSQL 17.

## 3. Modelo de dados

**usuario:** `id`, `nome`, `email` (único), `senha_hash`, `papel` (ADMIN ou USUARIO), `ativo`, `revisao_atual`

**sessao:** `token_hash`, `usuario_id`, `expira_em`

**link_acesso:** `id`, `tipo` (CONVITE ou NOVA_SENHA), `token_hash`, `usuario_id` (só para nova senha), `criado_por`, `expira_em`, `usado_em`

**meta** (uma por usuário): `usuario_id`, `limite_baixo` (70), `pre_min` (80), `pre_max` (130), `pos_max` (180)

**medicao**

| Campo | Observação |
|---|---|
| `id` | UUID gerado no aparelho, para poder criar offline |
| `usuario_id` | Definido pelo servidor a partir do login, nunca pelo que o navegador envia |
| `valor_mg_dl` | Inteiro. Vazio somente quando `leitura` é LO ou HI |
| `leitura` | NORMAL, LO ou HI |
| `medido_em`, `fuso` | Instante e fuso do aparelho, para o registro aparecer no dia certo |
| `momento` | JEJUM, ANTES_REFEICAO, DEPOIS_REFEICAO, AO_DEITAR, OUTRO |
| `insulina_basal`, `insulina_rapida` | Opcionais, em unidades, aceitam meia unidade |
| `refeicao`, `carboidratos_g` | Opcionais |
| `notas` | Opcional |
| `editado_em` | Hora da edição no aparelho |
| `excluido` | Exclusão lógica, para que os outros aparelhos saibam dela. O conteúdo da medição é apagado |
| `revisao` | Número crescente por usuário, definido pelo servidor |

**medicao_remedio:** `medicao_id`, `ordem`, `nome`, `dose`

## 4. Regras de classificação

Aplicadas nesta ordem:

1. LO, ou valor abaixo de `limite_baixo`: **Baixo**.
2. HI: **Alto**.
3. Jejum ou antes da refeição: acima de `pre_max` é **Alto**; caso contrário, **Na faixa**.
4. Depois da refeição: a partir de `pos_max` é **Alto**; caso contrário, **Na faixa**.
5. Ao deitar ou outro: cor neutra, sem rótulo.

Valores entre `limite_baixo` e `pre_min` (70 a 79, no padrão) contam como **Na faixa**. `pre_min` serve como referência visual no gráfico.

**Resumo:** LO e HI não entram na média, no menor nem no maior valor, por não terem número, mas entram no percentual na faixa. "Ao deitar" e "outro" entram na média, mas não no percentual. A tela mostra quantas medições cada número considera.

**Período:** os últimos 7, 14, 30 ou 90 dias, contando hoje. Cada medição conta no dia em que foi feita, no fuso em que foi feita, como no histórico. A média é arredondada para mg/dL inteiro. O percentual é arredondado, mas só mostra 0% ou 100% quando é exato. As medições ainda não enviadas já entram.

**Gráfico:** a faixa de `pre_min` a `pre_max` fica ao fundo, com linhas tracejadas em `limite_baixo` e `pos_max`. Além da cor, a forma do ponto indica a faixa: triângulo para baixo, círculo, triângulo para cima e círculo vazado sem meta. LO e HI ficam nas bordas da escala. Os mesmos valores aparecem numa lista abaixo do gráfico.

**Digitação:** aceitar de 10 a 999 mg/dL e pedir confirmação abaixo de 40 ou acima de 400. A confirmação pergunta só se o número está correto, sem orientação de saúde.

## 5. Telas

1. **Entrar**
2. **Criar conta ou nova senha**, aberta por um link
3. **Nova medição** (tela inicial): valor com teclado numérico, momento em botões, data e hora já preenchidas. Os opcionais ficam recolhidos em "Adicionar detalhes"
4. **Histórico:** lista por dia, com edição, exclusão e sinal de pendente de envio
5. **Análise:** gráfico e resumo de 7, 14, 30 ou 90 dias
6. **Configurações:** metas pessoais e, para o administrador, acesso à Administração. "Sair" fica no topo de todas as telas
7. **Administração:** gerar links e desativar contas

No celular, o menu fica embaixo. Em telas maiores, fica na lateral.

## 6. Sincronização offline

1. Ao salvar, o registro vai para o IndexedDB e entra na fila de envio, na mesma transação.
2. O app sincroniza ao abrir, ao voltar ao primeiro plano, quando a conexão retorna e após cada registro. Não depende de sincronização com o app fechado, que nem todos os navegadores oferecem.
3. Primeiro envia a fila, depois busca tudo que tem `revisao` maior que a última recebida.
4. Reenviar o mesmo registro não cria duplicata, porque o `id` vem do aparelho.
5. **Conflito:** vale o `editado_em` mais recente. O servidor limita horários no futuro à sua própria hora.
6. O servidor incrementa `revisao_atual` na mesma transação da gravação, para nenhum aparelho perder alterações.

**Cuidados**
- Sessão expirada não apaga registros pendentes nem impede de registrar: o app mostra um aviso. O envio continua após um novo login da mesma conta.
- O aparelho informa a conta dona dos dados no cabeçalho `X-Conta`. Se a sessão for de outra pessoa, o servidor recusa com 409, para uma medição nunca ir para a conta errada.
- Entrar com outra conta apaga os dados da anterior, exceto o que falta enviar, que fica guardado sem aparecer.
- Uma medição recusada pelo servidor não segura as outras. Ela fica sinalizada no histórico, para correção.
- Sair da conta exige conexão e apaga os dados locais. Se houver pendências, o app tenta enviar e avisa antes de apagar.
- As metas podem ser consultadas offline, mas só alteradas com conexão.
- O navegador pode limpar dados locais em alguns casos. O app pede armazenamento persistente e recomenda a instalação.

## 7. API

| Método e caminho | Uso |
|---|---|
| `POST /api/sessao`, `DELETE /api/sessao` | Entrar e sair |
| `GET /api/eu` | Dados da conta |
| `POST /api/links/usar` | Criar conta ou definir nova senha |
| `GET /api/medicoes?desde={revisao}` | Buscar alterações |
| `PUT /api/medicoes/{id}` | Criar, editar ou excluir (com `excluido`) |
| `GET /api/metas`, `PUT /api/metas` | Metas pessoais |
| `POST /api/admin/links` | Gerar convite ou link de nova senha |
| `GET /api/admin/usuarios`, `PATCH /api/admin/usuarios/{id}` | Listar e desativar contas |

## 8. Segurança e privacidade

- Senhas com ao menos 10 caracteres, guardadas com bcrypt.
- Sessão de 30 dias em cookie `HttpOnly`, `Secure` e `SameSite=Strict`. Contra CSRF, pedidos que alteram dados exigem o cabeçalho `X-Glicemia`.
- Toda consulta é filtrada pelo usuário logado, com testes que tentam acessar dados de outra conta.
- O administrador gerencia contas, mas **não vê medições de ninguém pelo app**. Quem administra o banco de dados tem acesso técnico a elas.
- Links de uso único e com validade: 7 dias para convite, 1 hora para nova senha. O token vai depois do `#` no endereço, para não aparecer em logs de acesso.
- Um novo link de nova senha cancela o anterior. Trocar a senha ou desativar a conta encerra as sessões abertas.
- Convites criam apenas contas comuns. O administrador não pode desativar a própria conta.
- Limite de 10 tentativas de login por e-mail a cada 15 minutos.
- Logs sem valores de saúde, senhas ou tokens.
- O primeiro administrador é criado por variáveis de ambiente na primeira execução.

**Sem serviço de e-mail:** o administrador gera o link e o envia por onde preferir, como WhatsApp. Evita um serviço extra, mas a recuperação de senha depende do administrador.

## 9. Etapas de desenvolvimento

| Etapa | Entrega | Pronta quando |
|---|---|---|
| 1. Base (concluída em 18/12/2026) | Quarkus, Angular e PostgreSQL rodando no computador, login do administrador | O administrador entra e sai |
| 2. Registro (concluída em 18/12/2026) | Criar, editar, excluir e listar por dia, com cores e confirmação. Ainda online | O fluxo principal funciona no celular e no computador |
| 3. Contas (concluída em 21/12/2026) | Convites, nova senha e metas pessoais | Duas contas funcionam sem uma ver os dados da outra |
| 4. Offline (concluída em 21/12/2026) | Instalação, IndexedDB e sincronização | Registros feitos em modo avião chegam ao servidor sem perda nem duplicata |
| 5. Análise (concluída em 21/12/2026) | Gráfico e resumo | Os números conferem com um conjunto de dados conhecido |
| 6. Publicação (em andamento) | Angular entregue pelo Quarkus, provedor gratuito, HTTPS e backup | O app funciona pela internet e um backup foi restaurado com sucesso |

Na etapa 2, o registro já usa `id` gerado no aparelho e `revisao`, para a etapa 4 não exigir mudança no banco.

## 10. Publicação

**App no Render, banco no Neon**, ambos na Virgínia (EUA), para ficarem próximos. O Render monta a imagem a partir do `Dockerfile` e das definições do `render.yaml`.

| Limite gratuito (conferido em 30/12/2026) | Render | Neon |
|---|---|---|
| Recursos | 512 MB de memória, cerca de 0,1 CPU | 1 GB por projeto, 100 CU-horas por mês |
| Tráfego mensal | 5 GB | 5 GB por projeto |
| Sem uso | Dorme após 15 minutos | Suspende após 5 minutos |
| Backup | Não se aplica | Volta até 6 horas, sem cópias agendadas |

- **Conexões:** as paradas são fechadas antes de o Neon suspender, e a espera por uma nova é de até 20 segundos.
- **Java tradicional por enquanto:** com 0,1 CPU e 512 MB simulados no computador, o app usou cerca de 160 MB, iniciou em 60 a 70 segundos e levou de 6 a 17 segundos no login. O cache AOT do Java quase não mudou o início.

**A decidir**
- Executável nativo, se a espera ao acordar incomodar no uso real. Ele deve reduzir o início, mas não necessariamente o login, em que pesa o cálculo da senha.
- Como fazer e guardar a cópia diária do banco. Nunca no repositório, que é público.
