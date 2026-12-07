import "server-only";

import { randomInt } from "node:crypto";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import type { PlayerPortrait } from "./player-gallery";

// Public, versioned WebP assets shared by every deployment. News uses a
// separate prefix and its own environment-specific upload credentials.
const portraitDirectory =
  "https://dvbt2nct80iuzbcu.public.blob.vercel-storage.com/images/home-players-2026-27-v1";

const players: readonly (readonly [
  slug: string,
  name: string,
  englishName?: string,
])[] = [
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

export function getShuffledPlayerPortraits(
  language: InterfaceLanguage,
): PlayerPortrait[] {
  const portraits = players.map(([slug, name, englishName]) => ({
    src: `${portraitDirectory}/${slug}.webp`,
    alt: language === "en" ? (englishName ?? name) : name,
  }));

  for (let index = portraits.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [portraits[index], portraits[other]] = [portraits[other], portraits[index]];
  }

  return portraits;
}
