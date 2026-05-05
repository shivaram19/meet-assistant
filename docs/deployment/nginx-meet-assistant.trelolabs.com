# Nginx configuration for meet-assistant.trelolabs.com
# Place this file at: /etc/nginx/sites-available/meet-assistant.trelolabs.com
# Then symlink: ln -s /etc/nginx/sites-available/meet-assistant.trelolabs.com /etc/nginx/sites-enabled/
# Finally: sudo nginx -t && sudo systemctl reload nginx

# HTTP — redirect to HTTPS + ACME challenge
server {
    listen 80;
    server_name meet-assistant.trelolabs.com;

    # ACME challenge for Let's Encrypt renewal
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    # Redirect all HTTP to HTTPS
    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS — reverse proxy to Docker frontend
server {
    listen 443 ssl http2;
    server_name meet-assistant.trelolabs.com;

    # SSL certificates (adjust paths after certbot run)
    ssl_certificate /etc/letsencrypt/live/meet-assistant.trelolabs.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/meet-assistant.trelolabs.com/privkey.pem;

    # SSL security hardening
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_timeout 1d;
    ssl_session_cache shared:SSL:50m;

    # HSTS — force HTTPS for 6 months
    add_header Strict-Transport-Security "max-age=15768000; includeSubDomains; preload" always;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Hide nginx version
    server_tokens off;

    # Frontend SPA + API proxy (Docker frontend nginx handles /api and /socket.io internally)
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket support for Socket.io
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }
}
