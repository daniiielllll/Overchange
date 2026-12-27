# Notification setup
1. Supabase SQL editor: run supabase/push_migration.sql.
2. `npx web-push generate-vapid-keys`. Put the public key in VAPID_PUBLIC in BOTH push.js copies.
3. Firebase: create a project, add an Android app with your applicationId. From google-services.json copy into
   app/src/main/res/values/firebase.xml as <string> entries: google_app_id (mobilesdk_app_id),
   gcm_defaultSenderId (project_number), google_api_key (current_key), project_id.
4. Firebase > Project settings > Service accounts: generate a private key. Never commit it.
5. Secrets: `supabase secrets set VAPID_PUBLIC=... VAPID_PRIVATE=... VAPID_SUBJECT=mailto:you@example.com PUSH_SECRET=<long random> FCM_SERVICE_ACCOUNT="$(cat key.json)"`
6. `supabase functions deploy push --no-verify-jwt`
7. Database > Webhooks: on friend_pings, Insert and Update, call the push function, add header x-push-secret.
8. Integrations > Cron: hourly (`0 * * * *`), HTTP POST to the function, same header, body {"type":"streak"}.
