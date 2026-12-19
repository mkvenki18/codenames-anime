import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_PUBLIC_SUPABASE_URL;
const anonKey = import.meta.env.VITE_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Supabase is not configured: copy .env.example to .env and set VITE_PUBLIC_SUPABASE_URL and VITE_PUBLIC_SUPABASE_ANON_KEY."
  );
}

export const supabase = createClient(url, anonKey);

// supabase.channel(topic) hands back an existing channel with the same topic
// if one is still in its list, even one that is still closing. Reusing a
// closing channel silently breaks subscriptions, so wait for any previous
// channel on the same topic to be fully gone before opening a new one.
const closing = new Map(); // topic -> Promise

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openChannel(topic, params) {
  await closing.get(topic);
  for (let i = 0; i < 20; i++) {
    if (!supabase.getChannels().some((c) => c.topic === `realtime:${topic}`)) break;
    await sleep(50);
  }
  return supabase.channel(topic, params);
}

export function closeChannel(topic, channel) {
  const done = supabase.removeChannel(channel).catch(() => {});
  closing.set(topic, done);
  done.finally(() => {
    if (closing.get(topic) === done) closing.delete(topic);
  });
  return done;
}
