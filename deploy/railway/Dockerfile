FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY AyeezBlog-Frontend/package*.json front/
COPY AyeezBlog-AdminPanel/package*.json admin/
RUN npm ci --prefix front --no-fund --no-audit && npm ci --prefix admin --no-fund --no-audit
COPY AyeezBlog-AuthUI/ AyeezBlog-AuthUI/
COPY AyeezBlog-Frontend/ front/
COPY AyeezBlog-AdminPanel/ admin/
RUN npm run typecheck --prefix front && npm test --prefix front && npm run build --prefix front \
    && npm run typecheck --prefix admin && npm test --prefix admin && npm run build --prefix admin

FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY AyeezBlog-Backend/ ./
RUN mvn -B -ntp verify

FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends nginx-light \
    && rm -rf /var/lib/apt/lists/* && ln -sf /dev/stderr /var/log/nginx/error.log \
    && install -d -o 10001 -g 10001 -m 700 /app
WORKDIR /app
COPY --from=ui /ui/front/dist/ /site/
COPY --from=ui /ui/admin/dist/ /site/admin/
COPY --from=build /src/blog-server/target/blog-server-0.0.1-SNAPSHOT.jar /app/app.jar
COPY deploy/railway/nginx.conf /app/nginx.conf
COPY --chmod=0755 deploy/railway/start.sh /app/start.sh
COPY deploy/prod/runtime/runtime-config.yml /app/runtime-config.yml
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["/app/start.sh"]
