import { useState } from "react";
import { FRANCHISES } from "../franchises";
import { CHARACTER_POOLS, DEFAULT_POOL } from "../generateGame";
import { BOOK_GENRES, BOOK_POOLS, DEFAULT_BOOK_POOL } from "../generateBooks";
import "./NewGameModal.css";

const CURRENT_YEAR = new Date().getFullYear();

// A row of big selectable buttons. options: [[value, label, hint], ...]
function OptionButtons({ title, options, value, onChange }) {
  return (
    <div className="difficulty-select">
      <span className="presets-label">{title}</span>
      <div className="difficulty-options">
        {options.map(([v, label, hint]) => (
          <button
            key={v}
            type="button"
            className={`difficulty-btn ${value === v ? "active" : ""}`}
            onClick={() => onChange(v)}
          >
            <span className="difficulty-label">{label}</span>
            {hint && <span className="difficulty-hint">{hint}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

const poolOptions = (pools) => Object.entries(pools).map(([v, { label, hint }]) => [v, label, hint]);

export default function NewGameModal({ onConfirm, onClose }) {
  const [category, setCategory] = useState("anime"); // 'anime' | 'books'
  const [yearStart, setYearStart] = useState(1990);
  const [yearEnd, setYearEnd] = useState(2005);
  const [difficulty, setDifficulty] = useState("normal");
  const [franchise, setFranchise] = useState(FRANCHISES[0].id);
  const [pool, setPool] = useState(DEFAULT_POOL);
  const [genre, setGenre] = useState(BOOK_GENRES[0].id);
  const [bookPool, setBookPool] = useState(DEFAULT_BOOK_POOL);
  const [error, setError] = useState(null);
  const books = category === "books";
  const singleAnime = !books && difficulty === "franchise";
  const yearRange = !books && !singleAnime;

  function handleConfirm() {
    if (yearRange) {
      if (yearStart >= yearEnd) {
        setError("Start year must be before end year");
        return;
      }
      if (yearEnd - yearStart < 5) {
        setError("Choose at least a 5 years period");
        return;
      }
    }
    onConfirm({
      category,
      yearStart,
      yearEnd,
      difficulty,
      franchise: singleAnime ? franchise : null,
      characterPool: pool,
      genre,
      bookPool,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Game settings</h2>

        <OptionButtons
          title="Cards"
          options={[
            ["anime", "🎌 Anime", "Anime characters"],
            ["books", "📚 Books", "Book covers"],
          ]}
          value={category}
          onChange={(v) => { setCategory(v); setError(null); }}
        />

        {books ? (
          <>
            <p className="modal-sub">Every card is a book cover, picked from the most-read books on Open Library.</p>
            <label className="franchise-select">
              <span className="presets-label">Genre</span>
              <select value={genre} onChange={(e) => setGenre(e.target.value)}>
                {BOOK_GENRES.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </label>
            <OptionButtons title="Books" options={poolOptions(BOOK_POOLS)} value={bookPool} onChange={setBookPool} />
          </>
        ) : (
          <>
            <p className="modal-sub">
              {singleAnime
                ? "Every character on the board comes from the anime you pick."
                : "Choose the period you want anime characters from."}
            </p>
            <OptionButtons
              title="Mode"
              options={[
                ["casual", "Casual", "Only popular anime"],
                ["normal", "Normal", "Moderately popular included"],
                ["hardcore", "Hardcore", "No filter, anything goes"],
                ["franchise", "Single anime", "One series only"],
              ]}
              value={difficulty}
              onChange={(v) => { setDifficulty(v); setError(null); }}
            />

            {singleAnime ? (
              <>
                <label className="franchise-select">
                  <span className="presets-label">Anime</span>
                  <select value={franchise} onChange={(e) => setFranchise(e.target.value)}>
                    {FRANCHISES.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </label>
                <OptionButtons title="Characters" options={poolOptions(CHARACTER_POOLS)} value={pool} onChange={setPool} />
              </>
            ) : (
              <>
                <div className="year-inputs">
                  <label>
                    <span>From</span>
                    <input
                      type="number"
                      min="1960"
                      max={CURRENT_YEAR}
                      value={yearStart}
                      onChange={(e) => setYearStart(parseInt(e.target.value))}
                    />
                  </label>
                  <span className="year-sep">→</span>
                  <label>
                    <span>To</span>
                    <input
                      type="number"
                      min="1960"
                      max={CURRENT_YEAR}
                      value={yearEnd}
                      onChange={(e) => setYearEnd(parseInt(e.target.value))}
                    />
                  </label>
                </div>

                <div className="presets">
                  <span className="presets-label">Presets</span>
                  {[
                    ["80s", 1980, 1989],
                    ["90s", 1990, 1999],
                    ["2000s", 2000, 2009],
                    ["2010s", 2010, 2019],
                    ["Recent", 2020, CURRENT_YEAR],
                  ].map(([label, s, e]) => (
                    <button
                      key={label}
                      className="preset-btn"
                      onClick={() => { setYearStart(s); setYearEnd(e); setError(null); }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {error && <p className="modal-error">{error}</p>}

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleConfirm}>
            Start game
          </button>
        </div>
      </div>
    </div>
  );
}
