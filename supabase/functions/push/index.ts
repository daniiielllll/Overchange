import webpush from "npm:web-push@3.6.7";
import { JWT } from "npm:google-auth-library@9.14.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";

const env = (k: string) => Deno.env.get(k)!;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC"), env("VAPID_PRIVATE"));

type Extra = Record<string, string>;
const LABELS: Extra = { yes: "Yes", later: "Later", no: "No", nice: "Nice", want_to_try: "Want to try" };
const CHOICES: Record<string, string[]> = { get_drink: ["yes", "no", "later"], look_what_i_got: ["nice", "want_to_try"], want_one: ["yes", "no", "later"] };
const RO: Extra = { yes: "Da", later: "Mai târziu", no: "Nu", nice: "Fain", want_to_try: "Vreau să încerc",
  get_drink: "Mergem după o doză?", look_what_i_got: "Uite ce am luat", want_one: "Vrei să-ți iau și ție una?" };
const cors = { "Access-Control-Allow-Origin": "*" };

/* Proves a reply button belongs to this ping and recipient, without a sign-in. */
async function sign(text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("PUSH_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function send(d: { token: string; kind: string }, title: string, body: string, extra: Extra = {}) {
  let gone = false;
  if (d.kind == "web") {
    try {
      const sent = await webpush.sendNotification(JSON.parse(d.token), JSON.stringify({ title, body, ...extra }));
      console.log("web result", sent.statusCode);
    } catch (e) {
      gone = [404, 410].includes((e as { statusCode: number }).statusCode);
    }
  } else {
    const sa = JSON.parse(env("FCM_SERVICE_ACCOUNT"));
    const auth = new JWT({ email: sa.client_email, key: sa.private_key, scopes: ["https://www.googleapis.com/auth/firebase.messaging"] });
    const { token } = await auth.getAccessToken();
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token: d.token, data: { title, body, ...extra }, android: { priority: "HIGH" } } }),
    });
    console.log("fcm result", res.status, await res.text());
    gone = res.status == 404;
  }
  if (gone) await db.from("push_devices").delete().eq("token", d.token);
}

Deno.serve(async (req) => {
  const msg = await req.json().catch(() => ({}));
  if (msg.type == "reply") {
    const { ping, user, reply, sig } = msg;
    if (sig !== await sign(`${ping}.${user}`)) return new Response("no", { status: 401, headers: cors });
    const { data: hit, error } = await db.from("friend_pings").update({ reply, status: "replied", replied_at: new Date().toISOString() }).eq("id", ping).eq("recipient_id", user).eq("status", "open").gt("expires_at", new Date().toISOString()).select("id");
    if (error) console.log("reply error", error.message);
    return new Response(error || !hit?.length ? "error" : "ok", { status: error ? 500 : hit?.length ? 200 : 409, headers: cors });
  }
  const got = (req.headers.get("x-push-secret") ?? "").trim();
  const want = (Deno.env.get("PUSH_SECRET") ?? "").trim();
  if (!want || got != want) {
    console.log("password mismatch. header length:", got.length, "secret length:", want.length);
    return new Response("no", { status: 401 });
  }
  const { type, record } = msg;
  if (type == "streak") {
    const { data } = await db.rpc("due_reminders");
    await Promise.all((data ?? []).map((d: { token: string; kind: string; lang?: string }) => send(d, "Overcharge", d.lang == "ro" ? "Seria ta se termină la miezul nopții." : "Your day streak ends at midnight.", { type: "streak" })));
  } else if (type == "INSERT" || (type == "UPDATE" && record.status == "replied")) {
    const reply = type == "UPDATE";
    const from = reply ? record.recipient_id : record.sender_id;
    const to = reply ? record.sender_id : record.recipient_id;
    const { data: who } = await db.from("profiles").select("display_name").eq("id", from).single();
    const { data, error } = await db.from("push_devices").select("token,kind,lang").eq("user_id", to);
    console.log("devices for recipient:", data?.length, error?.message ?? "");
    const words: Record<string, string> = { get_drink: "Wanna get a drink?", look_what_i_got: "Look what I got", want_one: "Want me to buy you one?" };
    const sig = reply ? "" : await sign(`${record.id}.${to}`);
    await Promise.all((data ?? []).map((d) => {
      const ro = d.lang == "ro";
      const word = (w: string) => (ro ? RO[w] : LABELS[w]);
      const body = reply
        ? `${ro ? "Răspuns" : "Replied"}: ${word(record.reply)}`
        : ro ? RO[record.kind] : words[record.kind];
      const extra: Extra = reply ? { type: "ping" } : {
        url: `${env("SUPABASE_URL")}/functions/v1/push`, ping: record.id, user: to, sig,
        fail: ro ? "Răspunsul nu s-a trimis. Deschide aplicația." : "Reply not sent. Open the app.",
        replies: CHOICES[record.kind].map((r) => `${r}:${word(r)}`).join(","),
      };
      return send(d, who?.display_name || (ro ? "Prieten" : "Friend"), body, extra);
    }));
  }
  return new Response("ok");
});
