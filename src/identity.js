// Player identity.
// The id lives in sessionStorage: it survives a reload of the same tab (so you
// keep your team/spymaster seat) but each tab is a separate player, which makes
// testing with several tabs easy. The username is remembered in localStorage.

const ID_KEY = "cna_player_id";
const NAME_KEY = "cna_username";

export function getPlayerId() {
  let id = sessionStorage.getItem(ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(ID_KEY, id);
  }
  return id;
}

// Used when rejoining a lobby to take back your previous (offline) seat.
export function setPlayerId(id) {
  sessionStorage.setItem(ID_KEY, id);
}

export function getSavedUsername() {
  return localStorage.getItem(NAME_KEY) || "";
}

export function saveUsername(name) {
  localStorage.setItem(NAME_KEY, name);
}
