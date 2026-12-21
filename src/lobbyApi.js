import { closeChannel, openChannel, supabase } from "./supabase";

const LOBBIES = "codenames_lobbies";
const PLAYERS = "codenames_players";

// No 0/O/1/I/L so codes are easy to read out loud.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 5;

function randomCode() {
  let code = "";
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return code;
}

export function normalizeCode(code) {
  return code.trim().toUpperCase();
}

// Usernames: trimmed, inner whitespace collapsed; compared case-insensitively.
export function normalizeName(name) {
  return name.trim().replace(/\s+/g, " ");
}

const nameKey = (name) => normalizeName(name).toLowerCase();

export const NAME_TAKEN = "NAME_TAKEN";

function nameTakenError(name) {
  const e = new Error(`Someone in this lobby is already called "${name}". Pick another username.`);
  e.code = NAME_TAKEN;
  return e;
}

export async function createLobby() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const { error } = await supabase.from(LOBBIES).insert({ code });
    if (!error) return code;
    if (error.code !== "23505") throw new Error(error.message); // 23505 = code already taken
  }
  throw new Error("Could not create a lobby, please try again.");
}

export async function fetchLobby(code) {
  const { data, error } = await supabase.from(LOBBIES).select("*").eq("code", code).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchPlayers(code) {
  const { data, error } = await supabase
    .from(PLAYERS)
    .select("*")
    .eq("lobby_code", code)
    .order("joined_at")
    .order("player_id");
  if (error) throw new Error(error.message);
  return data;
}

// Adds the player to the lobby, or just refreshes their name if they are
// already in it (team and spymaster seat are kept, e.g. after a reload).
export async function joinLobby(code, playerId, name) {
  const { error } = await supabase
    .from(PLAYERS)
    .upsert(
      { lobby_code: code, player_id: playerId, name, last_active: new Date().toISOString() },
      { onConflict: "lobby_code,player_id" }
    );
  if (error) {
    // The only other unique constraint on this table is the per-lobby name.
    if (error.code === "23505") throw nameTakenError(name);
    throw new Error(error.message);
  }
}

// Is this player currently connected to the lobby? Joins the lobby's presence
// channel briefly (without announcing ourselves) and looks for them. If we
// can't tell in time, assume they are online so nobody's seat gets taken.
async function isPlayerOnline(code, playerId, timeoutMs = 4000) {
  const topic = `lobby:${code}`;
  const channel = await openChannel(topic, {
    config: { presence: { key: `probe-${crypto.randomUUID()}` } },
  });
  return new Promise((resolve) => {
    let done = false;
    const finish = (online) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      closeChannel(topic, channel).then(() => resolve(online));
    };
    const timer = setTimeout(() => finish(true), timeoutMs);
    channel
      .on("presence", { event: "sync" }, () => finish(playerId in channel.presenceState()))
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") finish(true);
      });
  });
}

// Take a seat in a lobby under `name`. Returns the player id to use:
// - your own id if the name is free (or already yours),
// - the id of an OFFLINE player with that name, so rejoining after closing
//   the tab gives you your old seat back (same team / spymaster role).
// Throws a NAME_TAKEN error if an online player already has the name.
export async function claimSeat(code, playerId, rawName) {
  const name = normalizeName(rawName);
  const players = await fetchPlayers(code);
  const holder = players.find((p) => nameKey(p.name) === nameKey(name));

  let id = playerId;
  if (holder && holder.player_id !== playerId) {
    if (await isPlayerOnline(code, holder.player_id)) throw nameTakenError(holder.name);
    id = holder.player_id;
    // Drop any other seat this tab had in the same lobby under a different name.
    if (players.some((p) => p.player_id === playerId)) await leaveLobby(code, playerId);
  }
  await joinLobby(code, id, name);
  return id;
}

export async function leaveLobby(code, playerId) {
  await supabase.from(PLAYERS).delete().eq("lobby_code", code).eq("player_id", playerId);
}

export async function kickPlayer(code, playerId) {
  return leaveLobby(code, playerId);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Host action: shuffle the given (online) players into two even teams with a
// random spymaster each. Everyone else in the lobby ends up without a team.
export async function randomizeTeams(code, playerIds) {
  const order = shuffle(playerIds);
  const half = Math.random() < 0.5 ? Math.ceil(order.length / 2) : Math.floor(order.length / 2);
  const teams = { blue: order.slice(0, half), red: order.slice(half) };
  const now = new Date().toISOString();

  // 1. Clear every spymaster seat and team first, so the one-spymaster-per-team
  //    rule can't trip while seats are being reassigned.
  const { error } = await supabase
    .from(PLAYERS)
    .update({ team: null, is_spymaster: false })
    .eq("lobby_code", code);
  if (error) throw new Error(error.message);

  // 2. Seat everyone. The first player of each team (random, since the order
  //    is shuffled) is spymaster, as long as the team has someone to guess.
  const updates = [];
  for (const [team, ids] of Object.entries(teams)) {
    ids.forEach((id, i) => {
      updates.push(
        supabase
          .from(PLAYERS)
          .update({ team, is_spymaster: i === 0 && ids.length >= 2, last_active: now })
          .eq("lobby_code", code)
          .eq("player_id", id)
      );
    });
  }
  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed) throw new Error(failed.error.message);
}

// team: 'blue' | 'red' | null ; spymaster: boolean
export async function setSeat(code, playerId, team, spymaster) {
  const { error } = await supabase
    .from(PLAYERS)
    .update({ team, is_spymaster: !!team && spymaster, last_active: new Date().toISOString() })
    .eq("lobby_code", code)
    .eq("player_id", playerId);
  if (error) {
    if (error.code === "23505") throw new Error("That team already has a spymaster.");
    throw new Error(error.message);
  }
}

// Read-modify-write on the lobby row with optimistic concurrency.
// `transform(lobby)` returns the fields to change ({ status, game }), or null
// to abort. If someone else wrote in between, re-read and try again.
export async function mutateLobby(code, transform) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const current = await fetchLobby(code);
    if (!current) throw new Error("This lobby no longer exists.");
    const changes = transform(current);
    if (!changes) return current;

    const { data, error } = await supabase
      .from(LOBBIES)
      .update({ ...changes, version: current.version + 1, updated_at: new Date().toISOString() })
      .eq("code", code)
      .eq("version", current.version)
      .select();
    if (error) throw new Error(error.message);
    if (data.length) return data[0];
  }
  throw new Error("Too many people clicking at once, please try again.");
}
