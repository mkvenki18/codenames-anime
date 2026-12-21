import "./Card.css";

// `character` is an anime character or, in Books mode, a book:
// { name, image_url, subtitle } (older anime boards use anime_title instead of subtitle).
export default function Card({
  character,
  color,
  revealed,
  showColor,
  markers = [],
  clickable,
  markable,
  onClick,
  onMark,
}) {
  function handleContextMenu(e) {
    e.preventDefault();
    if (markable) onMark();
  }

  return (
    <div
      className={`card-wrapper ${revealed ? "revealed" : ""} ${clickable ? "clickable" : "locked"} ${
        markers.length ? "marked" : ""
      }`}
      onClick={clickable ? onClick : undefined}
      onContextMenu={handleContextMenu}
    >
      <div className={`card-inner ${revealed ? `flipped color-${color}` : ""}`}>
        {/* Front: character */}
        <div className="card-front">
          <div className="card-img-wrap">
            <img
              src={character.image_url}
              alt={character.name}
              loading="lazy"
              onError={(e) => { e.target.style.opacity = 0.3; }}
            />
            {showColor && <div className={`color-tint tint-${color}`} />}
            {markers.length > 0 && (
              <div className="card-markers">
                {markers.map((name, i) => (
                  <span key={i} className="card-marker">{name}</span>
                ))}
              </div>
            )}
          </div>
          <div className="card-info">
            <span className="card-name">{character.name}</span>
            <span className="card-anime">{character.subtitle ?? character.anime_title}</span>
          </div>
        </div>

        {/* Back: revealed color */}
        <div className={`card-back color-${color}`}>
          <div className="card-img-wrap">
            <img src={character.image_url} alt={character.name} loading="lazy" />
            <div className={`color-tint tint-${color}`} />
            {showColor && <span className="card-revealed-tag">Revealed</span>}
          </div>
          <div className="card-info">
            <span className="card-name">{character.name}</span>
            <span className="card-anime">{character.subtitle ?? character.anime_title}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
