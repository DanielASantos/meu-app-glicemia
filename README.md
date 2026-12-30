# Glicemia

App web para registro de glicemia. Veja [PROJETO.md](PROJETO.md) (o que é) e [ARQUITETURA.md](ARQUITETURA.md) (como é feito).

- `servidor/`: API em Java 25 com Quarkus
- `interface/`: telas em Angular
- `compose.yaml`: PostgreSQL para desenvolvimento, na porta 5433

## Rodar no computador

Requer JDK 25, Node.js 24 e Docker aberto. No PowerShell, a partir desta pasta:

**1. Banco**

```powershell
docker compose up -d --wait
```

**2. Servidor**, em um terminal. Ajuste o caminho do JDK 25, se for outro.

```powershell
cd servidor
$env:JAVA_HOME = "$HOME\.jdks\azul-25.0.4"
.\mvnw.cmd quarkus:dev
```

**3. Interface**, em outro terminal

```powershell
cd interface
npm install
npm start
```

Abra http://localhost:4200.

O e-mail e a senha do administrador estão em `servidor/.env`. Se o arquivo não existir, copie `.env.example` e edite. Esses valores só são usados para criar o primeiro administrador: mudá-los depois não altera a conta existente.

O registro offline funciona também assim, com a página já aberta. Abrir o app sem internet e instalá-lo exigem a versão de produção (`npx ng build`) servida por HTTPS ou em `localhost`.

## Gerar a versão de produção

Um único pacote, com a API e as telas no mesmo endereço. No PowerShell, a partir desta pasta e com o `JAVA_HOME` definido como acima:

```powershell
cd interface; npx ng build
cd ..\servidor; .\mvnw.cmd clean package -Dtelas
```

O resultado fica em `servidor/target/quarkus-app/` e inicia com `java -jar quarkus-run.jar`. A conexão com o banco vem das variáveis citadas em `application.properties`.

Sem `-Dtelas`, o pacote sai só com a API.

## Publicar

O app fica no Render e o banco no Neon. Os limites estão em [ARQUITETURA.md](ARQUITETURA.md).

**1. Banco:** no Neon, crie um projeto com PostgreSQL 17 na região AWS US East 1 (N. Virginia). Copie o endereço da conexão **direta**, sem `-pooler` no nome, porque a atualização do banco pelo Flyway precisa dela.

**2. App:** no Render, crie um Blueprint a partir deste repositório e preencha:

| Variável | Valor |
|---|---|
| `QUARKUS_DATASOURCE_JDBC_URL` | `jdbc:postgresql://ENDERECO/BANCO?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory` |
| `QUARKUS_DATASOURCE_USERNAME` e `QUARKUS_DATASOURCE_PASSWORD` | Usuário e senha do Neon, que não vão no endereço |
| `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` | Primeiro administrador. Use uma senha nova e forte |

**3. Depois do primeiro login:** apague `ADMIN_SENHA` no painel do Render. Ela só serve para criar a conta.

Para conferir se a imagem compila: `docker build -t glicemia .`

## Testes

```powershell
cd servidor; .\mvnw.cmd test        # usa um banco temporário no Docker
cd interface; npx ng test --watch=false
```
