import { useCallback, useEffect, useRef, useState } from "react";
import { closeChannel, openChannel } from "./supabase";
import { fetchLobby, fetchPlayers, joinLobby } from "./lobbyApi";

// Live view of one lobby: the lobby row, its players, and who is online.
export function useLobby(code, playerId, username) {
  const [lobby, setLobbyState] = useState(null);
  const [players, setPlayers] = useState([]);
  const [online, setOnline] = useState(() => new Set());
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const usernameRef = useRef(username);
  usernameRef.current = username;

  // Never go back to an older version (a late realtime event can arrive after
  // the response of our own write).
  const setLobby = useCallback((row) => {
    if (!row) return;
    setLobbyState((prev) => (!prev || row.version >= prev.version ? row : prev));
  }, []);

  const refreshPlayers = useCallback(async () => {
    try {
      const list = await fetchPlayers(code);
      // If we got removed (e.g. kicked while our connection dropped), rejoin.
      if (!list.some((p) => p.player_id === playerId)) {
        await joinLobby(code, playerId, usernameRef.current);
        setPlayers(await fetchPlayers(code));
      } else {
        setPlayers(list);
      }
    } catch (e) {
      setError(e.message);
    }
  }, [code, playerId]);

  const refreshLobby = useCallback(async () => {
    try {
      const row = await fetchLobby(code);
      if (!row) setError("Lobby not found. Check the code and try again.");
      else setLobby(row);
    } catch (e) {
      setError(e.message);
    }
  }, [code, setLobby]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setLobbyState(null);
    setPlayers([]);

    (async () => {
      try {
        const row = await fetchLobby(code);
        if (cancelled) return;
        if (!row) {
          setError("Lobby not found. Check the code and try again.");
          setLoading(false);
          return;
        }
        setLobby(row);
        await joinLobby(code, playerId, usernameRef.current);
        if (cancelled) return;
        setPlayers(await fetchPlayers(code));
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
      if (!cancelled) setLoading(false);
    })();

    const topic = `lobby:${code}`;
    let channel = null;

    (async () => {
      const ch = await openChannel(topic, { config: { presence: { key: playerId } } });
      if (cancelled) {
        closeChannel(topic, ch);
        return;
      }
      channel = ch;
      ch.on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "codenames_lobbies", filter: `code=eq.${code}` },
        (payload) => setLobby(payload.new)
      )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "codenames_players" },
          (payload) => {
            const row = payload.new?.lobby_code ? payload.new : payload.old;
            if (row?.lobby_code === code) refreshPlayers();
          }
        )
        .on("presence", { event: "sync" }, () => {
          setOnline(new Set(Object.keys(ch.presenceState())));
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            await ch.track({ player_id: playerId });
            // Catch up on anything missed while (re)connecting.
            refreshLobby();
            refreshPlayers();
          }
        });
    })();

    return () => {
      cancelled = true;
      if (channel) closeChannel(topic, channel);
    };
  }, [code, playerId, setLobby, refreshLobby, refreshPlayers]);

  const me = players.find((p) => p.player_id === playerId) || null;

  return { lobby, players, online, me, error, loading, setLobby, refreshPlayers };
}
