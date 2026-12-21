import Card from "./Card";
import "./Grid.css";

export default function Grid({
  characters,
  colors,
  revealed,
  markers,
  showColors,
  canReveal,
  canMark,
  onReveal,
  onMark,
}) {
  return (
    <div className="grid">
      {characters.map((char, i) => (
        <Card
          key={char.id ?? char.anilist_id}
          character={char}
          color={colors[i]}
          revealed={revealed[i]}
          showColor={showColors}
          markers={markers[i]}
          clickable={canReveal && !revealed[i]}
          markable={canMark && !revealed[i]}
          onClick={() => onReveal(i)}
          onMark={() => onMark(i)}
        />
      ))}
    </div>
  );
}
