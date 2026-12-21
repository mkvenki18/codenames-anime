// "Single anime" mode: every card comes from one series.
// `ids` are AniList anime ids (https://anilist.co/anime/<id>); characters from
// all listed entries are combined. To add a series, look up its id on AniList
// and add a line here.
export const FRANCHISES = [
  { id: "one-piece", name: "One Piece", ids: [21] },
  { id: "naruto", name: "Naruto (incl. Shippuden)", ids: [20, 1735] },
  { id: "dbz", name: "Dragon Ball Z", ids: [813] },
  { id: "dragon-ball", name: "Dragon Ball (all series)", ids: [223, 813, 21175] },
  { id: "bleach", name: "Bleach", ids: [269] },
  { id: "aot", name: "Attack on Titan", ids: [16498, 99147] },
  { id: "mha", name: "My Hero Academia", ids: [21459, 21856] },
  { id: "demon-slayer", name: "Demon Slayer", ids: [101922] },
  { id: "jjk", name: "Jujutsu Kaisen", ids: [113415, 145064] },
  { id: "hxh", name: "Hunter x Hunter", ids: [11061] },
  { id: "fmab", name: "Fullmetal Alchemist: Brotherhood", ids: [5114] },
  { id: "jojo", name: "JoJo's Bizarre Adventure", ids: [14719] },
  { id: "pokemon", name: "Pokémon", ids: [527] },
  { id: "haikyuu", name: "Haikyu!!", ids: [20464] },
  { id: "one-punch-man", name: "One-Punch Man", ids: [21087] },
  { id: "chainsaw-man", name: "Chainsaw Man", ids: [127230] },
  { id: "spy-x-family", name: "Spy x Family", ids: [140960] },
  { id: "black-clover", name: "Black Clover", ids: [97940] },
  { id: "fairy-tail", name: "Fairy Tail", ids: [6702] },
  { id: "gintama", name: "Gintama", ids: [918] },
  { id: "sailor-moon", name: "Sailor Moon", ids: [530] },
  { id: "yu-yu-hakusho", name: "Yu Yu Hakusho", ids: [392] },
  { id: "death-note", name: "Death Note", ids: [1535] },
  { id: "code-geass", name: "Code Geass", ids: [1575] },
  { id: "mob-psycho", name: "Mob Psycho 100", ids: [21507] },
  { id: "assassination-classroom", name: "Assassination Classroom", ids: [20755] },
  { id: "sao", name: "Sword Art Online", ids: [11757] },
  { id: "frieren", name: "Frieren: Beyond Journey's End", ids: [154587] },
  { id: "cowboy-bebop", name: "Cowboy Bebop", ids: [1] },
];

export function getFranchise(id) {
  return FRANCHISES.find((f) => f.id === id) || null;
}
