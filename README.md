# Marina Chat — marina.bittowns.net

App PWA independent a l'arrel del subdomini (manifest scope `/`, service worker scope `/`), separada de Bit-Towns.

## Activació (gratis, una sola vegada)

1. GitHub: repo `edgartp89-ops/marina-chat` → Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save. Custom domain: `marina.bittowns.net` (ja hi ha el fitxer `CNAME`). Marca **Enforce HTTPS** quan GitHub ho permeti.
2. DNS on tens bittowns.net, afegeix aquest registre:
   - Tipus: `CNAME`
   - Nom/Host: `marina`
   - Valor/Destí: `edgartp89-ops.github.io`
   - TTL: automàtic o 3600
   - Proxy: si és Cloudflare, **DNS only** (núvol gris) fins que GitHub verifiqui el domini i emeti el certificat.
3. Espera la propagació (minuts a unes hores) i obre https://marina.bittowns.net a Chrome mòbil → Instal·lar aplicació. Ara és una app pròpia, no una drecera de Bit-Towns.
4. Push: obre l'app instal·lada, tria terminal (Room Service) i toca «Activar avisos push» per registrar la subscripció al nou origen. La taula, la Edge Function `marina-push` i les claus VAPID de Supabase ja existeixen; no cal SQL nou. Opcional: redesplegar la Edge Function amb la còpia de `supabase/functions/marina-push/index.ts` perquè l'URL de la notificació apunti al subdomini (sense redesplegar, l'URL antiga redirigeix igualment).

<!-- Pages rebuild trigger: 2026-12-15 23:05 CET -->
