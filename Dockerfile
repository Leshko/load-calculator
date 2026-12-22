FROM nginx:1.27-alpine

LABEL org.opencontainers.image.title="Load Calculator" \
      org.opencontainers.image.description="What goes on the bar: plate loading calculator" \
      org.opencontainers.image.source="https://github.com/Leshko/load-calculator"

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html manifest.json sw.js icon-192.png icon-512.png /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
