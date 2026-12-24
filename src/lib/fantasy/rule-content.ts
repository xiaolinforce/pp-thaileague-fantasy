import type { InterfaceLanguage } from "@/lib/auth/preferences";

import { CLEAN_SHEET_POINTS, GOAL_POINTS } from "./scoring.ts";
import { getCumulativeTierLimits, THAI_LEAGUE_FANTASY_RULES } from "./rules.ts";

export type FantasyRuleTable = {
  caption: string;
  headings: string[];
  rows: { id: string; label: string; values: number[] }[];
};

export type FantasyRuleSection = {
  id: string;
  title: string;
  tocLabel?: string;
  summary: string;
  points: string[];
  table?: FantasyRuleTable;
  details?: { title: string; points: string[] };
};

export function buildFantasyRuleSections(
  language: InterfaceLanguage,
): FantasyRuleSection[] {
  const rules = THAI_LEAGUE_FANTASY_RULES;
  const tiers = getCumulativeTierLimits(rules);
  const th = language === "th";
  const copy = (thai: string, english: string) => (th ? thai : english);
  const positions = [
    "goalkeeper",
    "defender",
    "midfielder",
    "forward",
  ] as const;
  const allPositions = (points: number) => positions.map(() => points);

  return [
    {
      id: "squad",
      title: copy("การจัดทีม", "Squad selection"),
      summary: copy(
        `ในทีม ${rules.squadSize} คน ให้เลือกตัวจริง 11 คน อีก 4 คนเป็นตัวสำรอง`,
        `Pick 11 starters and 4 substitutes from your squad of ${rules.squadSize}.`,
      ),
      points: [
        copy(
          `เลือกผู้รักษาประตู ${rules.positionLimits.goalkeeper} คน กองหลัง ${rules.positionLimits.defender} คน กองกลาง ${rules.positionLimits.midfielder} คน และกองหน้า ${rules.positionLimits.forward} คน`,
          `Choose ${rules.positionLimits.goalkeeper} goalkeepers, ${rules.positionLimits.defender} defenders, ${rules.positionLimits.midfielder} midfielders and ${rules.positionLimits.forward} forwards.`,
        ),
        copy(
          `นับรวมตัวสำรองแล้ว เลือกจากสโมสรเดียวกันได้ไม่เกิน ${rules.sameClubLimit} คน และเลือกนักเตะต่างชาติได้ไม่เกิน ${rules.foreignPlayerLimit} คนทั้งทีม`,
          `Including substitutes, you can have up to ${rules.sameClubLimit} players from any one club and up to ${rules.foreignPlayerLimit} foreign players in total.`,
        ),
        copy(
          `ตัวจริงต้องมีผู้รักษาประตู ${rules.minimumStarters.goalkeeper} คน ที่เหลือต้องมีกองหลังอย่างน้อย ${rules.minimumStarters.defender} คน กองกลางอย่างน้อย ${rules.minimumStarters.midfielder} คน และกองหน้าอย่างน้อย ${rules.minimumStarters.forward} คน เช่น แผน 4-4-2 หรือ 3-5-2`,
          `Start ${rules.minimumStarters.goalkeeper} goalkeeper, at least ${rules.minimumStarters.defender} defenders, at least ${rules.minimumStarters.midfielder} midfielders and at least ${rules.minimumStarters.forward} forward. Both 4-4-2 and 3-5-2 work.`,
        ),
        copy(
          "“จัดตัวอัตโนมัติ” เติมเฉพาะช่องว่าง โดยคงนักเตะ แผนการเล่น และลำดับตัวสำรองที่เลือกไว้ คุณปรับทีมต่อได้ก่อนกด “บันทึกทีม”",
          "Use Auto-fill to complete your squad while keeping your players, formation and bench order. You can still make changes before selecting Save Team.",
        ),
      ],
      details: {
        title: copy(
          "จัดตัวอัตโนมัติเลือกนักเตะอย่างไร",
          "How auto-fill chooses players",
        ),
        points: [
          copy(
            `ระบบพยายามเลือกนักเตะระดับ 1 ให้ครบ ${tiers[0].limit} คนก่อน จากนั้นจึงให้ความสำคัญกับผู้รักษาประตูที่มีคะแนนคาดการณ์สูงสุดในระดับที่ดีที่สุดของแต่ละสโมสร แล้วเลือกนักเตะต่างชาติให้มากที่สุดเท่าที่กติกาอนุญาต`,
            `Auto-fill aims for ${tiers[0].limit} Level 1 players. It then favours the highest-projected goalkeepers in each club’s best available tier, followed by as many foreign players as the rules allow.`,
          ),
          copy(
            "ระบบจัดกลุ่มนักเตะที่เล่นตำแหน่งเดียวกันและอยู่ระดับเดียวกันตามคะแนนคาดการณ์ ถ้าคะแนนเท่ากันจะใช้อันดับรวม แต่ละกลุ่มมี 3 คนหรือ 25% ของนักเตะกลุ่มนั้น โดยปัดขึ้นและใช้จำนวนที่มากกว่า",
            "Within each position and tier, players are grouped by projected points. Overall rank breaks ties. Group size is 3 players or 25% of the pool rounded up, whichever is larger.",
          ),
          copy(
            "ระบบเลือกจากกลุ่มคะแนนสูงก่อน เมื่อมีทีมที่นับความนิยมได้อย่างน้อย 30 ทีม ระบบจะใช้ความนิยมตัดสินกรณีที่กลุ่มคะแนนเท่ากัน หากยังเท่ากันจึงสุ่มเลือก",
            "Higher-scoring groups take priority. Once at least 30 eligible teams count towards popularity, popularity breaks ties between equal groups. Remaining ties are settled at random.",
          ),
          copy(
            "ถ้าตำแหน่งเดียวกันว่างทั้งตัวจริงและตัวสำรอง นักเตะใหม่ที่ระดับดีกว่าจะได้เป็นตัวจริงก่อน",
            "When both a starting spot and a bench spot are open in the same position, the new player in the better tier starts.",
          ),
          copy(
            "ระบบคงกัปตันและรองกัปตันที่คุณเลือกไว้ หากยังเลือกไม่ครบ ระบบจะเลือกจากตัวจริงระดับดีที่สุด เรียงจากกองหน้า กองกลาง กองหลัง แล้วจึงผู้รักษาประตู หากยังเสมอกันจะดูกลุ่มคะแนนก่อนสุ่ม",
            "Auto-fill keeps your captain and vice-captain. For vacant roles, it picks from the best available tier of starters, preferring forwards, midfielders, defenders, then goalkeepers. Projected points groups break ties before a random pick.",
          ),
        ],
      },
    },
    {
      id: "tiers",
      title: copy("ระดับนักเตะ", "Player tiers"),
      summary: copy(
        `นับทั้งตัวจริงและตัวสำรอง เลือกนักเตะระดับ 1 ได้ไม่เกิน ${tiers[0].limit} คน ที่เหลือเลือกระดับ 2 ให้ครบทีม`,
        `Pick at most ${tiers[0].limit} Level 1 players across your lineup and bench. Fill the remaining places with Level 2 players.`,
      ),
      table: {
        caption: copy(
          "จำนวนสูงสุดเมื่อนับระดับรวมกัน",
          "Cumulative player limits",
        ),
        headings: [copy("ระดับ", "Levels"), copy("สูงสุด (คน)", "Max players")],
        rows: tiers.map((tier) => ({
          id: `tier-${tier.level}`,
          label: copy(
            tier.level === 1 ? "ระดับ 1" : `ระดับ 1–${tier.level}`,
            tier.level === 1 ? "Level 1" : `Levels 1–${tier.level}`,
          ),
          values: [tier.limit],
        })),
      },
      points: [
        copy(
          "จะเลือกระดับ 1 จำนวน 5 คนกับระดับ 2 อีก 10 คน หรือเลือกระดับ 2 ทั้ง 15 คนก็ได้ โดยยังต้องผ่านกฎตำแหน่ง สโมสร และนักเตะต่างชาติ",
          "You can pick 5 Level 1 and 10 Level 2 players, or all 15 players may be Level 2. Position, club and foreign-player limits still apply.",
        ),
        copy(
          "แต่ละรอบใช้ระดับนักเตะของรอบนั้น การปรับระดับภายหลังไม่มีผลย้อนหลัง",
          "Each Gameweek uses the tiers in effect for that round. Later changes leave closed Gameweeks as they were.",
        ),
      ],
      details: {
        title: copy(
          "ถ้านักเตะเลื่อนระดับจนทีมมีระดับ 1 เกิน 5 คน ต้องทำอย่างไร",
          "What if a promotion puts me over the Level 1 limit?",
        ),
        points: [
          copy(
            "คุณเก็บนักเตะเดิมไว้ได้ แล้วค่อย ๆ ลดจำนวนในรอบถัดไป ระหว่างนี้ยังจัดตัวจริง เปลี่ยนกัปตัน และเปลี่ยนนักเตะระดับ 2 ได้ตามปกติ",
            "You can keep your existing players and reduce the number over several Gameweeks. You can still change your lineup, captain and Level 2 players.",
          ),
          copy(
            "ถ้าบันทึกแล้วทีมยังเกิน 5 คน คุณใช้ได้เฉพาะนักเตะระดับ 1 ที่ได้สิทธิ์อยู่เดิม คนที่เปลี่ยนออกจะเสียสิทธิ์ทันทีที่บันทึก",
            "If the saved squad still exceeds 5, only previously allowed Level 1 players can stay. Removing one and saving ends that player’s allowance.",
          ),
          copy(
            "คุณเลือกระดับ 1 คนใหม่ได้ทันทีหากบันทึกครั้งนั้นแล้วมีระดับ 1 รวมไม่เกิน 5 คน จากนั้นใช้โควตาปกติ ทุกครั้งที่เปลี่ยนนักเตะยังคิดสิทธิ์ฟรีและหักคะแนนตามเดิม",
            "You can add a new Level 1 player in the same save that brings your total back to 5 or fewer. The usual limit then applies. Normal transfer allowances and deductions apply throughout.",
          ),
        ],
      },
    },
    {
      id: "lineup",
      title: copy("ตัวจริง ตัวสำรอง และกัปตัน", "Lineup, bench and captain"),
      tocLabel: copy("ตัวจริงและกัปตัน", "Lineup & captain"),
      summary: copy(
        "ปกติทีมได้คะแนนจากตัวจริง 11 คน โดยนับคะแนนกัปตันสองเท่า แล้วหักคะแนนจากการเปลี่ยนนักเตะเกินสิทธิ์ฟรี",
        "Normally, your 11 starters score points. Double your captain’s score, then subtract any transfer deductions.",
      ),
      points: [
        copy(
          "เลือกกัปตันและรองกัปตันคนละคนจากตัวจริง ถ้ากัปตันได้ 6 คะแนน ทีมจะได้จากกัปตัน 12 คะแนน",
          "Pick two different starters as captain and vice-captain. If your captain earns 6 points, they contribute 12 to your team.",
        ),
        copy(
          "ถ้ากัปตันไม่ได้ลงเล่นเลย รองกัปตันจะได้คะแนนสองเท่าแทน ถ้าทั้งคู่ไม่ได้ลงเล่น จะไม่มีใครได้คะแนนเพิ่ม",
          "If your captain doesn’t play, your vice-captain scores double. If neither plays, nobody gets the multiplier.",
        ),
        copy(
          "ถ้าคุณสลับกัปตันหรือรองกัปตันไปนั่งสำรองก่อนปิดรับ คนที่ขึ้นมาเป็นตัวจริงจะรับหน้าที่แทน ตรวจให้ดีก่อนบันทึก",
          "If you move your captain or vice-captain to the bench before the deadline, the incoming starter takes that role. Check both roles before saving.",
        ),
        copy(
          "ผู้รักษาประตูสำรองลงแทนได้เฉพาะผู้รักษาประตู ส่วนตัวสำรองอีก 3 คน ให้เรียงคนที่อยากให้ลงแทนก่อนเป็นอันดับ 1",
          "Your reserve goalkeeper can only replace your starting goalkeeper. Put the other 3 substitutes in order, with your first choice at number 1.",
        ),
        copy(
          "ถ้าตัวจริงไม่ได้ลงเล่นเลย ระบบจะไล่ตามลำดับตัวสำรอง เลือกคนที่ได้ลงเล่นและทำให้แผนยังถูกกติกา แต่ละคนลงแทนได้ครั้งเดียว",
          "If a starter doesn’t play, the first substitute who played and keeps the formation valid comes on. Each substitute can come on once.",
        ),
        copy(
          "ถ้าตัวจริงหลายคนไม่ได้ลงเล่น ระบบจะพิจารณาเปลี่ยนออกตามรหัสนักเตะแฟนตาซีจากน้อยไปมาก โดยไม่ใช้คะแนนตัดสิน",
          "If several starters don’t play, the game considers them for replacement in ascending Fantasy player ID order, regardless of points.",
        ),
        copy(
          "เช่น ถ้ามีกองหลังตัวจริง 3 คนแล้วขาดไป 1 คน ระบบจะข้ามกองกลางสำรองอันดับ 1 เพื่อหากองหลังที่ได้ลงเล่นให้ครบ 3 คน",
          "For example, if one of your 3 starting defenders misses the match, the system skips a midfielder first on your bench and looks for a defender who played.",
        ),
        copy(
          "ลงเล่นแค่ช่วงทดเวลาก็ถือว่าได้เล่นแล้ว แม้จบเกมได้ 0 คะแนน ระบบจะไม่เปลี่ยนตัวหรือส่งตัวคูณให้รองกัปตัน",
          "Even a stoppage-time appearance counts. A player who played and scored 0 stays in the lineup and keeps any captain multiplier.",
        ),
      ],
    },
    {
      id: "transfers",
      title: copy("การเปลี่ยนนักเตะและเวลาปิดรับ", "Transfers and deadlines"),
      tocLabel: copy("เปลี่ยนนักเตะ", "Transfers"),
      summary: copy(
        "ปิดรับจัดทีม 90 นาทีก่อนคู่แรกของแต่ละรอบเริ่มแข่ง เช่น ถ้าคู่แรกเริ่ม 19.00 น. ให้บันทึกทีมก่อน 17.30 น.",
        "The deadline is 90 minutes before the first match of each Gameweek. For a 7:00 pm kickoff, save before 5:30 pm.",
      ),
      points: [
        copy(
          "ถ้าโปรแกรมแข่งเปลี่ยน ให้เช็กเวลาปิดรับอีกครั้งที่ “ทีมของฉัน” รอบที่ปิดรับแล้วจะยังใช้เวลาเดิม",
          "If fixtures change, check the deadline again on My Team. Once a round closes, its deadline stays fixed.",
        ),
        copy(
          "รอบแรกของคุณเปลี่ยนนักเตะได้ฟรีไม่จำกัด แม้จะเริ่มเล่นกลางฤดูกาลหรือบันทึกไปแล้วหลายครั้ง สิทธิ์นี้สิ้นสุดเมื่อถึงเวลาปิดรับรอบแรกที่คุณบันทึกทีมครบ 15 คน",
          "Your first round gives you unlimited free transfers, even if you join mid-season or save several times. This lasts until the first deadline when you have a complete saved squad of 15.",
        ),
        copy(
          `หลังปิดรับแต่ละรอบ คุณได้สิทธิ์เปลี่ยนฟรีเพิ่ม ${rules.weeklyFreeTransfers} ครั้ง เก็บสะสมได้สูงสุด ${rules.maximumFreeTransfers} ครั้ง`,
          `After each deadline, you get ${rules.weeklyFreeTransfers} more free transfers. You can save up to ${rules.maximumFreeTransfers} in total.`,
        ),
        copy(
          "ระบบนับเฉพาะนักเตะใหม่เมื่อเทียบกับรายชื่อต้นรอบ คุณบันทึกซ้ำหรือสลับตัวจริงกับตัวสำรองในทีมเดิมได้โดยไม่เสียสิทธิ์",
          "Only new players compared with your squad at the start of the round count as transfers. Saving again or swapping starters with substitutes costs nothing.",
        ),
        copy(
          `แต่ละคนที่เปลี่ยนเกินสิทธิ์ฟรีจะถูกหัก ${rules.transferPointCost} คะแนน เช่น ถ้ามีสิทธิ์ฟรี ${rules.weeklyFreeTransfers} ครั้งแล้วเปลี่ยน ${rules.weeklyFreeTransfers + 1} คน คุณจะเสีย ${rules.transferPointCost} คะแนน`,
          `Each extra transfer costs ${rules.transferPointCost} points. With ${rules.weeklyFreeTransfers} free transfers, replacing ${rules.weeklyFreeTransfers + 1} players costs ${rules.transferPointCost} points in total.`,
        ),
        copy(
          `เปลี่ยนเกินสิทธิ์ฟรีได้อีกไม่เกิน ${rules.maximumChargeableTransfers} คนต่อรอบ (หักสูงสุด ${rules.maximumChargeableTransfers * rules.transferPointCost} คะแนน) ถ้าเกิน ต้องลดจำนวนคนที่เปลี่ยนหรือใช้ Wildcard หากยังมีสิทธิ์ จึงจะบันทึกได้`,
          `You can make up to ${rules.maximumChargeableTransfers} extra transfers per round, costing at most ${rules.maximumChargeableTransfers * rules.transferPointCost} points. To save more changes, use Wildcard if available or reduce your transfers.`,
        ),
      ],
      details: {
        title: copy(
          "กดรีเซ็ตแล้วเกิดอะไรขึ้น",
          "What happens when I select Reset?",
        ),
        points: [
          copy(
            "รีเซ็ตจะนำทีมต้นรอบกลับมาให้แก้ไข ทั้งรายชื่อ ตัวจริง ลำดับตัวสำรอง กัปตัน รองกัปตัน และตัวช่วย ถ้าเป็นรอบแรกของคุณ ทั้ง 15 ช่องจะว่างให้เลือกใหม่ กดเลิกทำได้จนกว่าจะแก้ไขทีมต่อหรือบันทึก",
            "Reset restores your squad, lineup, bench order, captain, vice-captain and chip from the start of the round. In your opening round, it clears all 15 slots. You can undo it until you edit the team again or save.",
          ),
          copy(
            "ทีมที่ยืนยันไว้และสิทธิ์เปลี่ยนฟรีจะเปลี่ยนเมื่อคุณบันทึกทีมที่ถูกกติกาอีกครั้งเท่านั้น",
            "Your confirmed team and free transfers change only when you save a valid squad again.",
          ),
        ],
      },
    },
    {
      id: "chips",
      title: copy("ตัวช่วยพิเศษ (Chips)", "Chips"),
      summary: copy(
        `เลือกใช้ได้รอบละ 1 ตัวช่วย แต่ละชนิดใช้ได้ ${rules.chipUsesPerSeason} ครั้งต่อฤดูกาล จะใช้ชนิดเดิมสองรอบติดกันก็ได้ถ้ายังมีสิทธิ์เหลือ`,
        `You can play one chip per Gameweek and use each chip ${rules.chipUsesPerSeason} times per season. You can play the same chip in consecutive rounds if you have uses left.`,
      ),
      points: [
        copy(
          "กัปตันสามเท่า (Triple Captain) คูณคะแนนกัปตันด้วย 3 เช่น 6 คะแนนจะกลายเป็น 18 คะแนน ถ้ากัปตันไม่ได้ลงเล่น รองกัปตันที่ได้ลงเล่นจะรับตัวคูณนี้แทน",
          "Triple Captain triples your captain’s points. For example, 6 points become 18. If the captain misses the match, your vice-captain gets the multiplier if they play.",
        ),
        copy(
          "คะแนนตัวสำรอง (Bench Boost) นับคะแนนทั้ง 15 คน รวมตัวสำรองทั้ง 4 คน จึงไม่มีการเปลี่ยนตัวอัตโนมัติในรอบนั้น",
          "Bench Boost counts all 15 players, including your 4 substitutes. Automatic substitutions are skipped for that round.",
        ),
        copy(
          `เปลี่ยนตัวอิสระ (Wildcard) ใช้ได้ตั้งแต่รอบที่ ${rules.wildcardStartGameweek} เปลี่ยนนักเตะได้ไม่จำกัดในรอบนั้นโดยไม่เสียคะแนน คุณเก็บสิทธิ์ฟรีเดิมไว้ได้และได้สิทธิ์เพิ่มตามปกติหลังปิดรับ`,
          `Wildcard is available from Gameweek ${rules.wildcardStartGameweek}. Make unlimited transfers that round with no points deduction. You keep your free transfers and get the usual top-up after the deadline.`,
        ),
        copy(
          "เมื่อเลือกหรือยกเลิกตัวช่วย อย่าลืมกด “บันทึกทีม” ก่อนปิดรับ",
          "After selecting or cancelling a chip, select Save Team before the deadline.",
        ),
      ],
    },
    {
      id: "scoring",
      title: copy("การคิดคะแนน", "Scoring"),
      summary: copy(
        "ดูคอลัมน์ตามตำแหน่งนักเตะ แล้วบวกหรือลบคะแนนจากแต่ละเหตุการณ์ก่อนคูณคะแนนกัปตัน",
        "Find the player’s position, then add or subtract points for each event before applying the captain multiplier.",
      ),
      table: {
        caption: copy(
          "คะแนนต่อเหตุการณ์และตำแหน่ง",
          "Points by event and position",
        ),
        headings: th
          ? ["เหตุการณ์", "ผู้รักษาประตู", "กองหลัง", "กองกลาง", "กองหน้า"]
          : ["Event", "Goalkeeper", "Defender", "Midfielder", "Forward"],
        rows: [
          {
            id: "no-appearance",
            label: copy("ไม่ได้ลงสนาม", "No appearance"),
            values: allPositions(0),
          },
          {
            id: "short-appearance",
            label: copy("เล่นไม่ถึง 60 นาที", "Played <60 min"),
            values: allPositions(1),
          },
          {
            id: "full-appearance",
            label: copy("เล่น 60 นาทีขึ้นไป", "Played 60+ min"),
            values: allPositions(2),
          },
          {
            id: "goal",
            label: copy("ยิงประตู", "Goal scored"),
            values: positions.map((position) => GOAL_POINTS[position]),
          },
          {
            id: "assist",
            label: copy("แอสซิสต์", "Assist"),
            values: allPositions(3),
          },
          {
            id: "clean-sheet",
            label: copy(
              "คลีนชีต (เล่นอย่างน้อย 60 นาที)",
              "Clean sheet (60+ min)",
            ),
            values: positions.map((position) => CLEAN_SHEET_POINTS[position]),
          },
          {
            id: "saves",
            label: copy("เซฟครบทุก 3 ครั้ง", "Every 3 saves"),
            values: [1, 0, 0, 0],
          },
          {
            id: "penalty-save",
            label: copy("เซฟจุดโทษ", "Penalty saved"),
            values: allPositions(5),
          },
          {
            id: "penalty-miss",
            label: copy("พลาดจุดโทษ", "Penalty missed"),
            values: allPositions(-2),
          },
          {
            id: "goals-conceded",
            label: copy(
              "เสียประตูทุก 2 ลูกขณะอยู่ในสนาม",
              "Every 2 goals conceded while playing",
            ),
            values: [-1, -1, 0, 0],
          },
          {
            id: "yellow-card",
            label: copy("ใบเหลือง", "Yellow card"),
            values: allPositions(-1),
          },
          {
            id: "red-card",
            label: copy("ใบแดง", "Red card"),
            values: allPositions(-3),
          },
          {
            id: "own-goal",
            label: copy("ทำเข้าประตูตัวเอง", "Own goal"),
            values: allPositions(-2),
          },
        ],
      },
      points: [
        copy(
          "เช่น กองหน้าลงเล่น 90 นาที ได้ 2 คะแนน ยิง 1 ประตู ได้อีก 4 คะแนน ถ้าไม่มีเหตุการณ์อื่นจะได้รวม 6 คะแนน หรือ 12 คะแนนถ้าเป็นกัปตันตามปกติ",
          "For example, a forward earns 2 points for playing 90 minutes and 4 for scoring once. With no other events, that’s 6 points, or 12 as a regular captain.",
        ),
        copy(
          "คะแนนลงเล่นให้ครั้งเดียวต่อแมตช์ ลงเล่นไม่ถึง 1 นาทีแม้ในช่วงทดเวลาก็นับเป็น 1 นาทีและได้ 1 คะแนน ถ้าเล่นครบ 60 นาทีจะได้ 2 คะแนนรวม",
          "Appearance points count once per match. Even a few seconds in stoppage time count as 1 minute and earn 1 point. Playing 60 minutes or more earns 2 appearance points in total.",
        ),
        copy(
          "นักเตะจะได้คลีนชีตเมื่อลงเล่นอย่างน้อย 60 นาทีและทีมไม่เสียประตูระหว่างที่เขาอยู่ในสนาม ประตูที่เสียหลังเขาออกจากสนามจะไม่นำมาหักคะแนน แม้จะออกเพราะใบแดง",
          "A clean sheet requires at least 60 minutes without conceding while on the pitch. Goals conceded after the player leaves don’t count against them, even after a red card.",
        ),
        copy(
          "เกมนี้ไม่มีคะแนนโบนัส (Bonus/BPS) หรือคะแนนผลงานเกมรับเพิ่มเติม (Defensive Contributions)",
          "There are no bonus points (BPS) or points for Defensive Contributions.",
        ),
      ],
    },
    {
      id: "results",
      title: copy(
        "ผลคะแนน แมตช์ตกค้าง และอันดับ",
        "Results, postponed matches and rankings",
      ),
      tocLabel: copy("ผลคะแนนและอันดับ", "Results & rankings"),
      summary: copy(
        "คะแนนและอันดับอาจเปลี่ยนเมื่อมีผลการแข่งขันเพิ่มเติมหรือแก้ไขข้อมูล",
        "Points and rankings can change when more match results arrive or data is corrected.",
      ),
      points: [
        copy(
          "ระหว่างรอข้อมูลนักเตะ ระบบจะยังไม่ส่งตัวสำรองลงแทนหรือให้ตัวคูณแก่รองกัปตัน จนกว่าจะยืนยันว่านักเตะคนนั้นลงเล่น 0 นาที",
          "While a player’s result is pending, the system waits for confirmation of 0 minutes before bringing on a substitute or passing the multiplier to the vice-captain.",
        ),
        copy(
          "เมื่อสรุปคะแนนรอบนั้นแล้ว นักเตะที่ยังไม่มีข้อมูลจะถือว่าไม่ได้ลงเล่น ระบบจึงใช้กฎตัวสำรองและรองกัปตันตามปกติ",
          "Once the round is final, a missing result counts as no appearance. The usual substitution and vice-captain rules then apply.",
        ),
        copy(
          "แมตช์ตกค้างคิดคะแนนในรอบแข่งขันเดิม เมื่อเพิ่มหรือแก้ไขผล ระบบจะคำนวณตัวสำรอง กัปตัน ตัวช่วย คะแนนรวม และอันดับใหม่",
          "Postponed matches score in their original Gameweek. Added or corrected results recalculate substitutions, captaincy, chips, totals and rankings.",
        ),
        copy(
          "ลีกแบบสะสมคะแนน (Classic) เรียงจากคะแนนรวมมากที่สุด หากเท่ากัน ทีมที่เปลี่ยนนักเตะรวมน้อยกว่าจะอยู่เหนือกว่า โดยไม่นับรอบที่ใช้ Wildcard หากยังเท่ากันจึงเรียงตามชื่อทีม",
          "Classic leagues rank by total points, highest first. Ties go to fewer counted transfers, excluding Wildcard Gameweeks, then team name.",
        ),
        copy(
          "สโมสร ตำแหน่ง ระดับ และสถานะนักเตะไทยที่ใช้กับทีมในรอบก่อนยังคงเดิม แม้ข้อมูลนักเตะปัจจุบันเปลี่ยนไป",
          "Earlier squads keep the club, position, tier and Thai-player status recorded for that Gameweek, even if current player data changes.",
        ),
      ],
    },
  ];
}
