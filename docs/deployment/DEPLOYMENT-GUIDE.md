# Deployment Guide: meet-assistant.trelolabs.com

## Architecture

```
User → meet-assistant.trelolabs.com (443)
    → Host Nginx (SSL termination)
    → localhost:8080 (Docker frontend nginx)
    → /api, /socket.io → backend:3000 (Docker internal network)
```

## Prerequisites

- Docker & Docker Compose installed
- Nginx running on host (already configured for trelolabs.com)
- Let's Encrypt / Certbot available
- Deepgram API key

---

## Step 1: Configure Environment

Create `.env` in project root:

```bash
cd /home/shivaramgoud/projects/meet-assistant
cat > .env << 'EOF'
DEEPGRAM_API_KEY=your-deepgram-api-key-here
EOF
```

---

## Step 2: Update Docker Compose (Done)

Frontend now binds to `127.0.0.1:8080` instead of `0.0.0.0:80` to avoid conflict with host nginx.

Verify:
```bash
docker compose config
```

---

## Step 3: Deploy Nginx Site Config

```bash
# Copy config
sudo cp docs/deployment/nginx-meet-assistant.trelolabs.com \
     /etc/nginx/sites-available/meet-assistant.trelolabs.com

# Enable site
sudo ln -s /etc/nginx/sites-available/meet-assistant.trelolabs.com \
     /etc/nginx/sites-enabled/

# Test config
sudo nginx -t
```

---

## Step 4: Obtain SSL Certificate

```bash
# Dry run first
sudo certbot certonly --dry-run -d meet-assistant.trelolabs.com \
  --nginx --agree-tos --no-eff-email

# If dry run succeeds, obtain real certificate
sudo certbot certonly -d meet-assistant.trelolabs.com \
  --nginx --agree-tos --no-eff-email
```

If certbot fails with nginx plugin, use webroot:
```bash
sudo certbot certonly --webroot -w /var/www/certbot \
  -d meet-assistant.trelolabs.com --agree-tos --no-eff-email
```

---

## Step 5: Reload Nginx

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## Step 6: Start Meet Assistant

```bash
cd /home/shivaramgoud/projects/meet-assistant
docker compose up -d --build
```

Verify:
```bash
docker compose ps
docker compose logs -f backend
```

---

## Step 7: Test Endpoints

```bash
# Health check via domain
curl -s https://meet-assistant.trelolabs.com/health

# Should return: {"status":"ok","sessions":0}
```

---

## Maintenance

### Restart after code changes
```bash
cd /home/shivaramgoud/projects/meet-assistant
docker compose down
docker compose up -d --build
```

### View logs
```bash
# Backend
docker compose logs -f backend

# Frontend
docker compose logs -f frontend
```

### SSL Renewal
Certbot auto-renews. To manually renew:
```bash
sudo certbot renew --dry-run
```

---

## Security Notes

- Backend API is **not** exposed to the internet directly — only via host nginx → frontend nginx
- Frontend binds to `127.0.0.1:8080` so it's only reachable through nginx
- SSL terminates at host nginx
- WebSocket connections are proxied with proper upgrade headers
