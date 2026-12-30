# Imagem de produção: compila as telas e o servidor e os entrega juntos.
# Usada pelo Render. Para testar no computador, veja "Publicar" no README.

FROM node:24-slim AS telas
WORKDIR /app/interface
ENV NG_CLI_ANALYTICS=false
COPY interface/package.json interface/package-lock.json ./
RUN npm ci
COPY interface/ ./
RUN npx ng build

FROM maven:3-eclipse-temurin-25 AS servidor
WORKDIR /app/servidor
COPY servidor/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY servidor/src ./src
COPY --from=telas /app/interface/dist/interface/browser /app/interface/dist/interface/browser
RUN mvn -B -q package -Dtelas -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=servidor /app/servidor/target/quarkus-app/ ./
RUN useradd --system --no-create-home glicemia
USER glicemia
# Ajustes para 512 MB de memória e pouca CPU: menos memória e início mais rápido.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=50 -XX:+UseSerialGC -XX:TieredStopAtLevel=1"
EXPOSE 8080
CMD ["java", "-jar", "quarkus-run.jar"]
