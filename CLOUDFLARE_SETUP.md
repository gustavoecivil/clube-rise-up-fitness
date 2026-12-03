# Rise Up Fitness — ativação do álbum no Cloudflare

## Regra imutável
A aplicação pública permanece em **https://studio-rise-up.pages.dev/memorias/**.
Não altere o nome do projeto Pages, o domínio `studio-rise-up.pages.dev`, o caminho `/memorias/` nem o QR Code já impresso.

## Recursos necessários
No projeto Pages existente `studio-rise-up`, configure:

1. **D1**: crie um banco chamado `riseup-album`.
2. **R2**: crie um bucket privado chamado `riseup-album-photos`.
3. **Bindings do Pages Functions**:
   - D1 database binding: variável `DB` → banco `riseup-album`.
   - R2 bucket binding: variável `PHOTOS` → bucket `riseup-album-photos`.
4. **Secrets/variáveis de ambiente (Production e Preview)**:
   - `SESSION_SECRET`: segredo aleatório forte, com pelo menos 32 caracteres.
   - `ADMIN_PIN`: código privado de acesso da organização (mínimo 6 caracteres).
   Nunca coloque esses valores no GitHub ou no código-fonte.

## Criar tabelas no D1
No Cloudflare Dashboard, abra D1 → `riseup-album` → Console e execute o conteúdo de `schema.sql`.
Alternativamente, com Wrangler autenticado:
```bash
npx wrangler d1 execute riseup-album --remote --file=./schema.sql
```

## Deploy sem mudar o endereço
O projeto Pages deve continuar com o mesmo repositório e a mesma configuração de produção. A pasta `functions/` na raiz fornece os endpoints do Pages Functions; a pasta `memorias/` contém a interface PWA.
Primeiro valide o deploy de Preview. Só promova para Production depois de testar `/memorias/` e `/api/health`.

## Endpoints
- `GET /api/health`: verifica se D1, R2 e secrets estão vinculados.
- `POST /api/register`: cadastro de nome e WhatsApp, com consentimento.
- `POST /api/photos`: recebe até 8 fotos por envio, 15 MB por arquivo e 60 MB por envio.
- `GET /api/photos`: lista as fotografias publicadas.
- `GET /api/photos/:id/image`: entrega a imagem original.
- `POST /api/admin/login`: autentica a organização com ADMIN_PIN.
- `GET /api/admin/photos`: lista fotografias para administração.
- `GET /api/admin/participants`: lista privada de participantes e WhatsApps para exportação CSV.
- `PATCH /api/admin/photos/:id`: publica ou oculta uma fotografia.
- `DELETE /api/admin/photos/:id`: remove uma fotografia e seu objeto do R2.

## Privacidade e operação
- O WhatsApp não é retornado nos endpoints públicos do álbum.
- A tela de cadastro pede autorização explícita para identificação e publicação das fotos enviadas.
- As fotos são armazenadas no R2 privado e servidas pelo endpoint da aplicação.
- A organização pode ocultar ou excluir fotografias no painel administrativo.
- Não compartilhe ADMIN_PIN nem SESSION_SECRET.
