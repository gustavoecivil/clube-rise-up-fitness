# Festa Natalina 2026 — publicação no Cloudflare Pages

## Regras imutáveis
- Endereço impresso no QR Code: **https://studio-rise-up.pages.dev/memorias/**
- Não alterar: domínio, nome do projeto Pages (`studio-rise-up`), caminho `/memorias/`, QR Code, DNS.
- A página institucional da raiz (`/`) é publicada exatamente como está hoje (`index.html`, igual à branch `main`).
- É um **site** responsivo: sem manifest, sem service worker, sem instalação. Se algum celular tiver o
  service worker do protótipo antigo, o próprio site o remove ao abrir.

## Estrutura
| Pasta / arquivo | Função |
|---|---|
| `memorias/` | Site da festa (início, cadastro, missões, álbum, estúdio) e `memorias/admin/` (painel) |
| `functions/api/` | APIs (Pages Functions). `_routes.json` limita as Functions a `/api/*` (economiza cota) |
| `schema.sql` | Tabelas do D1 |
| `wrangler.toml` | Bindings `DB` (D1) e `PHOTOS` (R2) |
| `scripts/build.mjs` | Monta `dist/` (raiz institucional + `/memorias/` + `_headers` + `_routes.json`) |
| `scripts/build_frame.py` | Gera a camada da moldura oficial a partir da arte aprovada (`design/`) |

## Passo a passo (uma vez)
1. **Habilitar o R2** na conta: Dashboard Cloudflare → R2 → *Enable/Purchase R2* (o plano gratuito inclui 10 GB;
   a Cloudflare pode pedir um meio de pagamento para ativar).
2. Criar os recursos:
   ```bash
   npx wrangler d1 create riseup-album          # copie o database_id para o wrangler.toml
   npx wrangler r2 bucket create riseup-album-photos
   npx wrangler d1 execute riseup-album --remote --file=./schema.sql
   ```
3. Secrets (nunca no código):
   ```bash
   npx wrangler pages secret put SESSION_SECRET --project-name studio-rise-up   # 64 caracteres aleatórios
   npx wrangler pages secret put ADMIN_PIN --project-name studio-rise-up        # código da organização (mín. 6)
   ```
4. Publicar **primeiro em prévia** (não afeta o endereço impresso):
   ```bash
   npm ci && npm run vendor && npm run build
   npx wrangler pages deploy --branch previa-festa
   ```
   Testar `https://previa-festa.studio-rise-up.pages.dev/memorias/` e `/api/health` (deve responder `{"ready":true}`).
5. Só com autorização expressa: produção
   ```bash
   npx wrangler pages deploy --branch main
   ```
   Depois, abrir https://studio-rise-up.pages.dev/memorias/ e https://studio-rise-up.pages.dev/ (raiz institucional).

## Painel da organização
`https://studio-rise-up.pages.dev/memorias/admin/` — entra com o `ADMIN_PIN`.
Participantes (nome e WhatsApp), fotos por missão, ocultar/publicar, excluir foto, excluir participante com
todas as fotos (pedido de exclusão), exportar CSV (Excel), estatísticas.

## Limites e custos estimados
- Original preservado: até 30 MB por foto; 80 fotos por convidado; 5.000 no total. Prévia JPEG (≤1600 px) só para visualização.
- R2: 10 GB grátis. Ex.: 1.500 fotos × 4 MB ≈ 6 GB (grátis). Acima disso ≈ US$ 0,015/GB/mês. Sem custo de tráfego de saída.
- Functions: 100 mil requisições/dia grátis (cada miniatura do álbum é 1 requisição). Folga ampla para uma festa.
- D1: plano gratuito suficiente.
- Detecção de rostos roda no celular do convidado (MediaPipe servido pelo próprio site, ~15 MB baixados só ao usar o estúdio). Nenhum serviço pago de IA.

## Segurança e privacidade
- Sessões em cookie `HttpOnly`, `Secure`, `SameSite=Lax`, assinadas com HMAC. Álbum e imagens só para convidados cadastrados.
- WhatsApp nunca sai nas APIs públicas; só no painel e no CSV.
- Uploads validados pela assinatura real do arquivo (JPEG/PNG/WebP/HEIC/HEIF/AVIF); imagens servidas com `nosniff` e CSP `sandbox`.
- Bloqueio de requisições de outros sites (Origin/Sec-Fetch-Site); PIN com comparação em tempo constante e limite de 8 tentativas/15 min por IP.
- CSP restritiva em `/memorias/*` (tudo servido pelo próprio site, nenhum CDN de terceiros).

## Testes
```bash
npm test                 # unitários (validações, sessão, missões, ausência de PWA, segredos)
npm run dev              # servidor local com D1/R2 emulados (requer .dev.vars com SESSION_SECRET e ADMIN_PIN)
npm run db:local         # cria as tabelas no D1 local
npm run test:e2e         # navegador real: cadastro → missões → envio → álbum → estúdio → painel → segurança
```
