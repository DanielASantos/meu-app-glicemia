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

## Testes

```powershell
cd servidor; .\mvnw.cmd test        # usa um banco temporário no Docker
cd interface; npx ng test --watch=false
```
