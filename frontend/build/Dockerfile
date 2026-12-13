FROM nginx:1.27-alpine

ENV GATEWAY_UPSTREAM=gateway:8080

COPY build/nginx.conf /etc/nginx/templates/default.conf.template
COPY build/40-api-base.sh /docker-entrypoint.d/40-api-base.sh
RUN chmod +x /docker-entrypoint.d/40-api-base.sh

COPY assets /usr/share/nginx/html/assets
COPY css /usr/share/nginx/html/css
COPY js /usr/share/nginx/html/js
COPY admin /usr/share/nginx/html/admin
COPY index.html product.html cart.html checkout.html order.html login.html privacy.html /usr/share/nginx/html/
