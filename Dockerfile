FROM rust:1-bookworm AS engine
WORKDIR /work
COPY Cargo.toml Cargo.lock ./
COPY src/server.rs ./src/
RUN cargo build --locked --release --bin gatecraft

FROM node:24-bookworm-slim AS web
WORKDIR /work
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=engine /work/target/release/gatecraft /usr/local/bin/gatecraft
COPY --from=web /work/dist ./dist
ENV GATECRAFT_BIND=0.0.0.0:8319
EXPOSE 8319
USER 65532:65532
ENTRYPOINT ["gatecraft"]
