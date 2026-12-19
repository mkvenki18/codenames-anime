import { supabase } from "./supabase";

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
    .order("joined_at");
  if (error) throw new Error(error.message);
  return data;
}

// Adds the player to the lobby, or just refreshes their name if they are
// already in it (team and spymaster seat are kept, e.g. after a reload).
export async function joinLobby(code, playerId, name) {
  const { error } = await supabase
    .from(PLAYERS)
    .upsert({ lobby_code: code, player_id: playerId, name }, { onConflict: "lobby_code,player_id" });
  if (error) throw new Error(error.message);
}

export async function leaveLobby(code, playerId) {
  await supabase.from(PLAYERS).delete().eq("lobby_code", code).eq("player_id", playerId);
}

export async function kickPlayer(code, playerId) {
  return leaveLobby(code, playerId);
}

// team: 'blue' | 'red' | null ; spymaster: boolean
export async function setSeat(code, playerId, team, spymaster) {
  const { error } = await supabase
    .from(PLAYERS)
    .update({ team, is_spymaster: !!team && spymaster })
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
