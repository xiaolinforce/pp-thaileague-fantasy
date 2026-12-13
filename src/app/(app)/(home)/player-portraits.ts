import "server-only";

import { randomInt } from "node:crypto";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import type { PlayerPortrait } from "./player-gallery";

// The versioned public Blob collections are shared by every deployment.
const portraitStore =
  "https://dvbt2nct80iuzbcu.public.blob.vercel-storage.com/images";

type PortraitPlayer = readonly [
  slug: string,
  name: string,
  englishName?: string,
];

const players: readonly PortraitPlayer[] = [
  ["airton-tirabassi", "Airton Tirabassi"],
  ["alberto-gouvea", "Alberto Gouvea"],
  ["anderson-chaves", "Anderson Chaves"],
  ["anthony-caceres", "Anthony Cáceres"],
  ["benjamin-davis", "เบนจามิน เดวิส", "Benjamin Davis"],
  ["bernardo-vilar", "Bernardo Vilar"],
  ["bodin-phala", "บดินทร์ ผาลา", "Bordin Phala"],
  ["caique", "Caíque"],
  ["chanathip-songkrasin", "ชนาธิป สรงกระสินธ์", "Chanathip Songkrasin"],
  ["dominik-schad", "Dominik Schad"],
  ["edgar-mendez", "Edgar Méndez"],
  ["ekanit-panya", "เอกนิษฐ์ ปัญญา", "Ekanit Panya"],
  ["elias-dolah", "เอเลียส ดอเลาะ", "Elias Dolah"],
  ["ewerton", "Ewerton"],
  ["gilberto-macena", "Gilberto Macena"],
  ["guilherme-bissoli", "Guilherme Bissoli"],
  ["gustavo-apis", "Gustavo Apis"],
  ["igor-neves", "Igor Neves"],
  ["jefinho", "Jefinho"],
  ["joao-felipe", "João Felipe"],
  ["kakana-khamyok", "คคนะ คำยก", "Kakana Khamyok"],
  ["kampol-pathomakkakul", "กัมพล ปฐมอรรฆย์กุล", "Kampol Pathomakkakul"],
  ["kenneth-dougall", "เคนเน็ต ดูกอล", "Kenneth Dougall"],
  ["kritsada-kaman", "กฤษดา กาแมน", "Kritsada Kaman"],
  ["mohammed-osman", "Mohammed Osman"],
  [
    "narubadin-weerawatnodom",
    "นฤบดินทร์ วีรวัฒโนดม",
    "Narubadin Weerawatnodom",
  ],
  ["nathan-palafoz", "Nathan Palafoz"],
  ["neil-etheridge", "Neil Etheridge"],
  ["njiva-rakotoharimalala", "Njiva Rakotoharimalala"],
  ["nont-muangngam", "นนท์ ม่วงงาม", "Nont Muangngam"],
  ["pansa-hemviboon", "พรรษา เหมวิบูลย์", "Pansa Hemviboon"],
  ["patiwat-khammai", "ปฏิวัติ คำไหม", "Patiwat Khammai"],
  ["peeradol-chamratsamee", "พีรดนย์ ฉ่ำรัศมี", "Peeradol Chamratsamee"],
  ["robert-zulj", "Robert Žulj"],
  ["robinho", "Robinho"],
  ["sarach-yooyen", "สารัช อยู่เย็น", "Sarach Yooyen"],
  ["saranon-anuin", "สรานนท์ อนุอินทร์", "Saranon Anuin"],
  ["sasalak-haiprakhon", "ศศลักษณ์ ไหประโคน", "Sasalak Haiprakhon"],
  ["supachai-chaided", "ศุภชัย ใจเด็ด", "Supachai Chaided"],
  ["suphan-thongsong", "สุพรรณ ทองสงค์", "Suphan Thongsong"],
  ["suphanan-bureerat", "ศุภนันท์ บุรีรัตน์", "Suphanan Bureerat"],
  ["teerasak-poeiphimai", "ธีรศักดิ์ เผยพิมาย", "Teerasak Poeiphimai"],
  ["teerasil-dangda", "ธีรศิลป์ แดงดา", "Teerasil Dangda"],
  ["theerathon-bunmathan", "ธีราทร บุญมาทัน", "Theerathon Bunmathan"],
  ["warut-mekmusik", "วรุฒ เมฆมุสิก", "Warut Mekmusik"],
  [
    "wattanachai-srathongjan",
    "วัฒนชัย สระทองจันทร์",
    "Wattanachai Srathongjan",
  ],
  ["weerathep-pomphan", "วีระเทพ ป้อมพันธุ์", "Weerathep Pomphan"],
  ["willian-lira", "Willian Lira"],
  ["willian-popp", "Willian Popp"],
  ["worachit-kanitsribampen", "วรชิต กนิตศรีบำเพ็ญ", "Worachit Kanitsribampen"],
];

// Top remaining season scorers for clubs that had fewer than five portraits.
const addedPlayers: readonly PortraitPlayer[] = [
  // Ayutthaya United
  ["willen-mota", "Willen Mota"],
  ["lucas-serafim", "Lucas Serafim"],
  ["hyun-soo-hwang", "Hyun Soo Hwang"],
  // Chonburi
  ["dennis-murillo", "Dennis Murillo"],
  ["stenio-junior", "Stenio Junior"],
  ["yotsakon-burapha", "ยศกร บูรพา", "Yotsakon Burapha"],
  ["kevin-ray-mendoza", "Kevin Ray Mendoza"],
  ["negueba", "Negueba"],
  // Lamphun Warriors
  ["charlie-clough", "Charlie Clough"],
  // Pattani
  ["thirapak-prueangna", "ธีรภักดิ์ เปรื่องนา", "Thirapak Prueangna"],
  ["damyan-damyanov", "Damyan Damyanov"],
  ["felipe-nunes", "Felipe Nunes"],
  ["ekkachai-samre", "เอกชัย สำเร", "Ekkachai Samre"],
  // PT Prachuap
  ["jesper-nyholm", "Jesper Nyholm"],
  // Rasisalai United
  ["ricardo-cardoso", "Ricardo Cardoso"],
  ["gabriel-davis", "Gabriel Davis"],
  ["somyot-pongsuwan", "สมยศ พงษ์สุวรรณ", "Somyot Pongsuwan"],
  ["jakkit-palapon", "จักรกริช พาละพล", "Jakkit Palapon"],
  // Ratchaburi
  ["phongsakon-sangkasopha", "พงศกร สังขโสภา", "Phongsakon Sangkasopha"],
  // Rayong
  ["wichaya-ganthong", "วิชญะ แก่นทอง", "Wichaya Ganthong"],
  ["natcha-promsomboon", "ณัชชา พรมสมบูรณ์", "Natcha Promsomboon"],
  ["bruno-leite", "Bruno Leite"],
  ["renan-gorne", "Renan Gorne"],
  // Singha Chiangrai United
  ["dudu", "Dudu"],
  ["douglas-souza", "Douglas Souza"],
  ["helio", "Hélio"],
  ["sanukran-thinjom", "ศนุกรานต์ ถิ่นจอม", "Sanukran Thinjom"],
  // Sisaket United
  ["denis-darbellay", "เดอนี่ โปล คูณ ดาร์เบอเล่ย์", "Denis Darbellay"],
  ["narongrit-kamnet", "ณรงค์ฤทธิ์ คำเนตร", "Narongrit Kamnet"],
  ["alex-mermoz", "Alex Mermoz"],
  ["kittipong-wongma", "กิตติพงษ์ วงมา", "Kittipong Wongma"],
  // Sukhothai
  ["kittipun-saensuk", "กิตติพันธ์ แสนสุข", "Kittipun Saensuk"],
  ["rhuan", "Rhuan"],
  // Uthai Thani
  ["robertinho", "Robertinho"],
  ["trent-buhagiar", "Trent Buhagiar"],
];

const collections = [
  {
    directory: `${portraitStore}/home-players-2026-27-v1`,
    players,
  },
  {
    directory: `${portraitStore}/home-players-2026-27-v2`,
    players: addedPlayers,
  },
];

export function getShuffledPlayerPortraits(
  language: InterfaceLanguage,
): PlayerPortrait[] {
  const portraits = collections.flatMap(({ directory, players }) =>
    players.map(([slug, name, englishName]) => ({
      src: `${directory}/${slug}.webp`,
      alt: language === "en" ? (englishName ?? name) : name,
    })),
  );

  for (let index = portraits.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [portraits[index], portraits[other]] = [portraits[other], portraits[index]];
  }

  return portraits;
}
