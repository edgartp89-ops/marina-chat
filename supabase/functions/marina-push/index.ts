// Marina Chat Web Push sender. Deploy: supabase functions deploy marina-push
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...)
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los inyecta Supabase.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
  const clean = (v: string) => v.trim().replace(/^["']|["']$/g, "").trim();
  const pub = clean(Deno.env.get("VAPID_PUBLIC_KEY") || "");
  const priv = clean(Deno.env.get("VAPID_PRIVATE_KEY") || "");
  let subject = clean(Deno.env.get("VAPID_SUBJECT") || "mailto:admin@bittowns.net");
  if (/^[^@\s]+@[^@\s]+$/.test(subject)) subject = "mailto:" + subject;
  let body: any = {};
  try { body = await req.json(); } catch { /* noop */ }

  if (body.action === "vapid") {
    return Response.json({ publicKey: pub }, { headers: cors });
  }
  if (body.action !== "send" || !pub || !priv) {
    return Response.json({ error: "not configured" }, { status: 400, headers: cors });
  }
  webpush.setVapidDetails(subject, pub, priv);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let q = db.from("marina_push_subscriptions").select("endpoint, role, subscription");
  if (body.target_role) q = q.eq("role", body.target_role);
  const { data: subs, error } = await q;
  if (error) return Response.json({ error: error.message }, { status: 500, headers: cors });

  // id único por envío: el SW lo usa como tag de notificación único para
  // que cada aviso alerte de nuevo en vez de actualizar el anterior.
  const pushId = (typeof body.id === "string" && body.id) ? body.id : crypto.randomUUID();
  const payload = JSON.stringify({
    id: pushId,
    sentAt: Date.now(),
    title: body.title || "🚨 Marina Chat",
    body: String(body.body || "Aviso prioritario").slice(0, 180),
    url: "https://marina.bittowns.net/",
  });
  let sent = 0, removed = 0, failed = 0; const errors: any[] = [];
  for (const s of subs || []) {
    if (!body.target_role && body.sender_role && s.role === body.sender_role) continue;
    try {
      // TTL 300 + urgency high: despierta el móvil bloqueado y aguanta
      // 5 min si está sin cobertura. Topic único: ningún aviso en cola
      // puede colapsar/reemplazar a otro en el push service.
      // Reintentos ante errores transitorios (429/5xx/red): 3 intentos.
      let lastErr: any = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await webpush.sendNotification(s.subscription, payload, {
            TTL: 300,
            urgency: "high",
            topic: pushId.replace(/-/g, "").slice(0, 32),
          });
          lastErr = null;
          break;
        } catch (e: any) {
          lastErr = e;
          const code = e && e.statusCode ? e.statusCode : 0;
          if (code === 404 || code === 410 || code === 400 || code === 401 || code === 403) break;
          if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 800));
        }
      }
      if (lastErr) throw lastErr;
      sent++;
    } catch (e: any) {
      failed++;
      errors.push({ role: s.role, statusCode: e && e.statusCode ? e.statusCode : null, message: String(e && e.message ? e.message : e).slice(0, 160) });
      if (e && (e.statusCode === 404 || e.statusCode === 410)) {
        await db.from("marina_push_subscriptions").delete().eq("endpoint", s.endpoint);
        removed++;
      }
    }
  }
  return Response.json({ sent, removed, failed, targeted: (subs || []).length, target_role: body.target_role || null, errors }, { headers: cors });
  } catch (e: any) {
    return Response.json({ error: "marina-push crash", detail: String(e && e.message ? e.message : e).slice(0, 300) }, { status: 500, headers: cors });
  }
});
