# Deploy Bulldog Games on Oracle Cloud (Always Free)

Everything here stays at $0 on the Always Free tier. The card Oracle asks for at signup is
identity verification only — do not upgrade to Pay As You Go and do not create paid resources.

## 1. Create the VM

1. Sign up at <https://www.oracle.com/cloud/free/> and pick the **home region** closest to you.
2. Console → **Compute → Instances → Create instance**.
3. Name: `bulldog-games`.
4. Image: **Canonical Ubuntu 24.04**.
5. Shape: **Ampere → VM.Standard.A1.Flex**, **2 OCPUs / 12 GB** (all of the Always Free ARM allowance).
   If ARM capacity is unavailable, retry later or use `VM.Standard.E2.1.Micro` (AMD, 1 GB RAM — slower but it runs).
6. Networking: accept the default VCN with a **public subnet**, and make sure **Assign a public IPv4 address** is on.
7. Add your **SSH public key** (or let Oracle generate a key pair and download the private key).
8. Boot volume: the default is fine and sits inside the 200 GB Always Free storage.
9. Create it, then note the **public IP address**.

## 2. Open ports 80 and 443

Two places block traffic by default.

**a) VCN security list** — Console → Networking → Virtual Cloud Networks → your VCN →
Security Lists → Default Security List → **Add Ingress Rules**:

- Source `0.0.0.0/0`, IP protocol TCP, destination port range `80`
- Source `0.0.0.0/0`, IP protocol TCP, destination port range `443`
- Optional: UDP `443` for HTTP/3

**b) The instance firewall** — SSH in and run:

```bash
sudo iptables -L INPUT --line-numbers
# Insert the rules above the final REJECT line (6 is correct on a stock Oracle Ubuntu image):
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

If `netfilter-persistent` is missing: `sudo apt install -y iptables-persistent` and re-run the save.

## 3. Point a free domain at it

Service workers (needed by Scramjet) only run over HTTPS, so use a hostname rather than the bare IP.

1. Go to <https://www.duckdns.org>, sign in, and create a subdomain, e.g. `bulldoggames`.
2. Set its **current IP** to the VM's public IPv4 and save.
3. Check from your machine: `dig +short bulldoggames.duckdns.org` → should print the VM IP.

## 4. Install Docker

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker --version
```

## 5. Put the project on the server

```bash
git clone https://github.com/seantrg/bulldog-games.git
cd bulldog-games
```

(No Git? Copy the folder up with `scp -r ./bulldog-games ubuntu@YOUR_IP:/home/ubuntu/`.)

## 6. Configure the domain

```bash
cp .env.example .env
nano .env     # set DOMAIN=bulldoggames.duckdns.org
```

## 7. Start it

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f caddy
```

The first build takes a few minutes. Caddy requests a Let's Encrypt certificate automatically once
DNS points at the box and ports 80/443 are reachable.

## 8. Verify

```bash
curl -I https://bulldoggames.duckdns.org
curl -s https://bulldoggames.duckdns.org/healthz
```

Then in a browser: the library loads and plays a game, and **Anything** opens a site such as
`https://example.com` through Scramjet.

## 9. Day-to-day

```bash
docker compose logs -f app caddy     # logs
docker compose restart               # restart
git pull && docker compose up -d --build   # update
```

Both containers use `restart: unless-stopped`, so they come back after a reboot.

## Notes

- **Idle reclamation:** Oracle may reclaim an Always Free VM if, for 7 days, 95th-percentile CPU is
  under 20%, network under 20%, and (on ARM) memory under 20%. Real traffic prevents it; take an
  occasional console snapshot of the boot volume anyway.
- **ARM capacity:** A1 instances are often unavailable in popular regions. Retry, or use the AMD micro shape.
- **Nothing else is billable here.** Don't create extra block volumes, don't enable Pay As You Go,
  and stay at 2 OCPU / 12 GB total on ARM.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Site times out, nothing in Caddy logs | Ports 80/443 still blocked — repeat step 2, both parts |
| Caddy certificate errors | DNS not pointing at the VM yet, or port 80 blocked |
| `502` from Caddy | `docker compose logs app`; app may still be building/starting |
| Proxy page fails only | Browser needs `https://`, not the IP; check `docker compose logs app` for Bare errors |
| ARM instance won't create | Capacity exhausted in that region, retry or switch to AMD micro |
