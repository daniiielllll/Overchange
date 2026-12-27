import webpush from "npm:web-push@3.6.7";
import { JWT } from "npm:google-auth-library@9.14.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";

const env = (k: string) => Deno.env.get(k)!;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC"), env("VAPID_PRIVATE"));

async function send(d: { token: string; kind: string }, title: string, body: string) {
  let gone = false;
  if (d.kind == "web") {
    try {
      await webpush.sendNotification(JSON.parse(d.token), JSON.stringify({ title, body }));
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
      body: JSON.stringify({ message: { token: d.token, notification: { title, body }, android: { priority: "HIGH" } } }),
    });
    gone = res.status == 404;
  }
  if (gone) await db.from("push_devices").delete().eq("token", d.token);
}

Deno.serve(async (req) => {
  if (req.headers.get("x-push-secret") != env("PUSH_SECRET")) return new Response("no", { status: 401 });
  const { type, record } = await req.json();
  if (type == "streak") {
    const { data } = await db.rpc("due_reminders");
    await Promise.all((data ?? []).map((d: { token: string; kind: string }) => send(d, "Overcharge", "Your day streak ends at midnight.")));
  } else if (type == "INSERT" || (type == "UPDATE" && record.status == "replied")) {
    const reply = type == "UPDATE";
    const from = reply ? record.recipient_id : record.sender_id;
    const to = reply ? record.sender_id : record.recipient_id;
    const { data: who } = await db.from("profiles").select("display_name").eq("id", from).single();
    const { data } = await db.from("push_devices").select("token,kind").eq("user_id", to);
    const words: Record<string, string> = { get_drink: "Wanna get a drink?", look_what_i_got: "Look what I got", want_one: "Want me to buy you one?" };
    const body = reply ? `Replied: ${String(record.reply).replaceAll("_", " ")}` : words[record.kind];
    await Promise.all((data ?? []).map((d) => send(d, who?.display_name || "Friend", body)));
  }
  return new Response("ok");
});
