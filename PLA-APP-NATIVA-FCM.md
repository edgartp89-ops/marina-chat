# Marina Chat — pla d'app nativa mínima Android amb FCM

## Per què
El push web (VAPID) amb pantalla bloquejada no és garantible: Android Doze i
les capes d'Honor/TCL retarden o maten Chrome en segon pla encara que el
servidor enviï bé (urgency high + TTL + topic únic ja aplicats). WhatsApp
sona sempre perquè usa FCM (Firebase Cloud Messaging) amb prioritat alta,
el canal natiu de Google. Una app nativa mínima amb FCM és l'única via
que garanteix l'avís bloquejat com WhatsApp.

Mentrestant, la via web fiable és el **mode terminal fix** ja implementat:
pantalla sempre encendida (Wake Lock) + app en primer pla + alarma en
temps real. Per a un terminal fix de Room Service això ja sona sempre.

## Què es construiria (mínim)
- App Android fina: WebView a pantalla completa carregant
  https://marina.bittowns.net/ (mateix xat, zero duplicar lògica).
- FirebaseMessagingService: rep FCM prioritat alta, mostra notificació
  amb so/vibració propis i botó OÍDO, encara amb app tancada/bloquejada.
- En obrir, l'app registra el token FCM a Supabase (taula nova
  `marina_fcm_tokens`: token, role, updated_at; mateix patró RLS anon
  insert/update sense select).
- L'Edge Function `marina-push` afegeix enviament FCM HTTP v1 als tokens
  del rol, a més del web push actual (conviuen).
- Opcional després: foreground service amb sirena llarga fins OÍDO.

## Costos
- Firebase/FCM: **0 €** (pla Spark gratuït, FCM sense límit pràctic).
- Instal·lació directa (APK) als mòbils de l'hotel: **0 €**, sense
  Google Play ni revisió. Cal permetre "instal·lar apps desconegudes"
  un cop per mòbil.
- Google Play (opcional, només si es vol publicar): 25 $ únics de compte
  de desenvolupador + verificació d'identitat de l'Ed + proves tancades.
  Per a ús intern no cal.

## Passos
1. L'Ed crea projecte Firebase gratuït (console.firebase.google.com),
   afegeix app Android `net.bittowns.marina` i baixa `google-services.json`.
2. Muse construeix el projecte Android (Kotlin, WebView + FCM) al repo
   `marina-chat` (carpeta `android/`) i genera l'APK signat.
3. SQL a Supabase: taula `marina_fcm_tokens` (Muse el prepara, l'Ed l'executa).
4. Secret nou a Supabase: compte de servei Firebase (JSON) per enviar FCM
   des de l'Edge Function; Muse actualitza la funció, l'Ed la redesplega.
5. Instal·lar l'APK als mòbils Room Service, obrir, triar terminal,
   acceptar notificacions, bateria sense restriccions per a l'app.
6. Prova: mòbil bloquejat, app tancada, prioritari des de cuina → ha de
   sonar com WhatsApp, als dos mòbils alhora.

## Límits honestos
- Mòbil apagat o sense cobertura: res no arriba fins que torna (FCM
  guarda el missatge amb TTL).
- Honor/TCL també poden retarden FCM si l'app està en estalvi extrem;
  amb bateria sense restriccions i prioritat alta és el canal més fiable
  que existeix a Android, el mateix de WhatsApp.
- iPhone quedaria amb web push PWA (funciona instal·lada) o app iOS
  separada (99 $/any Apple); no inclòs en aquest pla mínim.
