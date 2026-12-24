"use client";
import { trackEvent } from "@/lib/analytics";

import {
  ArrowLeftRight,
  CalendarDays,
  CircleHelp,
  LoaderCircle,
  History,
  RotateCcw,
  Save,
  Search,
  Shirt,
  TriangleAlert,
  Trash2,
  Undo2,
  UserRound,
  WandSparkles,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { AppShell, PageHeader } from "@/components/fantasy/app-shell";
import { useAppIdentity } from "@/components/fantasy/identity";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import { PlayerKit } from "@/components/fantasy/player-kit";
import { PlayerMetaBadges } from "@/components/fantasy/player-meta-badges";
import {
  getLocalizedPositionLabel,
  Localized,
  useLanguage,
  type Language,
} from "@/components/fantasy/i18n";
import {
  localize,
  type CompetitionPosition,
  type CompetitionDataset,
  type CompetitionPlayerView,
  type CompetitionFixtureView,
} from "@/lib/competition-types";
import {
  getGameweekFixturesByClub,
  getGameweekOpponentInfo,
  hasDeferredGameweekFixture,
} from "@/lib/fantasy/team-fixtures";
import { PositionBadge } from "@/components/fantasy/position-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/sonner";
import type { FantasyState } from "@/data/fantasy";
import {
  saveFantasySelectionAction,
  suggestFantasyAutoFillAction,
} from "@/app/fantasy-actions";
import {
  getCountedTransfers,
  getCumulativeTierLimits,
  getTransferUsage,
  THAI_LEAGUE_FANTASY_RULES,
  validateLineup,
  validateTransferLimit,
  type FantasyChip,
  type FantasyPosition,
  type LineupPlayer,
  type RuleViolation,
} from "@/lib/fantasy/rules";
import { getChipOptionState } from "@/lib/fantasy/chip-state";
import {
  captureSavedDraftPlayers,
  createEmptySquadDraft,
  getCompleteSelectionMembers,
  getRestorableSavedPlayer,
  getValidDraftSwapTargetSlotIds,
  haveSameSelectionMembers,
  removePlayerFromDraft,
  restoreSavedPlayerToDraft,
  swapDraftLineupMembers,
  type DraftLineupMember,
  type SavedDraftPlayersBySlot,
} from "@/lib/fantasy/team-draft";
import TransfersClient from "./transfers-client";
import {
  MobilePlayerActions,
  MobileVacancyActions,
  type MobilePlayerSelection,
  type MobileVacancySelection,
} from "./mobile-player-actions";
import styles from "./team.module.css";

const rows = ["GK", "DEF", "MID", "FWD"] as const;
const fantasyPositions: Record<
  CompetitionPlayerView["position"],
  FantasyPosition
> = {
  GK: "goalkeeper",
  DEF: "defender",
  MID: "midfielder",
  FWD: "forward",
};
const competitionPositions: Record<FantasyPosition, CompetitionPosition> = {
  goalkeeper: "GK",
  defender: "DEF",
  midfielder: "MID",
  forward: "FWD",
};
const cumulativeTierLimits = new Map(
  getCumulativeTierLimits().map(({ level, limit }) => [level, limit]),
);

function getShortPositionLabel(position: CompetitionPosition) {
  switch (position) {
    case "GK":
      return "GK";
    case "DEF":
      return "DEF";
    case "MID":
      return "MID";
    case "FWD":
      return "FWD";
    default:
      return position;
  }
}

type PlayerSwapState = "source" | "available" | "unavailable";

type TeamWorkspaceView = "squad" | "market";

type SquadSecondaryDisplay =
  | "club"
  | "opponent"
  | "latest_points"
  | "total_points"
  | "form"
  | "popularity";

const SQUAD_SECONDARY_DISPLAY_STORAGE_KEY =
  "thai-fantasy-squad-secondary-display";

function isSquadSecondaryDisplay(
  value: string | null,
): value is SquadSecondaryDisplay {
  return (
    value === "club" ||
    value === "opponent" ||
    value === "latest_points" ||
    value === "total_points" ||
    value === "form" ||
    value === "popularity"
  );
}

type SquadSecondaryInfo = {
  value: string;
  title: string;
  showUnavailableIcon?: boolean;
  opponents?: Array<{ id: string; value: string; venue: "H" | "A" }>;
};

function PlayerFixtureCards({
  fixtures,
  clubId,
  showDate = false,
}: {
  fixtures: readonly CompetitionFixtureView[];
  clubId: string;
  showDate?: boolean;
}) {
  const { language, message } = useLanguage();
  return (
    <div
      className={`player-match-strip${showDate ? " player-match-strip--gameweek" : ""}`}
    >
      {fixtures.map((fixture) => {
        const isHome = fixture.home.id === clubId;
        const opponent = isHome ? fixture.away : fixture.home;
        return (
          <article
            className="player-match-card player-match-card--upcoming"
            key={fixture.id}
          >
            <span className="player-match-gameweek">
              GW <strong>{fixture.matchweek}</strong>
            </span>
            <strong
              className="player-match-opponent player-match-opponent--fixture"
              title={`${localize(opponent.name, language)} (${isHome ? "H" : "A"})`}
            >
              <span>{localize(opponent.shortName, language)}</span>
              <span>({isHome ? "H" : "A"})</span>
            </strong>
            {showDate && (
              <span className="player-match-date">
                {fixture.kickoffAt
                  ? new Intl.DateTimeFormat(
                      language === "th" ? "th-TH" : "en-GB",
                      {
                        calendar: language === "th" ? "buddhist" : "gregory",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "Asia/Bangkok",
                      },
                    ).format(new Date(fixture.kickoffAt))
                  : message("teamFixtureDatePending")}
              </span>
            )}
            {fixture.status === "postponed" && (
              <span className="player-match-date">
                {message("teamFixturePostponed")}
              </span>
            )}
          </article>
        );
      })}
    </div>
  );
}

type SelectionDraftSource = {
  fantasyPlayerId: string;
  lineupRole: "starter" | "bench";
  benchOrder: number | null;
  captainRole: "none" | "captain" | "vice_captain";
};

function createSelectionDraft(
  selectionMembers: readonly SelectionDraftSource[],
): DraftLineupMember[] {
  return selectionMembers.length === 0
    ? createEmptySquadDraft()
    : selectionMembers.map((member, index) => ({
        slotId: `selection-slot-${index}`,
        fantasyPlayerId: member.fantasyPlayerId,
        vacancyPosition: null,
        lineupRole: member.lineupRole,
        benchOrder: member.benchOrder,
        captainRole: member.captainRole,
      }));
}

type GameweekDetailsProps = {
  deadlineLabels: Record<Language, string>;
  gameweekNumber: number;
  isEditable: boolean;
  seasonFinished: boolean;
  language: Language;
  translate: (text: string) => string;
  remainingDays: number;
  remainingHours: number;
  remainingMinutes: number;
  remainingMs: number | null;
  showGameweek?: boolean;
};

function GameweekDetails({
  deadlineLabels,
  gameweekNumber,
  isEditable,
  seasonFinished,
  language,
  translate,
  remainingDays,
  remainingHours,
  remainingMinutes,
  remainingMs,
  showGameweek = true,
}: GameweekDetailsProps) {
  return (
    <>
      {showGameweek ? (
        <div className="gameweek-main">
          <span>GAMEWEEK</span>
          <strong>{gameweekNumber}</strong>
        </div>
      ) : null}
      <div className="deadline">
        <span>{translate("เดดไลน์จัดทีม")}</span>
        <strong>{deadlineLabels[language]}</strong>
      </div>
      <div className="countdown">
        {isEditable ? (
          <>
            <span>
              <b>{remainingMs === null ? "--" : remainingDays}</b>
              <small>{translate("วัน")}</small>
            </span>
            <i>:</i>
            <span>
              <b>
                {remainingMs === null
                  ? "--"
                  : String(remainingHours).padStart(2, "0")}
              </b>
              <small>{translate("ชม.")}</small>
            </span>
            <i>:</i>
            <span>
              <b>
                {remainingMs === null
                  ? "--"
                  : String(remainingMinutes).padStart(2, "0")}
              </b>
              <small>{translate("นาที")}</small>
            </span>
          </>
        ) : (
          <strong className="deadline-closed">
            {translate(
              seasonFinished ? "ฤดูกาลสิ้นสุดแล้ว" : "ปิดรับการจัดทีมแล้ว",
            )}
          </strong>
        )}
      </div>
    </>
  );
}

function ChipToolbarTitle({ label }: { label: string }) {
  return (
    <span className="squad-chip-title">
      <Zap size={18} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

type ChipOptionsProps = {
  activeChip: FantasyChip | null;
  chipsRemaining: FantasyState["chipsRemaining"];
  gameweekNumber: number;
  interactionsDisabled: boolean;
  onChipSelect: (chip: FantasyChip) => void;
  translate: (text: string) => string;
};

function ChipOptions({
  activeChip,
  chipsRemaining,
  gameweekNumber,
  interactionsDisabled,
  onChipSelect,
  translate,
}: ChipOptionsProps) {
  return (
    <div className="chip-options">
      {(
        [
          ["triple_captain", "กัปตัน ×3"],
          ["bench_boost", "นับตัวสำรอง"],
          ["wildcard", "ซื้อขายตัวอิสระ"],
        ] as const
      ).map(([chip, label]) => {
        const isActive = activeChip === chip;
        const optionState = getChipOptionState({
          chip,
          gameweekNumber,
          remaining: chipsRemaining[chip],
        });
        const isExhausted = optionState.reason === "exhausted";
        const isUnavailable = optionState.reason === "not_started";
        return (
          <button
            type="button"
            key={chip}
            className={isActive ? "active" : ""}
            disabled={interactionsDisabled || optionState.disabled}
            aria-pressed={isActive}
            onClick={() => onChipSelect(chip)}
          >
            <span>{translate(label)}</span>
            <p>
              {isExhausted
                ? translate("ใช้ครบแล้ว")
                : isUnavailable
                  ? translate("ใช้ได้ตั้งแต่ GW2")
                  : translate("เหลือใช้ {count} ครั้ง").replace(
                      "{count}",
                      String(chipsRemaining[chip]),
                    )}
            </p>
          </button>
        );
      })}
    </div>
  );
}

function SquadCaptainBadge({ captain }: { captain: "C" | "V" }) {
  const { language } = useLanguage();
  return (
    <span className="squad-captain-role">
      <i
        className={`captain-badge ${
          captain === "C"
            ? "captain-badge--captain"
            : "captain-badge--vice-captain"
        }`}
        aria-label={
          language === "th"
            ? captain === "C"
              ? "กัปตัน"
              : "รองกัปตัน"
            : captain === "C"
              ? "Captain"
              : "Vice-captain"
        }
      >
        {captain}
      </i>
    </span>
  );
}

function formatClientViolation(
  violation: RuleViolation,
  translate: (text: string) => string,
  clubNameById: ReadonlyMap<string, string>,
) {
  const format = (
    template: string,
    values: Record<string, string | number | boolean | undefined>,
  ) =>
    Object.entries(values).reduce(
      (message, [key, value]) =>
        message.replaceAll(
          `{${key}}`,
          value === undefined ? "" : String(value),
        ),
      translate(template),
    );

  switch (violation.code) {
    case "squad_size":
    case "position_quota":
    case "unknown_tier":
      return translate("เกิดข้อผิดพลาด กรุณาโหลดหน้าใหม่");
    case "unavailable_player":
      return translate(
        "นักเตะบางคนไม่พร้อมให้เลือกแล้ว กรุณาเปลี่ยนออกก่อนบันทึกทีม",
      );
    case "duplicate_player":
    case "starter_count":
    case "formation":
    case "bench_order":
    case "captain":
    case "vice_captain":
      return null;
    case "club_quota": {
      const clubId = violation.details?.clubId;
      const clubName =
        typeof clubId === "string"
          ? (clubNameById.get(clubId) ?? translate("สโมสรนี้"))
          : translate("สโมสรนี้");
      return format("คุณเลือกผู้เล่นจากสโมสร {club} เกิน {count} คน", {
        club: clubName,
        count: violation.details?.limit,
      });
    }
    case "foreign_quota":
      return format("คุณเลือกผู้เล่นต่างชาติเกิน {count} คน", {
        count: violation.details?.limit,
      });
    case "tier_quota": {
      const level = violation.details?.level;
      return format(
        level === 1
          ? "ผู้เล่นระดับ 1 รวมกันได้ไม่เกิน {count} คน"
          : "ผู้เล่นระดับ 1–{level} รวมกันได้ไม่เกิน {count} คน",
        {
          level,
          count: violation.details?.limit,
        },
      );
    }
    case "transfer_limit":
      return format(
        "เปลี่ยนนักเตะเกินโควต้าติดลบได้สูงสุด {count} คน (-{points} คะแนน)",
        {
          count: violation.details?.limit,
          points: violation.details?.maximumTransferPoints,
        },
      );
    default:
      return translate(violation.message);
  }
}

function SquadPlayer({
  player,
  onSelect,
  onSwap,
  onRemove,
  onCaptainRoleChange,
  actionsDisabled,
  hideActions,
  swapDisabled,
  captain,
  swapState,
  showCaptainActions,
  showPositionBadgeOnShirt,
  secondaryInfo,
}: {
  player: CompetitionPlayerView;
  onSelect: (
    player: CompetitionPlayerView,
    trigger?: HTMLButtonElement,
  ) => void;
  onSwap: (player: CompetitionPlayerView) => void;
  onRemove: (player: CompetitionPlayerView) => void;
  onCaptainRoleChange: (
    player: CompetitionPlayerView,
    role: "captain" | "vice_captain",
  ) => void;
  actionsDisabled: boolean;
  hideActions: boolean;
  swapDisabled: boolean;
  captain?: "C" | "V";
  swapState?: PlayerSwapState;
  showCaptainActions?: boolean;
  showPositionBadgeOnShirt?: boolean;
  secondaryInfo: SquadSecondaryInfo;
}) {
  const { language } = useLanguage();
  const playerName = localize(player.name, language);
  const ariaLabel =
    swapState === "source"
      ? `ยกเลิกการสลับ ${playerName}`
      : swapState === "available"
        ? `สลับกับ ${playerName}`
        : swapState === "unavailable"
          ? `ไม่สามารถสลับกับ ${playerName}`
          : `ดูข้อมูล ${playerName}`;
  return (
    <Localized>
      <div
        className={`squad-token-shell${swapState ? ` swap-${swapState}` : ""}`}
      >
        {captain && <SquadCaptainBadge captain={captain} />}
        <span className="squad-player-tier">
          <PlayerMetaBadges
            player={player}
            showPosition={false}
            showNationality
          />
        </span>
        <button
          className="squad-token"
          onClick={(event) => onSelect(player, event.currentTarget)}
          aria-label={`${ariaLabel}, ${secondaryInfo.title}`}
          aria-pressed={swapState === "source" ? true : undefined}
          disabled={swapState === "unavailable"}
        >
          <span className="squad-shirt">
            <PlayerKit color={player.color} accent={player.accent} />
            {showPositionBadgeOnShirt && player.position !== "GK" && (
              <span className="squad-position-badge">
                <PositionBadge position={player.position} />
              </span>
            )}
          </span>
          <span
            className={`squad-name squad-name--${player.isThai ? "thai" : "foreign"}`}
            title={
              language === "th"
                ? player.isThai
                  ? "นักเตะไทย"
                  : "นักเตะต่างชาติ"
                : player.isThai
                  ? "Thai player"
                  : "Foreign player"
            }
          >
            {localize(player.shortName, language)}
          </span>
          <span
            className={`squad-fixture${secondaryInfo.opponents?.length ? " squad-fixture--opponents" : ""}`}
            title={secondaryInfo.title}
          >
            {secondaryInfo.opponents?.length ? (
              secondaryInfo.opponents.map((opponent) => (
                <span className="squad-fixture--opponent" key={opponent.id}>
                  <span
                    className={`squad-fixture-venue squad-fixture-venue--${opponent.venue.toLowerCase()}`}
                    aria-hidden="true"
                  >
                    {opponent.venue}
                  </span>
                  <span className="squad-fixture-opponent-name">
                    {opponent.value}
                  </span>
                </span>
              ))
            ) : (
              <>
                {secondaryInfo.showUnavailableIcon && (
                  <TriangleAlert
                    className="me-1 inline size-3 align-text-bottom"
                    aria-hidden="true"
                  />
                )}
                {secondaryInfo.value}
              </>
            )}
          </span>
        </button>
        {!hideActions && !actionsDisabled && (
          <span className="squad-token-actions">
            {showCaptainActions && (
              <>
                {captain !== "C" && (
                  <button
                    type="button"
                    className="squad-token-action squad-captain-action"
                    onClick={() => onCaptainRoleChange(player, "captain")}
                    disabled={actionsDisabled}
                    aria-label={`${translateAction(language, "ตั้งเป็นกัปตัน", "Make captain")} ${playerName}`}
                    title={
                      language === "th" ? "ตั้งเป็นกัปตัน" : "Make captain"
                    }
                  >
                    <i
                      className="captain-badge captain-badge--captain"
                      aria-hidden="true"
                    >
                      C
                    </i>
                  </button>
                )}
                {captain !== "V" && (
                  <button
                    type="button"
                    className="squad-token-action squad-captain-action"
                    onClick={() => onCaptainRoleChange(player, "vice_captain")}
                    disabled={actionsDisabled}
                    aria-label={`${translateAction(language, "ตั้งเป็นรองกัปตัน", "Make vice-captain")} ${playerName}`}
                    title={
                      language === "th"
                        ? "ตั้งเป็นรองกัปตัน"
                        : "Make vice-captain"
                    }
                  >
                    <i
                      className="captain-badge captain-badge--vice-captain"
                      aria-hidden="true"
                    >
                      V
                    </i>
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className="squad-token-action squad-swap-action"
              onClick={() => onSwap(player)}
              disabled={actionsDisabled || swapDisabled}
              aria-label={`${translateAction(language, "สลับตัว", "Swap")} ${playerName}`}
              title={language === "th" ? "สลับตัว" : "Swap"}
            >
              <ArrowLeftRight size={13} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="squad-token-action squad-remove-action"
              onClick={() => onRemove(player)}
              disabled={actionsDisabled}
              aria-label={`${translateAction(language, "ลบ", "Remove")} ${playerName}`}
              title={language === "th" ? "ลบ" : "Remove"}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
    </Localized>
  );
}

function translateAction(language: "th" | "en", thai: string, english: string) {
  return language === "th" ? thai : english;
}

function VacantSquadSlot({
  slotId,
  position,
  onSelect,
  onSwap,
  actionsDisabled,
  hideAction,
  swapDisabled,
  swapState,
  captain,
  savedPlayerName,
  onRestore,
}: {
  slotId: string;
  position: CompetitionPosition;
  onSelect: (trigger: HTMLButtonElement) => void;
  onSwap: () => void;
  actionsDisabled: boolean;
  hideAction: boolean;
  swapDisabled: boolean;
  swapState?: PlayerSwapState;
  captain?: "C" | "V";
  savedPlayerName?: string;
  onRestore?: () => void;
}) {
  const { language, translate } = useLanguage();
  const isSource = swapState === "source";
  const localizedPosition = getLocalizedPositionLabel(position, language);
  const shortPosition = getShortPositionLabel(position);
  const canSelectSlot = !swapState || swapState === "available";
  const restoreLabel = savedPlayerName
    ? translate("คืน {player} จากทีมที่บันทึกไว้").replace(
        "{player}",
        savedPlayerName,
      )
    : null;
  const slotContent = (
    <>
      <span className="vacant-squad-icon">
        <UserRound size={23} aria-hidden="true" />
      </span>
      <span className="squad-name">{shortPosition}</span>
      <span className="squad-fixture">
        {language === "th" ? "ว่าง" : "Vacant"}
      </span>
    </>
  );
  return (
    <div
      className={`squad-token-shell vacant-squad-token-shell${swapState ? ` swap-${swapState}` : ""}`}
    >
      {captain && <SquadCaptainBadge captain={captain} />}
      {canSelectSlot ? (
        <button
          type="button"
          className="vacant-squad-slot"
          id={`squad-vacancy-${slotId}`}
          disabled={actionsDisabled}
          onClick={(event) => onSelect(event.currentTarget)}
          aria-label={
            language === "th"
              ? swapState === "available"
                ? `สลับกับช่องว่าง ${localizedPosition}`
                : `เลือกนักเตะตำแหน่ง ${localizedPosition}`
              : swapState === "available"
                ? `Swap with vacant ${localizedPosition} slot`
                : `Choose a ${localizedPosition}`
          }
        >
          {slotContent}
        </button>
      ) : (
        <div className="vacant-squad-slot">{slotContent}</div>
      )}
      {(!hideAction || isSource) && (
        <button
          type="button"
          className="squad-token-action squad-swap-action"
          id={`squad-vacancy-swap-${slotId}`}
          onClick={onSwap}
          disabled={actionsDisabled || swapDisabled}
          aria-pressed={isSource}
          aria-label={
            language === "th"
              ? isSource
                ? `ยกเลิกการสลับช่องว่าง ${localizedPosition}`
                : `สลับช่องว่าง ${localizedPosition}`
              : isSource
                ? `Cancel swap for vacant ${localizedPosition} slot`
                : `Swap vacant ${localizedPosition} slot`
          }
          title={language === "th" ? "สลับตัว" : "Swap"}
        >
          <ArrowLeftRight size={13} aria-hidden="true" />
        </button>
      )}
      {!hideAction && restoreLabel && onRestore && (
        <button
          type="button"
          className="squad-token-action squad-restore-action"
          onClick={onRestore}
          disabled={actionsDisabled}
          aria-label={restoreLabel}
          title={restoreLabel}
        >
          <Undo2 size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default function TeamClient({
  data,
  fantasy,
  deadlineLabels,
  showSquadGuidance,
}: {
  data: CompetitionDataset;
  fantasy: FantasyState;
  deadlineLabels: Record<Language, string>;
  showSquadGuidance: boolean;
}) {
  const { language, message, translate } = useLanguage();
  const isGuest = useAppIdentity()?.isGuest;
  const { setNavigationBlocked } = useNavigationBlocker();
  const [selected, setSelected] = useState<CompetitionPlayerView | null>(null);
  const [playerDetailsOpen, setPlayerDetailsOpen] = useState(false);
  const [detailsFromMarket, setDetailsFromMarket] = useState(false);
  const [mobileSelection, setMobileSelection] =
    useState<MobilePlayerSelection | null>(null);
  const playerDetailsTrigger = useRef<HTMLButtonElement | null>(null);
  const closeMobileActions = useCallback(() => setMobileSelection(null), []);
  const [mobileVacancy, setMobileVacancy] =
    useState<MobileVacancySelection | null>(null);
  const closeMobileVacancyActions = useCallback(
    () => setMobileVacancy(null),
    [],
  );
  const [swapFrom, setSwapFrom] = useState<string | null>(null);
  const [preferredVacancySlotId, setPreferredVacancySlotId] = useState<
    string | null
  >(null);
  const initialChip =
    fantasy.gameweek.number < THAI_LEAGUE_FANTASY_RULES.wildcardStartGameweek &&
    fantasy.selection.activeChip === "wildcard"
      ? null
      : fantasy.selection.activeChip;
  const [draftChip, setActiveChip] = useState(initialChip);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const isEditable =
    fantasy.gameweek.status === "open" &&
    (remainingMs === null || remainingMs > 0);
  const deadline = Date.parse(fantasy.gameweek.deadlineAt);
  const playersByFantasyId = useMemo(
    () =>
      new Map(
        data.players.flatMap((player) =>
          player.fantasyPlayerId
            ? [[player.fantasyPlayerId, player] as const]
            : [],
        ),
      ),
    [data.players],
  );
  const playerPositionsById = useMemo(
    () =>
      new Map(
        [...playersByFantasyId].map(([fantasyPlayerId, player]) => [
          fantasyPlayerId,
          fantasyPositions[player.position],
        ]),
      ),
    [playersByFantasyId],
  );
  const [draftMembers, setMembers] = useState<DraftLineupMember[]>(() =>
    createSelectionDraft(fantasy.selection.members),
  );
  const [acknowledgedSelection, setAcknowledgedSelection] = useState<{
    revision: number;
    members: readonly SelectionDraftSource[];
    activeChip: FantasyChip | null;
  }>(() => ({
    revision: fantasy.selection.revision,
    members: fantasy.selection.members,
    activeChip: initialChip,
  }));
  // A successful save can arrive before router.refresh() returns newer props.
  // Once locked, always show the most recent confirmed selection we know about.
  const savedSelection =
    fantasy.selection.revision >= acknowledgedSelection.revision
      ? {
          members: fantasy.selection.members,
          activeChip: initialChip,
        }
      : acknowledgedSelection;
  const savedMembers = savedSelection.members;
  const savedChip = savedSelection.activeChip;
  const lockedMembers = useMemo(
    () => createSelectionDraft(savedMembers),
    [savedMembers],
  );
  const members = isEditable ? draftMembers : lockedMembers;
  const activeChip = isEditable ? draftChip : savedChip;
  const [resetMembers, setResetMembers] = useState<DraftLineupMember[] | null>(
    null,
  );
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const resetButton = useRef<HTMLButtonElement>(null);
  const pitch = useRef<HTMLDivElement>(null);
  const resetPressedAt = useRef(-Infinity);
  const [savedPlayersBySlot, setSavedPlayersBySlot] =
    useState<SavedDraftPlayersBySlot>(() =>
      captureSavedDraftPlayers(members, playerPositionsById),
    );
  const [isPending, startTransition] = useTransition();
  const [, startAutoFillTransition] = useTransition();
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [workspaceView, setWorkspaceView] =
    useState<TeamWorkspaceView>("squad");
  const workspaceScrollPositions = useRef<
    Partial<Record<TeamWorkspaceView, number>>
  >({});
  const [squadSecondaryDisplay, setSquadSecondaryDisplay] =
    useState<SquadSecondaryDisplay>("club");
  const [marketPosition, setMarketPosition] = useState("ALL");
  const selectionRevision = useRef(fantasy.selection.revision);
  const router = useRouter();

  const changeSquadSecondaryDisplay = (nextDisplay: SquadSecondaryDisplay) => {
    setSquadSecondaryDisplay(nextDisplay);
    try {
      window.localStorage.setItem(
        SQUAD_SECONDARY_DISPLAY_STORAGE_KEY,
        nextDisplay,
      );
    } catch {
      /* Keep the selection for this visit when storage is unavailable. */
    }
  };

  const scrollToWorkspace = () =>
    document
      .querySelector(".unified-team-workspace")
      ?.scrollIntoView({ block: "start" });

  const changeWorkspaceView = (nextView: TeamWorkspaceView) => {
    if (nextView === workspaceView) {
      return;
    }

    const tabs = document.querySelector<HTMLElement>(
      ".team-workspace-tabs-sticky",
    );
    const topbar = document.querySelector<HTMLElement>(".compact-topbar");
    const tabsArePinned =
      tabs &&
      topbar &&
      Math.abs(
        tabs.getBoundingClientRect().top -
          topbar.getBoundingClientRect().bottom,
      ) <= 1;

    const isCompact = window.matchMedia("(width < 80rem)").matches;
    if (isCompact)
      workspaceScrollPositions.current[workspaceView] = window.scrollY;
    setWorkspaceView(nextView);
    if (isCompact) {
      window.requestAnimationFrame(() => {
        const previousScroll = workspaceScrollPositions.current[nextView];
        if (previousScroll !== undefined) {
          window.scrollTo({ top: previousScroll, behavior: "instant" });
        } else if (tabsArePinned) {
          scrollToWorkspace();
        }
      });
    }
  };

  const resetMarketScroll = useCallback(() => {
    delete workspaceScrollPositions.current.market;
    if (!window.matchMedia("(width < 80rem)").matches) return;
    const market = document.querySelector(".team-workspace--market");
    const tabs = document.querySelector(".team-workspace-tabs-sticky");
    const topbar = document.querySelector(".compact-topbar");
    if (
      market &&
      tabs &&
      topbar &&
      tabs.getBoundingClientRect().top <=
        topbar.getBoundingClientRect().bottom + 1
    ) {
      window.requestAnimationFrame(() =>
        market.scrollIntoView({ block: "start" }),
      );
    }
  }, []);

  const replaceDraftMembers = (nextMembers: DraftLineupMember[]) => {
    if (!canEditNow()) return;
    setMembers(nextMembers);
    setPreferredVacancySlotId((current) =>
      current &&
      nextMembers.some(
        (member) =>
          member.slotId === current && member.fantasyPlayerId === null,
      )
        ? current
        : null,
    );
  };
  const clubNameById = useMemo(
    () =>
      new Map(
        data.players.map((player) => [
          player.clubId,
          translate(localize(player.club, language)),
        ]),
      ),
    [data.players, language, translate],
  );
  const gameweekFixturesByClub = useMemo(
    () => getGameweekFixturesByClub(data.fixtures, fantasy.gameweek.number),
    [data.fixtures, fantasy.gameweek.number],
  );
  const squadSecondaryInfoByFantasyId = useMemo(() => {
    return new Map(
      data.players.flatMap<readonly [string, SquadSecondaryInfo]>((player) => {
        if (!player.fantasyPlayerId) return [];

        if (squadSecondaryDisplay === "total_points") {
          const unavailable = player.isAvailable === false;
          const value = String(player.points);
          const title = `${translate("คะแนนรวม")}: ${value}`;
          return [
            [
              player.fantasyPlayerId,
              {
                value,
                title: unavailable
                  ? `${title}, ${translate("ไม่พร้อมให้เลือก")}`
                  : title,
                showUnavailableIcon: unavailable,
              },
            ],
          ];
        }

        const latestMatch = player.recentMatches[0];
        const secondaryInfo: SquadSecondaryInfo =
          squadSecondaryDisplay === "club"
            ? {
                value: localize(player.clubShort, language),
                title: `${translate("สโมสร")}: ${localize(player.club, language)}`,
              }
            : squadSecondaryDisplay === "opponent"
              ? getGameweekOpponentInfo(
                  gameweekFixturesByClub.get(player.clubId) ?? [],
                  player.clubId,
                  fantasy.gameweek.number,
                  language,
                )
              : squadSecondaryDisplay === "latest_points"
                ? {
                    value: latestMatch ? String(latestMatch.points) : "—",
                    title: latestMatch
                      ? `GW${latestMatch.matchweek}: ${latestMatch.points} ${translate("คะแนน")}`
                      : translate("ยังไม่มีผลการแข่งขัน"),
                  }
                : squadSecondaryDisplay === "form"
                  ? {
                      value: Number.isFinite(player.form)
                        ? player.form.toFixed(1)
                        : "—",
                      title: `${translate("ฟอร์ม")}: ${Number.isFinite(player.form) ? player.form.toFixed(1) : "—"}`,
                    }
                  : {
                      value: `${player.selected.toFixed(1)}%`,
                      title: `${translate("ความนิยม")}: ${player.selected.toFixed(1)}%`,
                    };
        return [[player.fantasyPlayerId, secondaryInfo]];
      }),
    );
  }, [
    gameweekFixturesByClub,
    data.players,
    fantasy.gameweek.number,
    language,
    squadSecondaryDisplay,
    translate,
  ]);
  const getSquadSecondaryInfo = (player: CompetitionPlayerView) =>
    player.isAvailable === false && squadSecondaryDisplay !== "total_points"
      ? {
          value: translate("ไม่พร้อมให้เลือก"),
          title: translate(
            "นักเตะบางคนไม่พร้อมให้เลือกแล้ว กรุณาเปลี่ยนออกก่อนบันทึกทีม",
          ),
        }
      : player.fantasyPlayerId
        ? (squadSecondaryInfoByFantasyId.get(player.fantasyPlayerId) ?? {
            value: "—",
            title: "—",
          })
        : { value: "—", title: "—" };
  const lineupAssignments = useMemo<LineupPlayer[]>(
    () =>
      members.flatMap((member) => {
        const fantasyPlayerId = member.fantasyPlayerId;
        const squadPlayer = fantasyPlayerId
          ? playersByFantasyId.get(fantasyPlayerId)
          : null;
        return squadPlayer && fantasyPlayerId
          ? [
              {
                id: fantasyPlayerId,
                clubId: squadPlayer.clubId,
                position: fantasyPositions[squadPlayer.position],
                tier: squadPlayer.tier,
                isThai: squadPlayer.isThai,
                isAvailable: squadPlayer.isAvailable !== false,
                lineupRole: member.lineupRole,
                benchOrder: member.benchOrder,
                captainRole: member.captainRole,
              },
            ]
          : [];
      }),
    [members, playersByFantasyId],
  );
  const vacancies = useMemo(
    () =>
      members.filter(
        (member) =>
          member.fantasyPlayerId === null && member.vacancyPosition !== null,
      ),
    [members],
  );
  const validSwapTargetSlotIds = useMemo(() => {
    if (!swapFrom) return new Set<string>();
    return getValidDraftSwapTargetSlotIds(
      members,
      swapFrom,
      playerPositionsById,
    );
  }, [members, playerPositionsById, swapFrom]);
  const swappableSlotIds = useMemo(() => {
    return new Set(
      members.flatMap((member) =>
        getValidDraftSwapTargetSlotIds(
          members,
          member.slotId,
          playerPositionsById,
        ).size > 0
          ? [member.slotId]
          : [],
      ),
    );
  }, [members, playerPositionsById]);
  const squadSlots = members.flatMap((member) => {
    const player = member.fantasyPlayerId
      ? (playersByFantasyId.get(member.fantasyPlayerId) ?? null)
      : null;
    const position =
      player?.position ??
      (member.vacancyPosition
        ? competitionPositions[member.vacancyPosition]
        : null);
    return position ? [{ player, member, position }] : [];
  });
  const starterSlots = squadSlots.filter(
    (item) => item.member.lineupRole === "starter",
  );
  const benchSlots = squadSlots
    .filter((item) => item.member.lineupRole === "bench")
    .sort((a, b) => (a.member.benchOrder ?? 99) - (b.member.benchOrder ?? 99));
  const captainId = members.find(
    (member) => member.captainRole === "captain",
  )?.fantasyPlayerId;
  const viceCaptainId = members.find(
    (member) => member.captainRole === "vice_captain",
  )?.fantasyPlayerId;
  const selectedMember = selected?.fantasyPlayerId
    ? members.find(
        (member) => member.fantasyPlayerId === selected.fantasyPlayerId,
      )
    : null;
  const mobileMember = mobileSelection
    ? members.find(
        (member) =>
          member.fantasyPlayerId === mobileSelection.player.fantasyPlayerId,
      )
    : null;
  const selectedGameweekFixtures = selected
    ? (gameweekFixturesByClub.get(selected.clubId) ?? [])
    : [];
  const showGameweekFixtures = hasDeferredGameweekFixture(
    selectedGameweekFixtures,
    data.fixtures,
    fantasy.gameweek.number,
  );
  const selectedFixtures = useMemo(() => {
    if (!selected) return [];

    return data.fixtures
      .filter(
        (fixture) =>
          fixture.status !== "finished" &&
          fixture.status !== "cancelled" &&
          (fixture.home.id === selected.clubId ||
            fixture.away.id === selected.clubId),
      )
      .sort((fixtureA, fixtureB) => {
        const kickoffA = fixtureA.kickoffAt
          ? new Date(fixtureA.kickoffAt).getTime()
          : Number.POSITIVE_INFINITY;
        const kickoffB = fixtureB.kickoffAt
          ? new Date(fixtureB.kickoffAt).getTime()
          : Number.POSITIVE_INFINITY;
        return kickoffA - kickoffB || fixtureA.matchweek - fixtureB.matchweek;
      })
      .slice(0, 5);
  }, [data.fixtures, selected]);
  const selectedRecentMatches = useMemo(() => {
    if (!selected) return [];
    const fixturesById = new Map(
      data.fixtures.map((fixture) => [fixture.id, fixture]),
    );

    return selected.recentMatches.flatMap((match) => {
      const fixture = fixturesById.get(match.fixtureId);
      if (!fixture) return [];
      const isHome = fixture.home.id === selected.clubId;
      return [
        {
          ...match,
          opponent: isHome ? fixture.away : fixture.home,
        },
      ];
    });
  }, [data.fixtures, selected]);
  const selectedPlayerName = selected
    ? translate(localize(selected.name, language))
    : "";
  const showPurchaseGuidance =
    (showSquadGuidance || isGuest) && isEditable && vacancies.length > 0;
  const interactionsDisabled = !isEditable || isAutoFilling;
  // Background tabs can delay the countdown callback until after the deadline.
  function canEditNow() {
    return !interactionsDisabled && Date.now() < deadline;
  }
  const remaining = Math.max(0, remainingMs ?? 0);
  const remainingDays = Math.floor(remaining / 86_400_000);
  const remainingHours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const remainingMinutes = Math.floor((remaining % 3_600_000) / 60_000);
  const completeSelectionMembers = useMemo(
    () => getCompleteSelectionMembers(members),
    [members],
  );
  const hasVacancies = completeSelectionMembers === null;
  const transferCount = useMemo(
    () =>
      getCountedTransfers(
        fantasy.selection.baselineSquadIds,
        members.flatMap((member) =>
          member.fantasyPlayerId ? [member.fantasyPlayerId] : [],
        ),
      ),
    [fantasy.selection.baselineSquadIds, members],
  );
  const transferLimitViolations = useMemo(
    () =>
      hasVacancies
        ? []
        : validateTransferLimit({
            freeTransfersBefore: fantasy.team.freeTransfers,
            transferCount,
            wildcard: activeChip === "wildcard",
            openingGameweek: fantasy.team.openingGameweek,
          }),
    [
      activeChip,
      fantasy.team.openingGameweek,
      fantasy.team.freeTransfers,
      hasVacancies,
      transferCount,
    ],
  );
  const transferUsage = useMemo(
    () =>
      getTransferUsage({
        freeTransfersBefore: fantasy.team.freeTransfers,
        transferCount,
        wildcard: activeChip === "wildcard",
        openingGameweek: fantasy.team.openingGameweek,
      }),
    [
      activeChip,
      fantasy.team.freeTransfers,
      fantasy.team.openingGameweek,
      transferCount,
    ],
  );
  const squadPlayers = squadSlots.flatMap((slot) =>
    slot.player ? [slot.player] : [],
  );
  const foreignPlayers = squadPlayers.filter((player) => !player.isThai).length;
  const levelOne = squadPlayers.filter((player) => player.tier === 1).length;
  const tierOneLimit = cumulativeTierLimits.get(1) ?? 0;
  const isTierQuotaOver = levelOne > tierOneLimit;
  const isTierQuotaWarning = isTierQuotaOver && !fantasy.selection.tierRelief;
  const tierQuotaSummary = translate("ระดับ 1: {count}/{limit} คน")
    .replace("{count}", String(levelOne))
    .replace("{limit}", String(tierOneLimit));
  const { freeTransfersRemaining, hasUnlimitedTransfers, transferPoints } =
    transferUsage;
  const isOverFreeTransferLimit = transferPoints > 0;
  const unlimitedTransfersLabel =
    activeChip === "wildcard"
      ? translate("Wildcard ทำงานอยู่ · ไม่หักคะแนน และเก็บสิทธิ์ฟรีไว้")
      : translate("Gameweek แรกที่เริ่มเล่น เปลี่ยนได้ไม่จำกัด");
  const lineupValidationViolations = useMemo(() => {
    const violations = validateLineup(
      lineupAssignments,
      THAI_LEAGUE_FANTASY_RULES,
      fantasy.selection.tierRelief?.allowedPlayerIds,
    );
    return hasVacancies
      ? violations.filter((violation) =>
          [
            "club_quota",
            "foreign_quota",
            "tier_quota",
            "unknown_tier",
            "unavailable_player",
          ].includes(violation.code),
        )
      : violations;
  }, [hasVacancies, lineupAssignments, fantasy.selection.tierRelief]);
  const clientValidationMessages = useMemo(() => {
    return [
      ...new Set(
        [...lineupValidationViolations, ...transferLimitViolations].flatMap(
          (violation) => {
            const message = formatClientViolation(
              violation,
              translate,
              clubNameById,
            );
            return message ? [message] : [];
          },
        ),
      ),
    ];
  }, [
    clubNameById,
    lineupValidationViolations,
    transferLimitViolations,
    translate,
  ]);
  const captaincyValidationMessages = useMemo(
    () =>
      lineupValidationViolations
        .filter(
          (violation) =>
            violation.code === "captain" || violation.code === "vice_captain",
        )
        .map((violation) => translate(violation.message)),
    [lineupValidationViolations, translate],
  );
  const hasClientValidationErrors = clientValidationMessages.length > 0;
  const transferWarningMessage = useMemo(() => {
    if (!transferUsage || transferUsage.transferPoints <= 0) return null;
    return translate("เปลี่ยนเกินสิทธิ์ฟรีจะถูกหักคะแนน");
  }, [transferUsage, translate]);
  const draftSelectionMembers = useMemo(
    () =>
      members.flatMap((member) =>
        member.fantasyPlayerId
          ? [
              {
                fantasyPlayerId: member.fantasyPlayerId,
                lineupRole: member.lineupRole,
                benchOrder: member.benchOrder,
                captainRole: member.captainRole,
              },
            ]
          : [],
      ),
    [members],
  );
  const hasUnsavedChanges =
    isEditable &&
    (!haveSameSelectionMembers(draftSelectionMembers, savedMembers) ||
      activeChip !== savedChip);
  const { baselineMembers, baselineActiveChip } = fantasy.selection;
  // Reset is hidden rather than disabled, so wait until the browser has checked
  // the deadline before offering it.
  const canResetTeam =
    remainingMs !== null &&
    !interactionsDisabled &&
    !isPending &&
    baselineMembers !== null &&
    (!haveSameSelectionMembers(draftSelectionMembers, baselineMembers) ||
      activeChip !== baselineActiveChip);
  // A complete saved team needs no notice: the banner already says editing is
  // closed. Only explain states where the manager would score nothing.
  const lockedStatus = isEditable
    ? null
    : fantasy.gameweek.status === "planned"
      ? translate("ยังไม่เปิดรับการจัดทีม")
      : savedMembers.length === 15
        ? null
        : translate(
            "หมดเวลาแล้ว ยังไม่ได้บันทึกทีมครบ 15 คน เกมวีคนี้จะไม่ได้คะแนน",
          );

  const getSwapState = (slotId: string): PlayerSwapState | undefined => {
    if (!swapFrom) return undefined;
    if (slotId === swapFrom) return "source";
    return validSwapTargetSlotIds.has(slotId) ? "available" : "unavailable";
  };

  const getVacancySwapState = (slotId: string): PlayerSwapState | undefined =>
    getSwapState(slotId);

  useEffect(() => {
    let storedDisplay: string | null = null;
    try {
      storedDisplay = window.localStorage.getItem(
        SQUAD_SECONDARY_DISPLAY_STORAGE_KEY,
      );
    } catch {
      /* Keep the default when storage is unavailable. */
    }

    if (!isSquadSecondaryDisplay(storedDisplay)) {
      return;
    }

    const frame = window.requestAnimationFrame(() =>
      setSquadSecondaryDisplay(storedDisplay),
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let timer: number | undefined;
    let refreshed = false;
    const updateRemaining = () => {
      window.clearTimeout(timer);
      const remaining = Math.max(0, deadline - Date.now());
      setRemainingMs(remaining);
      if (!remaining || fantasy.gameweek.status !== "open") {
        setSwapFrom(null);
        if (!refreshed) {
          refreshed = true;
          setMobileSelection(null);
          setMobileVacancy(null);
          setPlayerDetailsOpen(false);
          setResetConfirmOpen(false);
          if (fantasy.gameweek.status === "open") router.refresh();
        }
        return;
      }
      timer = window.setTimeout(updateRemaining, Math.min(30_000, remaining));
    };
    updateRemaining();
    document.addEventListener("visibilitychange", updateRemaining);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", updateRemaining);
    };
  }, [deadline, fantasy.gameweek.status, router]);

  useEffect(() => {
    setNavigationBlocked(hasUnsavedChanges);
    return () => setNavigationBlocked(false);
  }, [hasUnsavedChanges, setNavigationBlocked]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!swapFrom) return;

    const source = document.querySelector<HTMLElement>(".swap-source");
    if (window.matchMedia("(width >= 80rem)").matches) {
      source?.querySelector<HTMLButtonElement>(":scope > button")?.focus({
        preventScroll: true,
      });
    }

    const cancelSwapOnEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        !window.matchMedia("(width >= 80rem)").matches
      )
        return;
      event.preventDefault();
      setSwapFrom(null);
      window.requestAnimationFrame(() => {
        source
          ?.querySelector<HTMLButtonElement>(
            ":scope > .squad-token, :scope > .vacant-squad-slot",
          )
          ?.focus({ preventScroll: true });
      });
    };

    const cancelSwapOnOutsideClick = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(
          ".squad-token-shell:is(.swap-source, .swap-available) > button",
        )
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setSwapFrom(null);
    };

    document.addEventListener("click", cancelSwapOnOutsideClick, true);
    document.addEventListener("keydown", cancelSwapOnEscape);
    return () => {
      document.removeEventListener("click", cancelSwapOnOutsideClick, true);
      document.removeEventListener("keydown", cancelSwapOnEscape);
    };
  }, [swapFrom]);

  const showDeadlinePassed = () =>
    toast.warning(translate("เลย Deadline ของ Gameweek นี้แล้ว"), {
      id: "team-deadline-passed",
      description: translate("การเปลี่ยนแปลงล่าสุดไม่ได้ถูกบันทึก"),
      duration: 8000,
    });

  const saveTeam = () => {
    if (!canEditNow()) {
      showDeadlinePassed();
      return;
    }
    if (!completeSelectionMembers || !fantasy.selection.id) return;
    if (captaincyValidationMessages.length > 0) {
      toast.error(translate("บันทึกทีมไม่ได้"), {
        description: captaincyValidationMessages.map(translate).join(" · "),
      });
      return;
    }
    const submittedMembers = members;
    startTransition(async () => {
      try {
        const result = await saveFantasySelectionAction({
          selectionId: fantasy.selection.id!,
          expectedRevision: selectionRevision.current,
          members: completeSelectionMembers,
          activeChip,
        });
        if (result.ok) {
          if (result.firstSquadSaved) trackEvent("first_squad_saved");
          selectionRevision.current = result.revision;
          setAcknowledgedSelection({
            revision: result.revision,
            members: completeSelectionMembers,
            activeChip,
          });
          setSavedPlayersBySlot(
            captureSavedDraftPlayers(submittedMembers, playerPositionsById),
          );
          toast.success(translate(result.message), {
            description: fantasy.selection.tierRelief
              ? levelOne > 5
                ? translate(
                    "ระดับ 1 เหลือ {count}/5 คน · ยังใช้สิทธิ์ผ่อนผัน",
                  ).replace("{count}", String(levelOne))
                : translate("กลับเข้าโควตาแล้ว ซื้อขายระดับ 1 ได้ตามปกติ")
              : undefined,
          });
          router.refresh();
        } else if (result.deadlinePassed) {
          showDeadlinePassed();
        } else {
          toast.error(translate(result.message), {
            description: result.violations?.map(translate).join(" · "),
            duration: result.conflict ? Infinity : undefined,
            action: result.conflict
              ? {
                  label: translate("โหลดทีมล่าสุด"),
                  onClick: () => window.location.reload(),
                }
              : undefined,
          });
        }
      } catch {
        toast.error(translate("บันทึกทีมไม่สำเร็จ"), {
          description: translate(
            "การเปลี่ยนแปลงยังไม่ถูกบันทึก กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง",
          ),
        });
      }
    });
  };

  const resetTeam = () => {
    setResetConfirmOpen(false);
    if (!canResetTeam || !baselineMembers || !canEditNow()) return;
    const nextMembers = createSelectionDraft(baselineMembers);
    setMembers(nextMembers);
    setResetMembers(nextMembers);
    setActiveChip(baselineActiveChip);
    setSwapFrom(null);
    setPreferredVacancySlotId(null);
    setPlayerDetailsOpen(false);
    // The Reset button disappears, so keep keyboard focus beside it.
    pitch.current?.focus({ preventScroll: true });
  };

  // Resetting can put Auto-fill or the confirmation under the pointer, so the
  // second half of a double-click or double-tap must not reach them. Touch taps
  // do not report a click count on every browser, so compare times instead.
  const followsResetPress = (event: { timeStamp: number }) =>
    event.timeStamp - resetPressedAt.current < 500;

  // Holding Enter must not flip the confirmation open and closed.
  const ignoreHeldKey = (event: {
    repeat: boolean;
    preventDefault(): void;
  }) => {
    if (event.repeat) event.preventDefault();
  };

  const autoFillVacancies = () => {
    if (!canEditNow() || vacancies.length === 0) return;
    setIsAutoFilling(true);
    startAutoFillTransition(async () => {
      try {
        const result = await suggestFantasyAutoFillAction({ members });
        if (!result.ok) {
          toast.error(translate("เติมทีมอัตโนมัติไม่สำเร็จ"), {
            description: translate(result.message),
          });
          return;
        }
        replaceDraftMembers(result.members);
        setSwapFrom(null);
        setPlayerDetailsOpen(false);
      } catch {
        toast.error(translate("เติมทีมอัตโนมัติไม่สำเร็จ"), {
          description: translate(
            "กรุณาตรวจสอบการเชื่อมต่อแล้วลองเติมทีมอีกครั้ง",
          ),
        });
      } finally {
        setIsAutoFilling(false);
      }
    });
  };

  const saveButton = (
    <button
      type="button"
      className="primary-button compact-auto-fill-button squad-pitch-action squad-save-button"
      onClick={saveTeam}
      disabled={
        isPending ||
        isAutoFilling ||
        !isEditable ||
        !hasUnsavedChanges ||
        hasVacancies ||
        hasClientValidationErrors ||
        captaincyValidationMessages.length > 0
      }
      aria-busy={isPending}
      title={
        !isEditable
          ? "ปิดรับการจัดทีมแล้ว"
          : hasClientValidationErrors
            ? clientValidationMessages[0]
            : captaincyValidationMessages.length > 0
              ? captaincyValidationMessages[0]
              : !hasUnsavedChanges
                ? "ยังไม่มีการเปลี่ยนแปลง"
                : undefined
      }
    >
      {isPending ? (
        <LoaderCircle className="spin" size={15} aria-hidden="true" />
      ) : (
        <Save size={15} aria-hidden="true" />
      )}
      {isPending ? "กำลังบันทึกทีม…" : "บันทึกทีม"}
    </button>
  );

  const selectChip = (chip: FantasyChip) => {
    if (!canEditNow()) return;
    setActiveChip((current) => (current === chip ? null : chip));
  };

  const startSwap = (player: CompetitionPlayerView) => {
    if (!canEditNow() || !player.fantasyPlayerId) return;
    const member = members.find(
      (item) => item.fantasyPlayerId === player.fantasyPlayerId,
    );
    if (!member || !swappableSlotIds.has(member.slotId)) return;
    setSwapFrom(member.slotId);
    setPreferredVacancySlotId(null);
    setPlayerDetailsOpen(false);
  };

  const startVacancySwap = (slotId: string) => {
    if (!canEditNow()) return;
    if (swapFrom === slotId) {
      setSwapFrom(null);
      return;
    }
    if (!swappableSlotIds.has(slotId)) return;
    setSwapFrom(slotId);
    setPreferredVacancySlotId(null);
    setPlayerDetailsOpen(false);
  };

  const removePlayer = (player: CompetitionPlayerView) => {
    if (!canEditNow() || !player.fantasyPlayerId) return;
    const member = members.find(
      (item) => item.fantasyPlayerId === player.fantasyPlayerId,
    );
    if (!member) return;
    const nextMembers = removePlayerFromDraft(
      members,
      player.fantasyPlayerId,
      fantasyPositions[player.position],
    );
    setMembers(nextMembers);
    setSwapFrom(null);
    setPreferredVacancySlotId(null);
    setPlayerDetailsOpen(false);
  };

  const restoreSavedPlayer = (slotId: string) => {
    if (!canEditNow()) return;
    const restoredMembers = restoreSavedPlayerToDraft(
      members,
      slotId,
      savedPlayersBySlot,
    );
    if (!restoredMembers) return;
    setMembers(restoredMembers);
    setSwapFrom(null);
    setPreferredVacancySlotId(null);
    setPlayerDetailsOpen(false);
  };

  const getSavedPlayerNameForVacancy = (slotId: string) => {
    const savedPlayer = getRestorableSavedPlayer(
      members,
      slotId,
      savedPlayersBySlot,
    );
    if (!savedPlayer) return undefined;
    const player = playersByFantasyId.get(savedPlayer.fantasyPlayerId);
    return player ? localize(player.name, language) : undefined;
  };

  const getRestoreLabelForVacancy = (slotId: string) => {
    const savedPlayerName = getSavedPlayerNameForVacancy(slotId);
    return savedPlayerName
      ? translate("คืน {player} จากทีมที่บันทึกไว้").replace(
          "{player}",
          savedPlayerName,
        )
      : null;
  };

  const assignCaptain = (
    player: CompetitionPlayerView,
    role: "captain" | "vice_captain",
  ) => {
    if (!canEditNow() || !player.fantasyPlayerId) return;
    const oppositeRole = role === "captain" ? "vice_captain" : "captain";
    setMembers((current) => {
      const target = current.find(
        (member) => member.fantasyPlayerId === player.fantasyPlayerId,
      );
      if (!target || target.lineupRole !== "starter") return current;
      const previous = current.find((member) => member.captainRole === role);
      return current.map((member) => ({
        ...member,
        captainRole:
          member.slotId === target.slotId
            ? role
            : target.captainRole === oppositeRole &&
                member.slotId === previous?.slotId
              ? oppositeRole
              : member.captainRole === role
                ? "none"
                : member.captainRole,
      }));
    });
    setPlayerDetailsOpen(false);
  };

  const openPlayerDetails = (
    player: CompetitionPlayerView,
    fromMarket = false,
  ) => {
    setDetailsFromMarket(fromMarket);
    setSelected(player);
    setPlayerDetailsOpen(true);
  };

  const selectPlayer = (
    player: CompetitionPlayerView,
    trigger?: HTMLButtonElement,
  ) => {
    if (!player.fantasyPlayerId) return;
    if (!swapFrom) {
      setPreferredVacancySlotId(null);
      playerDetailsTrigger.current = trigger ?? null;
      if (trigger && window.matchMedia("(width < 80rem)").matches) {
        setMobileSelection({ player, trigger });
      } else {
        openPlayerDetails(player);
      }
      return;
    }
    if (!canEditNow()) {
      setSwapFrom(null);
      return;
    }
    const target = members.find(
      (member) => member.fantasyPlayerId === player.fantasyPlayerId,
    );
    if (!target) return;
    if (swapFrom === target.slotId) {
      setSwapFrom(null);
      return;
    }
    if (!validSwapTargetSlotIds.has(target.slotId)) return;
    setMembers(
      (current) =>
        swapDraftLineupMembers(current, swapFrom, target.slotId) ?? current,
    );
    setSwapFrom(null);
  };

  const chooseVacancyPlayer = (
    slotId: string,
    position: CompetitionPosition,
  ) => {
    if (!canEditNow()) return;
    setPreferredVacancySlotId(slotId);
    setMarketPosition(position);
    if (window.matchMedia("(width < 80rem)").matches) {
      resetMarketScroll();
      changeWorkspaceView("market");
      window.requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>(".compact-market-list")
          ?.focus({ preventScroll: true });
      });
    }
  };

  const renderCaptainChoice = (role: "captain" | "vice_captain") => {
    const playerId = role === "captain" ? captainId : viceCaptainId;
    const otherId = role === "captain" ? viceCaptainId : captainId;
    const label = translate(role === "captain" ? "กัปตัน" : "รองกัปตัน");
    const player = playerId ? playersByFantasyId.get(playerId) : null;
    if (player) {
      return (
        <span>
          {label} · {localize(player.shortName, language)}
        </span>
      );
    }
    if (hasVacancies || !isEditable) return null;
    const placeholder = translate(
      role === "captain" ? "เลือกกัปตัน" : "เลือกรองกัปตัน",
    );
    return (
      <Select<string>
        value={null}
        disabled={interactionsDisabled || isPending}
        onValueChange={(value) => {
          const chosen = value ? playersByFantasyId.get(value) : null;
          if (chosen) assignCaptain(chosen, role);
        }}
      >
        <SelectTrigger
          className="team-captain-choice max-w-full"
          aria-label={placeholder}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {starterSlots.flatMap(({ player: starter }) =>
            starter?.fantasyPlayerId && starter.fantasyPlayerId !== otherId
              ? [
                  <SelectItem
                    key={starter.fantasyPlayerId}
                    value={starter.fantasyPlayerId}
                  >
                    {localize(starter.name, language)}
                  </SelectItem>,
                ]
              : [],
          )}
        </SelectContent>
      </Select>
    );
  };

  const renderMarketDraftStatus = () => {
    const chipLabel = activeChip
      ? translate(
          {
            triple_captain: "กัปตัน ×3",
            bench_boost: "นับตัวสำรอง",
            wildcard: "ซื้อขายตัวอิสระ",
          }[activeChip],
        )
      : null;
    return (
      <div
        className="team-draft-status team-draft-status--market"
        data-localize="off"
      >
        <div role="status">
          <strong>
            {lockedStatus ??
              translate("นักเตะ {count}/15 คน").replace(
                "{count}",
                String(squadPlayers.length),
              )}
          </strong>
          {isEditable && (
            <div>
              {hasUnsavedChanges
                ? translate("ยังไม่ได้บันทึกการเปลี่ยนแปลง")
                : savedMembers.length === 15
                  ? translate("บันทึกทีมแล้ว")
                  : translate("ยังไม่ได้บันทึกทีม")}
            </div>
          )}
          {isEditable &&
            captaincyValidationMessages.map((message) => (
              <div key={message}>{message}</div>
            ))}
          {chipLabel && (
            <div>
              {translate("ตัวช่วยพิเศษที่ใช้งาน")} · {chipLabel}
            </div>
          )}
        </div>
        <div className="team-captain-choices">
          {renderCaptainChoice("captain")}
          {renderCaptainChoice("vice_captain")}
        </div>
      </div>
    );
  };

  const selectVacancy = (
    slotId: string,
    position: CompetitionPosition,
    trigger?: HTMLButtonElement,
  ) => {
    if (!canEditNow()) {
      setSwapFrom(null);
      return;
    }
    if (!swapFrom) {
      if (trigger && window.matchMedia("(width < 80rem)").matches) {
        setPreferredVacancySlotId(null);
        setMobileVacancy({ slotId, position, trigger });
        return;
      }
      chooseVacancyPlayer(slotId, position);
      return;
    }
    if (swapFrom === slotId) {
      setSwapFrom(null);
      return;
    }
    if (!validSwapTargetSlotIds.has(slotId)) return;
    setMembers(
      (current) => swapDraftLineupMembers(current, swapFrom, slotId) ?? current,
    );
    setSwapFrom(null);
  };

  return (
    <AppShell>
      <main
        id="main-content"
        className="content product-content"
        data-swap-active={swapFrom ? "" : undefined}
      >
        <PageHeader title="ทีมของฉัน" />
        <section className="gameweek-banner compact-gameweek">
          <div className="compact-gameweek__desktop">
            <GameweekDetails
              deadlineLabels={deadlineLabels}
              gameweekNumber={fantasy.gameweek.number}
              isEditable={isEditable}
              seasonFinished={fantasy.seasonFinished}
              language={language}
              translate={translate}
              remainingDays={remainingDays}
              remainingHours={remainingHours}
              remainingMinutes={remainingMinutes}
              remainingMs={remainingMs}
            />
          </div>
          <Accordion className="compact-gameweek__mobile" defaultValue={[]}>
            <AccordionItem value="gameweek">
              <AccordionTrigger className="compact-gameweek__trigger">
                <span className="compact-gameweek__title">
                  <span>GAMEWEEK</span>
                  <strong>{fantasy.gameweek.number}</strong>
                  {!isEditable ? (
                    <small>
                      {translate(
                        fantasy.seasonFinished
                          ? "ฤดูกาลสิ้นสุดแล้ว"
                          : "ปิดรับการจัดทีมแล้ว",
                      )}
                    </small>
                  ) : null}
                </span>
              </AccordionTrigger>
              <AccordionContent className="compact-gameweek__content">
                <GameweekDetails
                  deadlineLabels={deadlineLabels}
                  gameweekNumber={fantasy.gameweek.number}
                  isEditable={isEditable}
                  seasonFinished={fantasy.seasonFinished}
                  language={language}
                  translate={translate}
                  remainingDays={remainingDays}
                  remainingHours={remainingHours}
                  remainingMinutes={remainingMinutes}
                  remainingMs={remainingMs}
                  showGameweek={false}
                />
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
        {showPurchaseGuidance || isGuest ? (
          <div className="team-squad-guidance-group">
            {showPurchaseGuidance ? (
              <p className="team-squad-guidance">
                {translate(
                  "ซื้อนักเตะจากตลาดนักเตะให้ครบ 15 คนแล้วจัด 11 ตัวจริงลงสนามกันเลย",
                )}
              </p>
            ) : null}
            {isGuest ? (
              <p className="team-squad-guidance team-squad-guidance--guest">
                {translate(
                  "ทดลองเล่นได้ก่อนแต่แนะนำให้สมัครสมาชิกเพื่อป้องกันประวัติการเล่นสูญหาย",
                )}
              </p>
            ) : null}
          </div>
        ) : null}

        <Tabs
          className={`team-workspace-tabs-sticky team-workspace-tabs-sticky--${workspaceView}`}
          value={workspaceView}
          onValueChange={(value) => {
            if (value === "squad" || value === "market") {
              changeWorkspaceView(value);
            }
          }}
        >
          <TabsList
            className="segment-tabs team-workspace-tabs"
            aria-label={translate("สลับมุมมองทีม")}
          >
            <TabsTrigger value="squad">
              <Shirt size={17} aria-hidden="true" />
              นักเตะในทีม
            </TabsTrigger>
            <TabsTrigger value="market">
              <Search size={17} aria-hidden="true" />
              ตลาดนักเตะ
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div
          className={`unified-team-workspace team-workspace--${workspaceView}`}
        >
          <div className="product-card squad-card">
            <section
              className="squad-quota-summary"
              aria-label={translate("โควต้านักเตะ")}
            >
              <div className="compact-transfer-stats">
                <div>
                  <span>
                    {message(
                      isOverFreeTransferLimit
                        ? "teamTransferHit"
                        : "teamFreeTransfers",
                    )}
                  </span>
                  <strong
                    className={
                      hasUnlimitedTransfers
                        ? "compact-transfer-unlimited"
                        : isOverFreeTransferLimit
                          ? "compact-transfer-overage"
                          : undefined
                    }
                    aria-label={
                      hasUnlimitedTransfers
                        ? unlimitedTransfersLabel
                        : undefined
                    }
                    title={
                      hasUnlimitedTransfers
                        ? unlimitedTransfersLabel
                        : undefined
                    }
                  >
                    {hasUnlimitedTransfers
                      ? "∞"
                      : isOverFreeTransferLimit
                        ? translate("-{points} คะแนน").replace(
                            "{points}",
                            String(transferPoints),
                          )
                        : freeTransfersRemaining}
                  </strong>
                </div>
                <div>
                  <span>{translate("ต่างชาติ")}</span>
                  <strong>
                    <span className="quota-count-current">
                      {foreignPlayers}
                    </span>
                    /{THAI_LEAGUE_FANTASY_RULES.foreignPlayerLimit}
                  </strong>
                </div>
                <div
                  className={`compact-tier-quota-stat${isTierQuotaWarning ? " compact-tier-quota-stat--over" : ""}`}
                >
                  <span className="compact-tier-quota-stat-label">
                    {translate("ระดับ 1")}
                    <Popover>
                      <PopoverTrigger
                        className="compact-tier-quota-info compact-tier-quota-info--inline"
                        aria-label={translate("ดูวิธีนับโควต้าระดับ")}
                      >
                        <CircleHelp size={13} aria-hidden="true" />
                      </PopoverTrigger>
                      <PopoverContent
                        className="compact-tier-quota-popover"
                        align="end"
                        side="bottom"
                        sideOffset={7}
                      >
                        <PopoverHeader>
                          <PopoverTitle>
                            {translate("โควต้านักเตะระดับ 1")}
                          </PopoverTitle>
                          <PopoverDescription>
                            {translate(
                              "ผู้เล่นระดับ 1 รวมกันได้ไม่เกิน {count} คน",
                            ).replace("{count}", String(tierOneLimit))}
                            <br />
                            {translate(
                              "ระดับ 2 เติมได้จนครบทีม 15 คน ไม่จำเป็นต้องมีระดับ 1",
                            )}
                          </PopoverDescription>
                        </PopoverHeader>
                      </PopoverContent>
                    </Popover>
                  </span>
                  <strong aria-hidden="true">
                    <span className="quota-count-current">{levelOne}</span>/
                    {tierOneLimit}
                  </strong>
                  <span
                    className="sr-only"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {tierQuotaSummary}
                    {isTierQuotaWarning ? `, ${translate("เกินโควต้า")}` : ""}
                  </span>
                </div>
              </div>
            </section>
            <section
              className="squad-chip-toolbar"
              aria-label={translate("ตัวช่วยพิเศษ")}
            >
              <div className="squad-chip-toolbar__desktop">
                <ChipToolbarTitle label={translate("ตัวช่วยพิเศษ")} />
                <ChipOptions
                  activeChip={activeChip}
                  chipsRemaining={fantasy.chipsRemaining}
                  gameweekNumber={fantasy.gameweek.number}
                  interactionsDisabled={interactionsDisabled}
                  onChipSelect={selectChip}
                  translate={translate}
                />
              </div>
              <Accordion
                className="squad-chip-toolbar__mobile"
                defaultValue={[]}
              >
                <AccordionItem value="chips">
                  <AccordionTrigger className="squad-chip-toolbar__trigger">
                    <ChipToolbarTitle label={translate("ตัวช่วยพิเศษ")} />
                  </AccordionTrigger>
                  <AccordionContent className="squad-chip-toolbar__content">
                    <ChipOptions
                      activeChip={activeChip}
                      chipsRemaining={fantasy.chipsRemaining}
                      gameweekNumber={fantasy.gameweek.number}
                      interactionsDisabled={interactionsDisabled}
                      onChipSelect={selectChip}
                      translate={translate}
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </section>
            <div className={`squad-display-control ${styles.displayControl}`}>
              <span id="squad-secondary-display-label">
                {translate("แสดงใต้ชื่อนักเตะ")}
              </span>
              <Select<SquadSecondaryDisplay>
                value={squadSecondaryDisplay}
                onValueChange={(value) => {
                  if (value) changeSquadSecondaryDisplay(value);
                }}
              >
                <SelectTrigger
                  aria-labelledby="squad-secondary-display-label"
                  size="sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="club">
                    {translate("สโมสรนักเตะ")}
                  </SelectItem>
                  <SelectItem value="opponent">
                    {translate("คู่แข่งใน GW นี้")}
                  </SelectItem>
                  <SelectItem value="latest_points">
                    {translate("คะแนน GW ล่าสุด")}
                  </SelectItem>
                  <SelectItem value="total_points">
                    {translate("คะแนนรวม")}
                  </SelectItem>
                  <SelectItem value="form">{translate("ฟอร์ม")}</SelectItem>
                  <SelectItem value="popularity">
                    {translate("ความนิยม")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            {fantasy.selection.tierRelief && isTierQuotaOver && (
              <div className="squad-validation-alert" role="status">
                <TriangleAlert size={18} aria-hidden="true" />
                <span>
                  {translate("คุณเพิ่มนักเตะระดับ 1 เข้าทีมอีกไม่ได้")}
                </span>
                <Popover>
                  <PopoverTrigger
                    className="compact-tier-quota-info squad-tier-relief-info"
                    aria-label={translate("ดูรายละเอียดข้อจำกัดนักเตะระดับ 1")}
                  >
                    <CircleHelp size={18} aria-hidden="true" />
                  </PopoverTrigger>
                  <PopoverContent
                    className="compact-tier-quota-popover"
                    align="end"
                    side="bottom"
                    sideOffset={7}
                  >
                    <PopoverHeader>
                      <PopoverTitle>
                        {translate("ข้อจำกัดนักเตะระดับ 1")}
                      </PopoverTitle>
                      <PopoverDescription>
                        {translate(
                          "ระบบได้มีการเปลี่ยนแปลงระดับนักเตะ ทำให้ทีมของคุณมีนักเตะเกินโควต้าระดับ คุณไม่สามารถนำนักเตะระดับ 1 เข้าทีมเพิ่มเติมจนกว่าทีมคุณจะกลับมามีจำนวนนักเตะไม่เกินโควต้า คุณน่าจะพยายามผ่องถ่ายนักเตะระดับ 1 ออกจากทีมบ้างเพื่อเคลียร์ข้อจำกัดนี้ หรือคุณจะคงนักเตะระดับ 1 ที่มีอยู่แล้วไว้ในทีมต่อไปก็ได้",
                        )}
                      </PopoverDescription>
                    </PopoverHeader>
                  </PopoverContent>
                </Popover>
              </div>
            )}
            {hasClientValidationErrors && (
              <>
                {clientValidationMessages.map((message) => (
                  <div
                    className="squad-validation-alert"
                    key={message}
                    role="alert"
                  >
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>{message}</span>
                  </div>
                ))}
              </>
            )}
            {transferWarningMessage ? (
              <div className="squad-validation-alert" role="alert">
                <TriangleAlert size={18} aria-hidden="true" />
                <span>{transferWarningMessage}</span>
              </div>
            ) : null}
            {lockedStatus && (
              <p
                className="squad-deadline-status"
                role="status"
                data-localize="off"
              >
                {lockedStatus}
              </p>
            )}
            {isEditable && captaincyValidationMessages.length > 0 && (
              <div className="squad-captain-validation" data-localize="off">
                <div role="status">
                  {captaincyValidationMessages.map((message) => (
                    <div key={message}>{message}</div>
                  ))}
                </div>
                <div className="team-captain-choices">
                  {!captainId && renderCaptainChoice("captain")}
                  {!viceCaptainId && renderCaptainChoice("vice_captain")}
                </div>
              </div>
            )}
            <p className="sr-only" role="status" data-localize="off">
              {resetMembers !== null && draftMembers === resetMembers
                ? translate("รีเซ็ตทีมแล้ว")
                : null}
            </p>
            <div className="squad-pitch" ref={pitch} tabIndex={-1}>
              <div className="squad-pitch-actions">
                {saveButton}
                <div className="squad-pitch-secondary-actions">
                  {vacancies.length > 0 && (
                    <button
                      type="button"
                      className="secondary-button compact-auto-fill-button squad-pitch-action squad-auto-fill-button"
                      disabled={!isEditable || isAutoFilling}
                      onClick={(event) => {
                        if (!followsResetPress(event)) autoFillVacancies();
                      }}
                      aria-busy={isAutoFilling}
                      title={
                        !isEditable
                          ? translate("ปิดรับการจัดทีมแล้ว")
                          : undefined
                      }
                    >
                      {isAutoFilling ? (
                        <LoaderCircle
                          className="spin"
                          size={15}
                          aria-hidden="true"
                        />
                      ) : (
                        <WandSparkles size={15} aria-hidden="true" />
                      )}
                      {isAutoFilling
                        ? translate("กำลังเติม…")
                        : translate("จัดตัวอัตโนมัติ")}
                    </button>
                  )}
                  {canResetTeam && (
                    <button
                      ref={resetButton}
                      type="button"
                      className="secondary-button compact-auto-fill-button squad-pitch-action squad-reset-button"
                      onKeyDown={ignoreHeldKey}
                      onClick={(event) => {
                        if (followsResetPress(event)) return;
                        resetPressedAt.current = event.timeStamp;
                        if (hasUnsavedChanges) setResetConfirmOpen(true);
                        else resetTeam();
                      }}
                      aria-label={translate("รีเซ็ตทีม")}
                      title={translate("รีเซ็ตทีม")}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <div className="field-lines">
                <span />
                <i />
                <b />
              </div>
              <div className="squad-rows">
                {rows.map((position) => (
                  <div
                    className={`squad-row squad-${position.toLowerCase()}`}
                    key={position}
                  >
                    {starterSlots
                      .filter((slot) => slot.position === position)
                      .map((slot) =>
                        slot.player ? (
                          <SquadPlayer
                            key={slot.member.slotId}
                            player={slot.player}
                            onSelect={selectPlayer}
                            onSwap={startSwap}
                            onRemove={removePlayer}
                            onCaptainRoleChange={assignCaptain}
                            actionsDisabled={interactionsDisabled}
                            hideActions={Boolean(swapFrom)}
                            swapDisabled={
                              !swappableSlotIds.has(slot.member.slotId)
                            }
                            swapState={getSwapState(slot.member.slotId)}
                            showCaptainActions
                            captain={
                              slot.player.fantasyPlayerId === captainId
                                ? "C"
                                : slot.player.fantasyPlayerId === viceCaptainId
                                  ? "V"
                                  : undefined
                            }
                            showPositionBadgeOnShirt={false}
                            secondaryInfo={getSquadSecondaryInfo(slot.player)}
                          />
                        ) : (
                          <VacantSquadSlot
                            key={slot.member.slotId}
                            slotId={slot.member.slotId}
                            position={slot.position}
                            onSelect={(trigger) =>
                              selectVacancy(
                                slot.member.slotId,
                                slot.position,
                                trigger,
                              )
                            }
                            onSwap={() => startVacancySwap(slot.member.slotId)}
                            actionsDisabled={interactionsDisabled}
                            hideAction={Boolean(swapFrom)}
                            swapDisabled={
                              !swappableSlotIds.has(slot.member.slotId)
                            }
                            swapState={getVacancySwapState(slot.member.slotId)}
                            captain={
                              slot.member.captainRole === "captain"
                                ? "C"
                                : slot.member.captainRole === "vice_captain"
                                  ? "V"
                                  : undefined
                            }
                            savedPlayerName={getSavedPlayerNameForVacancy(
                              slot.member.slotId,
                            )}
                            onRestore={() =>
                              restoreSavedPlayer(slot.member.slotId)
                            }
                          />
                        ),
                      )}
                  </div>
                ))}
              </div>
            </div>
            <div className="bench-panel">
              <div className="bench-title">
                <div>
                  <h3>ม้านั่งสำรอง</h3>
                </div>
              </div>
              <div className="bench-grid">
                {benchSlots.map((slot, index) => (
                  <div className="bench-item" key={slot.member.slotId}>
                    <b>{index === 0 ? "GK" : index}</b>
                    {slot.player ? (
                      <SquadPlayer
                        player={slot.player}
                        onSelect={selectPlayer}
                        onSwap={startSwap}
                        onRemove={removePlayer}
                        onCaptainRoleChange={assignCaptain}
                        actionsDisabled={interactionsDisabled}
                        hideActions={Boolean(swapFrom)}
                        swapDisabled={!swappableSlotIds.has(slot.member.slotId)}
                        swapState={getSwapState(slot.member.slotId)}
                        showPositionBadgeOnShirt
                        secondaryInfo={getSquadSecondaryInfo(slot.player)}
                      />
                    ) : (
                      <VacantSquadSlot
                        slotId={slot.member.slotId}
                        position={slot.position}
                        onSelect={(trigger) =>
                          selectVacancy(
                            slot.member.slotId,
                            slot.position,
                            trigger,
                          )
                        }
                        onSwap={() => startVacancySwap(slot.member.slotId)}
                        actionsDisabled={interactionsDisabled}
                        hideAction={Boolean(swapFrom)}
                        swapDisabled={!swappableSlotIds.has(slot.member.slotId)}
                        swapState={getVacancySwapState(slot.member.slotId)}
                        captain={
                          slot.member.captainRole === "captain"
                            ? "C"
                            : slot.member.captainRole === "vice_captain"
                              ? "V"
                              : undefined
                        }
                        savedPlayerName={getSavedPlayerNameForVacancy(
                          slot.member.slotId,
                        )}
                        onRestore={() => restoreSavedPlayer(slot.member.slotId)}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <TransfersClient
            data={data}
            fantasy={fantasy}
            activeChip={activeChip}
            isEditable={isEditable}
            members={members}
            onMembersChange={replaceDraftMembers}
            onPlayerSelect={(player) => {
              playerDetailsTrigger.current = null;
              openPlayerDetails(player, true);
            }}
            onPlayerRemove={removePlayer}
            isAutoFilling={isAutoFilling}
            preferredVacancySlotId={preferredVacancySlotId}
            position={marketPosition}
            onPositionChange={setMarketPosition}
            onFiltersChange={resetMarketScroll}
            validationMessages={isEditable ? clientValidationMessages : []}
            draftStatus={renderMarketDraftStatus()}
          />
        </div>
      </main>

      {mobileSelection && mobileMember && (
        <MobilePlayerActions
          selection={mobileSelection}
          slotId={mobileMember.slotId}
          editable={!interactionsDisabled}
          canSwap={swappableSlotIds.has(mobileMember.slotId)}
          canCaptain={mobileMember.lineupRole === "starter"}
          onClose={closeMobileActions}
          onRemove={() => removePlayer(mobileSelection.player)}
          onSwap={() => startSwap(mobileSelection.player)}
          onCaptain={() => assignCaptain(mobileSelection.player, "captain")}
          onViceCaptain={() =>
            assignCaptain(mobileSelection.player, "vice_captain")
          }
          onDetails={() => openPlayerDetails(mobileSelection.player)}
        />
      )}

      {mobileVacancy && (
        <MobileVacancyActions
          selection={mobileVacancy}
          canSwap={swappableSlotIds.has(mobileVacancy.slotId)}
          restoreLabel={getRestoreLabelForVacancy(mobileVacancy.slotId)}
          onClose={closeMobileVacancyActions}
          onChoose={() =>
            chooseVacancyPlayer(mobileVacancy.slotId, mobileVacancy.position)
          }
          onSwap={() => startVacancySwap(mobileVacancy.slotId)}
          onRestore={() => restoreSavedPlayer(mobileVacancy.slotId)}
        />
      )}

      <AlertDialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <AlertDialogContent
          className="product-dialog"
          data-localize="off"
          onKeyDown={(event) => {
            if (event.key === "Enter") ignoreHeldKey(event);
          }}
          finalFocus={() => {
            if (resetButton.current) return resetButton.current;
            // Returning the pitch would focus its first player instead.
            pitch.current?.focus({ preventScroll: true });
            return false;
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{translate("รีเซ็ตทีม?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {translate(
                fantasy.team.openingGameweek
                  ? "การแก้ไขที่ยังไม่ได้บันทึกจะหายไป และนักเตะทั้ง 15 ช่องจะว่าง"
                  : "การแก้ไขที่ยังไม่ได้บันทึกจะหายไป และทีมจะกลับเป็นชุดต้นเกมวีค",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{translate("กลับไปจัดทีม")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(event) => {
                if (followsResetPress(event)) return;
                resetPressedAt.current = event.timeStamp;
                resetTeam();
              }}
            >
              {translate("รีเซ็ตทีม")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={playerDetailsOpen}
        onOpenChange={setPlayerDetailsOpen}
        onOpenChangeComplete={(open) => !open && setSelected(null)}
      >
        {selected && (
          <DialogContent
            mobileLayout="sheet"
            className="product-dialog accessible-player-modal"
            finalFocus={() => playerDetailsTrigger.current ?? true}
            closeLabel={translate("ปิด")}
          >
            <div className="modal-player-top">
              <PlayerKit
                color={selected.color}
                accent={selected.accent}
                size="large"
              />
              <div className="modal-player-identity">
                <DialogHeader className="modal-player-heading">
                  <DialogTitle>{selectedPlayerName}</DialogTitle>
                  <DialogDescription>
                    {localize(selected.club, language)}
                  </DialogDescription>
                </DialogHeader>
                <div className="modal-player-position-badge">
                  <PlayerMetaBadges player={selected} />
                </div>
              </div>
            </div>
            <div className="player-detail-grid team-player-detail-grid">
              <div>
                <span>คะแนนรวมฤดูกาล</span>
                <strong>{selected.points}</strong>
              </div>
              <div>
                <span>
                  {translate("คะแนนนัดล่าสุด")}
                  {selected.recentMatches[0] &&
                    ` · GW${selected.recentMatches[0].matchweek}`}
                </span>
                <strong>{selected.recentMatches[0]?.points ?? "—"}</strong>
                {!selected.recentMatches[0] && (
                  <span>{translate("ยังไม่มีผลการแข่งขัน")}</span>
                )}
              </div>
              <div>
                <span>ฟอร์ม</span>
                <strong>{selected.form}</strong>
              </div>
            </div>
            <div className="player-match-sections">
              {showGameweekFixtures && (
                <section
                  className="player-match-section"
                  aria-labelledby="player-gameweek-fixtures-title"
                >
                  <div className="player-match-section-heading">
                    <CalendarDays size={18} aria-hidden="true" />
                    <h3 id="player-gameweek-fixtures-title">
                      {translate("โปรแกรมใน GW นี้")}
                    </h3>
                  </div>
                  <PlayerFixtureCards
                    fixtures={selectedGameweekFixtures}
                    clubId={selected.clubId}
                    showDate
                  />
                </section>
              )}
              <section
                className="player-match-section"
                aria-labelledby="player-recent-matches-title"
              >
                <div className="player-match-section-heading">
                  <History size={18} aria-hidden="true" />
                  <h3 id="player-recent-matches-title">5 นัดล่าสุด</h3>
                </div>
                {selectedRecentMatches.length > 0 ? (
                  <div className="player-match-strip">
                    {selectedRecentMatches.map((match) => (
                      <article
                        className="player-match-card"
                        key={match.fixtureId}
                      >
                        <span className="player-match-gameweek">
                          GW <strong>{match.matchweek}</strong>
                        </span>
                        <strong
                          className="player-match-opponent"
                          title={localize(match.opponent.name, language)}
                        >
                          {localize(match.opponent.shortName, language)}
                        </strong>
                        <span className="player-match-points">
                          <strong>{match.points}</strong> <span>คะแนน</span>
                        </span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="player-fixtures-empty">ยังไม่มีผลการแข่งขัน</p>
                )}
              </section>
              <section
                className="player-match-section"
                aria-labelledby="player-upcoming-fixtures-title"
              >
                <div className="player-match-section-heading">
                  <CalendarDays size={18} aria-hidden="true" />
                  <h3 id="player-upcoming-fixtures-title">5 โปรแกรมถัดไป</h3>
                </div>
                {selectedFixtures.length > 0 ? (
                  <PlayerFixtureCards
                    fixtures={selectedFixtures}
                    clubId={selected.clubId}
                  />
                ) : (
                  <p className="player-fixtures-empty">ยังไม่มีโปรแกรมถัดไป</p>
                )}
              </section>
            </div>
            <DialogFooter className="modal-actions border-t-0">
              {selectedMember && (
                <>
                  <button
                    type="button"
                    className="secondary-button danger-button"
                    disabled={interactionsDisabled}
                    onClick={() => removePlayer(selected)}
                  >
                    <Trash2 size={17} aria-hidden="true" /> ลบ
                  </button>
                  <button
                    type="button"
                    className={`secondary-button${detailsFromMarket ? " market-detail-lineup-action" : ""}`}
                    disabled={
                      interactionsDisabled ||
                      !selectedMember ||
                      !swappableSlotIds.has(selectedMember.slotId)
                    }
                    onClick={() => startSwap(selected)}
                  >
                    <ArrowLeftRight size={17} aria-hidden="true" /> สลับตัว
                  </button>
                  <button
                    type="button"
                    className={`secondary-button${detailsFromMarket ? " market-detail-lineup-action" : ""}`}
                    disabled={
                      interactionsDisabled ||
                      selectedMember.lineupRole !== "starter"
                    }
                    onClick={() => assignCaptain(selected, "captain")}
                  >
                    <i
                      className="captain-badge captain-badge--captain dialog-captain-icon"
                      aria-hidden="true"
                    >
                      C
                    </i>
                    กัปตัน
                  </button>
                  <button
                    type="button"
                    className={`secondary-button${detailsFromMarket ? " market-detail-lineup-action" : ""}`}
                    disabled={
                      interactionsDisabled ||
                      selectedMember.lineupRole !== "starter"
                    }
                    onClick={() => assignCaptain(selected, "vice_captain")}
                  >
                    <i
                      className="captain-badge captain-badge--vice-captain dialog-captain-icon"
                      aria-hidden="true"
                    >
                      V
                    </i>
                    รองกัปตัน
                  </button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </AppShell>
  );
}
