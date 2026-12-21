import { useEffect, useRef, useState } from "react";
import { generateGame } from "./generateGame";
import { generateBooks } from "./generateBooks";
import { getPlayerId, getSavedUsername, saveUsername, setPlayerId } from "./identity";
import {
  claimSeat,
  createLobby,
  fetchLobby,
  kickPlayer,
  leaveLobby,
  mutateLobby,
  normalizeCode,
  randomizeTeams,
  normalizeName,
  setSeat,
} from "./lobbyApi";
import { useLobby } from "./useLobby";
import {
  createGameState,
  endGuessing,
  giveClue,
  revealCard,
  toggleMark,
} from "./gameLogic";
import Home from "./components/Home";
import Lobby, { getHostId, startProblems } from "./components/Lobby";
import Game from "./components/Game";
import NewGameModal from "./components/NewGameModal";
import "./App.css";

function readLobbyFromUrl() {
  const code = new URLSearchParams(window.location.search).get("lobby");
  return code ? normalizeCode(code) : "";
}

function setLobbyInUrl(code) {
  const url = new URL(window.location);
  url.search = "";
  if (code) url.searchParams.set("lobby", code);
  window.history.replaceState({}, "", url);
}

export default function App() {
  const urlCode = readLobbyFromUrl();
  const savedName = getSavedUsername();
  const [playerId, setPlayerIdState] = useState(getPlayerId);
  const [username, setUsername] = useState("");
  const [lobbyCode, setLobbyCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Reserve the username in the lobby (it must be unique there), then enter.
  async function enter(rawName, code) {
    const name = normalizeName(rawName);
    const id = await claimSeat(code, playerId, name);
    if (id !== playerId) {
      setPlayerId(id); // took back our previous offline seat
      setPlayerIdState(id);
    }
    saveUsername(name);
    setUsername(name);
    setLobbyCode(code);
    setLobbyInUrl(code);
  }

  async function handleCreate(name) {
    setBusy(true);
    setError(null);
    try {
      await enter(name, await createLobby());
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  async function handleJoin(name, rawCode) {
    const code = normalizeCode(rawCode);
    setBusy(true);
    setError(null);
    try {
      if (!(await fetchLobby(code))) throw new Error(`No lobby with code ${code}.`);
      await enter(name, code);
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  // Opening an invite link with a remembered username tries to join right away.
  const autoJoined = useRef(false);
  useEffect(() => {
    if (autoJoined.current || !urlCode || !savedName) return;
    autoJoined.current = true;
    handleJoin(savedName, urlCode);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleLeave() {
    const code = lobbyCode;
    // Unmount the lobby first so its subscription doesn't re-add us.
    setLobbyCode("");
    setLobbyInUrl("");
    if (code) await leaveLobby(code, playerId);
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <h1 className="logo">
            <span className="logo-jp">Anime</span>
            <span className="logo-en">Codenames</span>
          </h1>
          {lobbyCode && (
            <div className="game-id">
              Lobby <strong>{lobbyCode}</strong>
            </div>
          )}
        </div>
        {lobbyCode && (
          <div className="header-right">
            <span className="header-user">👤 {username}</span>
            <button className="btn btn-ghost" onClick={handleLeave}>
              Leave lobby
            </button>
          </div>
        )}
      </header>

      <main className="main">
        {lobbyCode ? (
          <LobbyRoom
            key={`${lobbyCode}:${playerId}`}
            code={lobbyCode}
            playerId={playerId}
            username={username}
            onLeave={handleLeave}
          />
        ) : (
          <div className="empty-state">
            {error && <div className="error">{error}</div>}
            <Home
              initialName={savedName}
              initialCode={urlCode}
              busy={busy}
              onCreate={handleCreate}
              onJoin={handleJoin}
            />
          </div>
        )}
      </main>
    </div>
  );
}

function LobbyRoom({ code, playerId, username, onLeave }) {
  const { lobby, players, online, me, error, loading, setLobby, refreshPlayers } = useLobby(code, playerId, username);
  const [showSettings, setShowSettings] = useState(false);
  const [starting, setStarting] = useState(false);
  const [randomizing, setRandomizing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);

  async function run(fn) {
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(e.message);
    }
  }

  // Apply a gameLogic move to the shared game, retrying if someone else wrote first.
  async function play(move) {
    if (busy) return;
    setBusy(true);
    await run(async () => {
      let moveError = null;
      const row = await mutateLobby(code, (current) => {
        if (current.status !== "playing" || !current.game) return null;
        try {
          const next = move(current.game);
          return next === current.game ? null : { game: next };
        } catch (e) {
          moveError = e; // e.g. the turn just changed under us
          return null;
        }
      });
      setLobby(row);
      if (moveError) throw moveError;
    });
    setBusy(false);
  }

  const isHost = getHostId(players) === playerId;

  async function handleStart({
    category,
    yearStart,
    yearEnd,
    difficulty,
    franchise,
    characterPool,
    genre,
    bookPool,
  }) {
    setShowSettings(false);
    if (!isHost) {
      setActionError("Only the host can start the game.");
      return;
    }
    setStarting("Generating board…");
    await run(async () => {
      const source = category === "books" ? "Open Library" : "AniList";
      const onWait = (s) =>
        setStarting(s > 0 ? `${source} is busy, retrying in ${s}s…` : "Generating board…");
      const generated =
        category === "books"
          ? await generateBooks(genre, bookPool, { onWait })
          : await generateGame(yearStart, yearEnd, difficulty, franchise, characterPool, { onWait });
      const startingTeam = Math.random() < 0.5 ? "blue" : "red";
      const row = await mutateLobby(code, (current) =>
        current.status === "playing"
          ? null // someone else started first
          : { status: "playing", game: createGameState(generated, startingTeam) }
      );
      setLobby(row);
    });
    setStarting(false);
  }

  async function handleRandomize() {
    if (!isHost) return;
    setRandomizing(true);
    const onlineIds = players.map((p) => p.player_id).filter((id) => online.has(id));
    await run(() => randomizeTeams(code, onlineIds).finally(refreshPlayers));
    setRandomizing(false);
  }

  async function handleBackToLobby() {
    setBusy(true);
    await run(async () => {
      const row = await mutateLobby(code, (current) =>
        current.status === "lobby" ? null : { status: "lobby", game: null }
      );
      setLobby(row);
    });
    setBusy(false);
  }

  if (error) {
    return (
      <div className="empty-state">
        <div className="error">{error}</div>
        <button className="btn btn-primary" onClick={onLeave}>Back to home</button>
      </div>
    );
  }

  if (loading || !lobby) {
    return (
      <div className="empty-state">
        <div className="empty-kanji spin">⏳</div>
        <p>Joining lobby…</p>
      </div>
    );
  }

  const playing = lobby.status === "playing" && lobby.game;

  return (
    <div className="room">
      {actionError && (
        <div className="error" onClick={() => setActionError(null)}>
          {actionError}
        </div>
      )}

      {playing ? (
        <Game
          game={lobby.game}
          players={players}
          online={online}
          me={me}
          busy={busy}
          onClue={(word, number) => play((g) => giveClue(g, me, word, number))}
          onReveal={(i) => play((g) => revealCard(g, me, i))}
          onMark={(i) => play((g) => toggleMark(g, me, i))}
          onEndGuessing={() => play((g) => endGuessing(g, me))}
          onBackToLobby={handleBackToLobby}
        />
      ) : (
        <Lobby
          code={code}
          players={players}
          online={online}
          me={me}
          starting={starting}
          randomizing={randomizing}
          onRandomize={handleRandomize}
          onSeat={(team, spy) => run(() => setSeat(code, playerId, team, spy).finally(refreshPlayers))}
          onKick={(id) => run(() => kickPlayer(code, id).finally(refreshPlayers))}
          onStart={() => isHost && startProblems(players).length === 0 && setShowSettings(true)}
        />
      )}

      {showSettings && isHost && (
        <NewGameModal onConfirm={handleStart} onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}
