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
  const pub = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const priv = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@bittowns.net";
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

  const payload = JSON.stringify({
    title: body.title || "🚨 Marina Chat",
    body: String(body.body || "Aviso prioritario").slice(0, 180),
    url: "https://marina.bittowns.net/",
  });
  let sent = 0, removed = 0, failed = 0; const errors: any[] = [];
  for (const s of subs || []) {
    if (!body.target_role && body.sender_role && s.role === body.sender_role) continue;
    try {
      await webpush.sendNotification(s.subscription, payload, { TTL: 300, urgency: "high" });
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
});
