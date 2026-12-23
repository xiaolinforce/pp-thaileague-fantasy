"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import {
  ArrowDownUp,
  CircleHelp,
  Plus,
  Search,
  TriangleAlert,
  UserMinus,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ClubColor } from "@/components/fantasy/club-colors";
import {
  getLocalizedPositionLabel,
  Localized,
  useLanguage,
} from "@/components/fantasy/i18n";
import { PlayerIdentity } from "@/components/fantasy/player-identity";
import { PositionBadge } from "@/components/fantasy/position-badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { FantasyState } from "@/data/fantasy";
import {
  localize,
  type CompetitionPosition,
  type CompetitionDataset,
  type CompetitionPlayerView,
} from "@/lib/competition-types";
import {
  fillPreferredOrFirstMatchingDraftVacancy,
  type DraftLineupMember,
} from "@/lib/fantasy/team-draft";
import { isTierOneAllowed } from "@/lib/fantasy/tier-relief";
import {
  getCountedTransfers,
  getCumulativeTierLimits,
  getTransferUsage,
  THAI_LEAGUE_FANTASY_RULES,
  type FantasyChip,
  type FantasyPosition,
} from "@/lib/fantasy/rules";

const marketBatchSize = 50;
const competitionPositions: Record<FantasyPosition, CompetitionPosition> = {
  goalkeeper: "GK",
  defender: "DEF",
  midfielder: "MID",
  forward: "FWD",
};
const fantasyPositions: Record<CompetitionPosition, FantasyPosition> = {
  GK: "goalkeeper",
  DEF: "defender",
  MID: "midfielder",
  FWD: "forward",
};
const cumulativeTierLimits = new Map(
  getCumulativeTierLimits().map(({ level, limit }) => [level, limit]),
);

function MarketPlayerSearch({
  query,
  onQueryChange,
  suggestions,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  suggestions?: string[];
}) {
  const { translate } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const hasQuery = query.trim() !== "";
  const searchLabel = translate("ค้นหาชื่อนักเตะ");
  const clearLabel = translate("ล้างคำค้น");
  const inputProps = {
    className: "market-search-input",
    placeholder: searchLabel,
    "aria-label": searchLabel,
  };

  if (!suggestions) {
    return (
      <div className="search-field compact-market-search">
        <Search size={17} aria-hidden="true" />
        <Input
          {...inputProps}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange("")}
            aria-label={clearLabel}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <Autocomplete.Root
      items={hasQuery ? [query, ...suggestions] : []}
      filter={null}
      value={query}
      onValueChange={(value, details) => {
        if (details.reason === "escape-key") return;
        onQueryChange(value);
        const hasValue = value.trim() !== "";
        if (details.reason === "input-change" || !hasValue) {
          setIsOpen(hasValue);
        }
      }}
      open={isOpen && hasQuery}
      onOpenChange={setIsOpen}
      openOnInputClick={hasQuery}
    >
      <Autocomplete.InputGroup className="search-field compact-market-search has-[:focus-visible]:border-ring!">
        <Search size={17} aria-hidden="true" />
        <Autocomplete.Input render={<Input {...inputProps} />} />
        <Autocomplete.Clear aria-label={clearLabel} tabIndex={0}>
          <X size={15} aria-hidden="true" />
        </Autocomplete.Clear>
      </Autocomplete.InputGroup>
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} className="isolate z-50">
          <Autocomplete.Popup className="max-h-[min(16rem,var(--available-height))] w-(--anchor-width) overflow-y-auto overscroll-contain rounded-lg bg-popover text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10">
            <Autocomplete.List aria-label={searchLabel} className="p-1">
              {(name: string, index: number) => (
                <Autocomplete.Item
                  key={name}
                  value={name}
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {index === 0 && (
                    <Search size={15} className="shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">
                    {name}
                  </span>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}

export default function TransfersClient({
  data,
  fantasy,
  activeChip,
  isEditable,
  members,
  onMembersChange,
  onPlayerSelect,
  onPlayerRemove,
  isAutoFilling,
  preferredVacancySlotId,
  position,
  onPositionChange,
  onFiltersChange,
  validationMessages = [],
  draftStatus,
}: {
  data: CompetitionDataset;
  fantasy: FantasyState;
  activeChip: FantasyChip | null;
  isEditable: boolean;
  members: DraftLineupMember[];
  onMembersChange: (members: DraftLineupMember[]) => void;
  onPlayerSelect: (player: CompetitionPlayerView) => void;
  onPlayerRemove: (player: CompetitionPlayerView) => void;
  isAutoFilling: boolean;
  preferredVacancySlotId: string | null;
  position: string;
  onPositionChange: (position: string) => void;
  onFiltersChange?: () => void;
  validationMessages?: readonly string[];
  draftStatus?: ReactNode;
}) {
  const { language, message, translate } = useLanguage();
  const filterGroupId = useId();
  const [query, setQuery] = useState("");
  const [clubId, setClubId] = useState("all");
  const [tier, setTier] = useState("all");
  const [nationality, setNationality] = useState("all");
  const [sort, setSort] = useState("points");
  const [expandedResults, setExpandedResults] = useState({
    filters: "",
    limit: marketBatchSize,
  });
  const [filterAccordionValue, setFilterAccordionValue] = useState<string[]>(
    [],
  );

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 48rem)");
    const syncFilterVisibility = () => {
      setFilterAccordionValue(desktopQuery.matches ? ["filters"] : []);
    };

    syncFilterVisibility();
    desktopQuery.addEventListener("change", syncFilterVisibility);
    return () =>
      desktopQuery.removeEventListener("change", syncFilterVisibility);
  }, []);

  const clubs = useMemo(
    () =>
      [...data.clubs].sort((clubA, clubB) =>
        localize(clubA.shortName, language).localeCompare(
          localize(clubB.shortName, language),
          language === "th" ? "th-TH" : "en",
        ),
      ),
    [data.clubs, language],
  );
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
  const ownedIds = useMemo(
    () =>
      new Set(
        members.flatMap((member) =>
          member.fantasyPlayerId ? [member.fantasyPlayerId] : [],
        ),
      ),
    [members],
  );
  const currentSquadIds = members.flatMap((member) =>
    member.fantasyPlayerId ? [member.fantasyPlayerId] : [],
  );
  const netTransferCount = getCountedTransfers(
    fantasy.selection.baselineSquadIds,
    currentSquadIds,
  );
  const hasUnlimitedOpeningTransfers = fantasy.team.openingGameweek;
  const hasActiveWildcard = activeChip === "wildcard";
  const transferUsage = getTransferUsage({
    freeTransfersBefore: fantasy.team.freeTransfers,
    transferCount: netTransferCount,
    wildcard: hasActiveWildcard,
    openingGameweek: hasUnlimitedOpeningTransfers,
  });
  const { freeTransfersRemaining, hasUnlimitedTransfers, transferPoints } =
    transferUsage;
  const isOverFreeTransferLimit = transferPoints > 0;
  const unlimitedTransfersLabel = hasActiveWildcard
    ? translate("Wildcard ทำงานอยู่ · ไม่หักคะแนน และเก็บสิทธิ์ฟรีไว้")
    : translate("Gameweek แรกที่เริ่มเล่น เปลี่ยนได้ไม่จำกัด");
  const vacancies = members.filter(
    (member) =>
      member.fantasyPlayerId === null && member.vacancyPosition !== null,
  );
  const vacantPositions = new Set(
    vacancies.map((member) => competitionPositions[member.vacancyPosition!]),
  );
  const players = data.players
    .filter((player) => player.fantasyPlayerId && player.isAvailable !== false)
    .filter((player) => clubId === "all" || player.clubId === clubId)
    .filter((player) => position === "ALL" || player.position === position)
    .filter((player) => tier === "all" || player.tier === Number(tier))
    .filter(
      (player) =>
        nationality === "all" ||
        (nationality === "thai" ? player.isThai : !player.isThai),
    )
    .filter((player) =>
      `${player.name.th} ${player.name.en} ${player.shortName.th} ${player.shortName.en}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) => {
      if (sort === "tier") return a.tier - b.tier || b.points - a.points;
      if (sort === "popularity")
        return b.selected - a.selected || b.points - a.points;
      return sort === "form" ? b.form - a.form : b.points - a.points;
    });
  const filters = JSON.stringify([
    query,
    clubId,
    position,
    tier,
    nationality,
    sort,
  ]);
  const previousFilters = useRef(filters);
  const filtersAtDialogOpen = useRef(filters);
  useEffect(() => {
    if (previousFilters.current === filters) return;
    previousFilters.current = filters;
    onFiltersChange?.();
  }, [filters, onFiltersChange]);
  const limit =
    expandedResults.filters === filters
      ? expandedResults.limit
      : marketBatchSize;
  const visiblePlayers = players.slice(0, limit);
  const hasMorePlayers = visiblePlayers.length < players.length;
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasMorePlayers) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setExpandedResults({ filters, limit: limit + marketBatchSize });
      },
      { rootMargin: "0px 0px 320px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filters, hasMorePlayers, limit]);

  const squadPlayers = members.flatMap((member) => {
    const player = member.fantasyPlayerId
      ? playersByFantasyId.get(member.fantasyPlayerId)
      : null;
    return player ? [player] : [];
  });
  const levelOne = squadPlayers.filter((player) => player.tier === 1).length;
  const foreignPlayers = squadPlayers.filter((player) => !player.isThai).length;
  const positionQuotaStats = (
    Object.keys(competitionPositions) as FantasyPosition[]
  ).map((fantasyPosition) => {
    const position = competitionPositions[fantasyPosition];
    return {
      position,
      used: squadPlayers.filter((player) => player.position === position)
        .length,
      limit: THAI_LEAGUE_FANTASY_RULES.positionLimits[fantasyPosition],
    };
  });
  const tierOneLimit = cumulativeTierLimits.get(1) ?? 0;
  const isTierQuotaOver = levelOne > tierOneLimit;
  const isTierQuotaWarning = isTierQuotaOver && !fantasy.selection.tierRelief;
  const tierQuotaSummary = translate("ระดับ 1: {count}/{limit} คน")
    .replace("{count}", String(levelOne))
    .replace("{limit}", String(tierOneLimit));
  const tierPurchaseBlockedMessage = isTierQuotaOver
    ? translate("ซื้อระดับ 1 คนใหม่ไม่ได้ขณะยังเกินโควตา")
    : translate(
        "ระดับ 1 ครบ {count} คนแล้ว กรุณาเลือกระดับ 2 หรือเปลี่ยนผู้เล่นระดับ 1 ออก",
      ).replace("{count}", String(tierOneLimit));
  function choosePlayer(player: CompetitionPlayerView) {
    if (isAutoFilling) return;
    if (!isEditable) {
      toast.warning(translate("ปิดรับการจัดทีมสำหรับ Gameweek นี้แล้ว"));
      return;
    }
    if (!player.fantasyPlayerId || player.isAvailable === false) return;
    if (ownedIds.has(player.fantasyPlayerId)) return;
    if (isTierPurchaseBlocked(player)) {
      toast.error(tierPurchaseBlockedMessage);
      return;
    }
    const nextMembers = fillPreferredOrFirstMatchingDraftVacancy(
      members,
      preferredVacancySlotId,
      fantasyPositions[player.position],
      player.fantasyPlayerId,
    );
    if (!nextMembers) return;
    onMembersChange(nextMembers);

    const clubLimit = THAI_LEAGUE_FANTASY_RULES.sameClubLimit;
    const foreignLimit = THAI_LEAGUE_FANTASY_RULES.foreignPlayerLimit;
    const clubCount = squadPlayers.filter(
      (selected) => selected.clubId === player.clubId,
    ).length;
    const warnings: string[] = [];
    if (clubCount >= clubLimit) {
      warnings.push(
        translate("คุณเลือกผู้เล่นจากสโมสร {club} เกิน {count} คน")
          .replace("{club}", localize(player.club, language))
          .replace("{count}", String(clubLimit)),
      );
    }
    if (!player.isThai && foreignPlayers >= foreignLimit) {
      warnings.push(
        translate("คุณเลือกผู้เล่นต่างชาติเกิน {count} คน").replace(
          "{count}",
          String(foreignLimit),
        ),
      );
    }
    for (const warning of warnings) toast.warning(warning);
  }

  function isTierPurchaseBlocked(player: CompetitionPlayerView) {
    if (
      player.tier !== 1 ||
      !player.fantasyPlayerId ||
      ownedIds.has(player.fantasyPlayerId)
    )
      return false;
    return !isTierOneAllowed(
      [
        ...squadPlayers.map((p) => ({ id: p.fantasyPlayerId!, tier: p.tier })),
        { id: player.fantasyPlayerId, tier: player.tier },
      ],
      fantasy.selection.tierRelief?.allowedPlayerIds,
    );
  }

  const activeFilterCount = [
    query !== "",
    clubId !== "all",
    position !== "ALL",
    tier !== "all",
    nationality !== "all",
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0 || sort !== "points";
  const filterButtonLabel = `${translate("กรองนักเตะ")} (${activeFilterCount})`;

  function clearMarketFilters() {
    setQuery("");
    setClubId("all");
    onPositionChange("ALL");
    setTier("all");
    setNationality("all");
    setSort("points");
  }

  const resetFiltersButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="compact-market-reset-filters"
      onClick={clearMarketFilters}
      disabled={!hasActiveFilters}
    >
      {translate("ล้างตัวกรอง")}
    </Button>
  );

  const renderFilterOptions = (
    group: string,
    legend: string,
    value: string,
    onChange: (value: string) => void,
    options: { value: string; label: string; content: ReactNode }[],
  ) => (
    <fieldset
      className={`compact-market-filter-options compact-market-filter-options--${group}`}
    >
      <legend>{translate(legend)}</legend>
      <div className="compact-market-filter-option-grid">
        {options.map((option) => (
          <label
            className="compact-market-filter-option"
            key={option.value}
            title={option.label}
          >
            <input
              className="sr-only"
              type="radio"
              name={`${filterGroupId}-${group}`}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              aria-label={option.label}
            />
            {option.content}
          </label>
        ))}
      </div>
    </fieldset>
  );

  const renderMarketFilters = (isDialog = false) => (
    <div className="compact-market-toolbar">
      <div className="compact-market-primary-filters">
        <MarketPlayerSearch
          query={query}
          onQueryChange={setQuery}
          suggestions={
            isDialog
              ? [
                  ...new Set(
                    players.map((player) => localize(player.name, language)),
                  ),
                ]
                  .filter((name) => name !== query)
                  .slice(0, 10)
              : undefined
          }
        />
        {isDialog && (
          <span className="compact-market-filter-label">
            {translate("สโมสร")}
          </span>
        )}
        <Select
          value={clubId}
          onValueChange={(value) => value && setClubId(String(value))}
        >
          <SelectTrigger aria-label="กรองสโมสร">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              <span className="market-select-item">
                <span className="market-select-dot market-select-dot--all" />
                ทุกสโมสร
              </span>
            </SelectItem>
            {clubs.map((club) => (
              <SelectItem value={club.id} key={club.id}>
                <span className="market-select-item">
                  <ClubColor
                    color={club.colors[0]}
                    secondaryColor={club.colors[1]}
                    label={localize(club.shortName, language)}
                    size="medium"
                  />
                  {localize(club.shortName, language)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {isDialog && (
        <div className="compact-market-direct-filters">
          {renderFilterOptions(
            "position",
            "ตำแหน่ง",
            position,
            onPositionChange,
            [
              {
                value: "ALL",
                label: translate("ทุกตำแหน่ง"),
                content: (
                  <span className="position-badge position-all">ALL</span>
                ),
              },
              ...(["GK", "DEF", "MID", "FWD"] as const).map(
                (filterPosition) => ({
                  value: filterPosition,
                  label: getLocalizedPositionLabel(filterPosition, language),
                  content: <PositionBadge position={filterPosition} />,
                }),
              ),
            ],
          )}
          {renderFilterOptions(
            "nationality",
            "สัญชาติ",
            nationality,
            setNationality,
            [
              {
                value: "all",
                label: translate("ทุกสัญชาติ"),
                content: translate("ทั้งหมด"),
              },
              {
                value: "thai",
                label: translate("นักเตะไทย"),
                content: (
                  <span
                    className="market-select-nationality-badge market-select-nationality-badge--thai"
                    aria-hidden="true"
                  />
                ),
              },
              {
                value: "foreign",
                label: translate("นักเตะต่างชาติ"),
                content: (
                  <span
                    className="market-select-nationality-badge market-select-nationality-badge--foreign"
                    aria-hidden="true"
                  >
                    F
                  </span>
                ),
              },
            ],
          )}
          {renderFilterOptions("tier", "ระดับ", tier, setTier, [
            {
              value: "all",
              label: translate("ทุกระดับ"),
              content: translate("ทั้งหมด"),
            },
            ...([1, 2] as const).map((filterTier) => ({
              value: String(filterTier),
              label: translate(filterTier === 1 ? "ระดับ 1" : "ระดับ 2"),
              content: (
                <span
                  className={`market-select-tier-badge market-select-tier-badge--${filterTier}`}
                  aria-hidden="true"
                >
                  {filterTier}
                </span>
              ),
            })),
          ])}
        </div>
      )}
      <div className="compact-position-nationality-filters">
        <Select
          value={position}
          onValueChange={(value) => value && onPositionChange(String(value))}
        >
          <SelectTrigger aria-label="กรองตำแหน่งผู้เล่น">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">
              <span className="market-select-item">
                <span className="market-select-dot market-select-dot--all" />
                ทุกตำแหน่ง
              </span>
            </SelectItem>
            {(["GK", "DEF", "MID", "FWD"] as const).map((filterPosition) => (
              <SelectItem value={filterPosition} key={filterPosition}>
                <span className="market-select-item">
                  <PositionBadge
                    position={filterPosition}
                    className="market-select-position-badge"
                  />
                  {getLocalizedPositionLabel(filterPosition, language)}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={nationality}
          onValueChange={(value) => value && setNationality(String(value))}
        >
          <SelectTrigger aria-label="กรองสัญชาติ">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              <span className="market-select-item">
                <span className="market-select-dot market-select-dot--all" />
                ทุกสัญชาติ
              </span>
            </SelectItem>
            <SelectItem value="thai">
              <span className="market-select-item">
                <span className="market-select-nationality-badge market-select-nationality-badge--thai" />
                นักเตะไทย
              </span>
            </SelectItem>
            <SelectItem value="foreign">
              <span className="market-select-item">
                <span className="market-select-nationality-badge market-select-nationality-badge--foreign">
                  F
                </span>
                นักเตะต่างชาติ
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="compact-market-selects">
        <Select
          value={tier}
          onValueChange={(value) => value && setTier(String(value))}
        >
          <SelectTrigger
            className="compact-market-tier-dropdown"
            aria-label="กรองระดับ"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              <span className="market-select-item">
                <span className="market-select-dot market-select-dot--all" />
                ทุกระดับ
              </span>
            </SelectItem>
            {[1, 2].map((filterTier) => (
              <SelectItem value={String(filterTier)} key={filterTier}>
                <span className="market-select-item">
                  <span
                    className={`market-select-tier-badge market-select-tier-badge--${filterTier}`}
                  >
                    {filterTier}
                  </span>
                  {filterTier === 1 ? "ระดับ 1" : "ระดับ 2"}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isDialog && (
          <span className="compact-market-filter-label">
            {translate("เรียงลำดับ")}
          </span>
        )}
        <Select
          value={sort}
          onValueChange={(value) => value && setSort(String(value))}
        >
          <SelectTrigger aria-label="เรียงลำดับ">
            <ArrowDownUp size={15} />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="points">คะแนนสูงสุด</SelectItem>
            <SelectItem value="form">ฟอร์มดีที่สุด</SelectItem>
            <SelectItem value="tier">ระดับสูงสุด</SelectItem>
            <SelectItem value="popularity">ความนิยมสูงสุด</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {!isDialog && resetFiltersButton}
    </div>
  );

  return (
    <Localized>
      <aside
        className="product-card compact-transfer-market"
        id="team-transfer-market"
        aria-label="ตลาดนักเตะ"
      >
        <div className="compact-market-head">
          <h2>ตลาดนักเตะ</h2>
        </div>
        <div className="compact-market-sticky-controls">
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
                  hasUnlimitedTransfers ? unlimitedTransfersLabel : undefined
                }
                title={
                  hasUnlimitedTransfers ? unlimitedTransfersLabel : undefined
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
              <span>ต่างชาติ</span>
              <strong>
                <span className="quota-count-current">{foreignPlayers}</span>/7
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
                    aria-label="ดูวิธีนับโควต้าระดับ"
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
          <div
            className="compact-position-quota-stats"
            aria-label={translate("โควต้าตำแหน่งนักเตะ")}
          >
            {positionQuotaStats.map(({ position, used, limit }) => (
              <div key={position}>
                <span>{position}</span>
                <strong>
                  <span className="quota-count-current">{used}</span>/{limit}
                </strong>
              </div>
            ))}
          </div>
          <Dialog
            onOpenChange={(open) => {
              if (open) filtersAtDialogOpen.current = filters;
            }}
            onOpenChangeComplete={(open) => {
              if (!open && filtersAtDialogOpen.current !== filters)
                onFiltersChange?.();
            }}
          >
            <DialogTrigger className="compact-market-filter-dialog-trigger">
              {filterButtonLabel}
            </DialogTrigger>
            <DialogContent
              mobileLayout="sheet"
              className="compact-market-filter-dialog"
              closeLabel={translate("ปิดตัวกรอง")}
            >
              <DialogHeader>
                <DialogTitle>{translate("กรองนักเตะ")}</DialogTitle>
              </DialogHeader>
              {renderMarketFilters(true)}
              <DialogFooter className="compact-market-filter-dialog-footer">
                {resetFiltersButton}
                <DialogClose render={<Button />}>
                  {translate("เสร็จสิ้น")}
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Accordion
            className="compact-market-filter-accordion"
            value={filterAccordionValue}
            onValueChange={setFilterAccordionValue}
          >
            <AccordionItem value="filters">
              <AccordionTrigger className="compact-market-filter-trigger">
                {filterButtonLabel}
              </AccordionTrigger>
              <AccordionContent className="compact-market-filter-content">
                {renderMarketFilters()}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
        {draftStatus}
        {validationMessages.length > 0 && (
          <div className="pb-3">
            {validationMessages.map((validationMessage) => (
              <div
                key={validationMessage}
                className="squad-validation-alert"
                role="alert"
              >
                <TriangleAlert size={18} aria-hidden="true" />
                <span>{validationMessage}</span>
              </div>
            ))}
          </div>
        )}
        <div
          className="compact-market-list"
          tabIndex={-1}
          role="region"
          aria-label={`${translate("ตลาดนักเตะ")} · ${position === "ALL" ? translate("ทุกตำแหน่ง") : getLocalizedPositionLabel(position, language)}`}
        >
          <p role="status" className="sr-only" data-localize="off">
            {language === "th"
              ? `แสดง ${visiblePlayers.length} จาก ${players.length} คน`
              : `Showing ${visiblePlayers.length} of ${players.length} players`}
          </p>
          {visiblePlayers.map((player) => {
            const compatible = vacantPositions.has(player.position);
            const tierBlocked = isTierPurchaseBlocked(player);
            const isOwned =
              player.fantasyPlayerId !== null &&
              ownedIds.has(player.fantasyPlayerId);
            const metricValue =
              sort === "form"
                ? player.form.toFixed(1)
                : sort === "tier"
                  ? String(player.tier)
                  : sort === "popularity"
                    ? `${player.selected.toFixed(1)}%`
                    : String(player.points);
            const metricLabel =
              sort === "form"
                ? language === "th"
                  ? `ฟอร์ม ${metricValue}`
                  : `Form ${metricValue}`
                : sort === "tier"
                  ? language === "th"
                    ? `ระดับ ${metricValue}`
                    : `Tier ${metricValue}`
                  : sort === "popularity"
                    ? language === "th"
                      ? `ความนิยม ${metricValue}`
                      : `Selected by ${metricValue}`
                    : language === "th"
                      ? `${metricValue} คะแนน`
                      : `${metricValue} points`;
            return (
              <article className="compact-market-row" key={player.id}>
                <button
                  type="button"
                  className="compact-market-player-button"
                  onClick={() => onPlayerSelect(player)}
                  aria-label={
                    language === "th"
                      ? `ดูข้อมูล ${localize(player.name, language)}`
                      : `View details for ${localize(player.name, language)}`
                  }
                >
                  <PlayerIdentity
                    player={player}
                    useShortName
                    showMarketCompact
                    showPositionBadge
                    showTierBadge
                    showNationalityBadge
                  />
                </button>
                <div className="compact-market-meta" aria-label={metricLabel}>
                  <span className="market-player-points">
                    <strong>{metricValue}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className={
                    isOwned
                      ? "transfer-player-action transfer-player-action--owned"
                      : "transfer-player-action"
                  }
                  disabled={
                    !isEditable || isAutoFilling || (!isOwned && !compatible)
                  }
                  aria-disabled={tierBlocked || undefined}
                  onClick={() =>
                    isOwned ? onPlayerRemove(player) : choosePlayer(player)
                  }
                  aria-label={
                    isOwned
                      ? language === "th"
                        ? `ลบ ${localize(player.name, language)} ออกจากทีม`
                        : `Remove ${localize(player.name, language)} from the squad`
                      : language === "th"
                        ? `ซื้อ ${localize(player.name, language)} เข้าทีม`
                        : `Transfer ${localize(player.name, language)} into the squad`
                  }
                  title={
                    tierBlocked
                      ? tierPurchaseBlockedMessage
                      : isOwned
                        ? language === "th"
                          ? `ลบ ${localize(player.name, language)} ออกจากทีม`
                          : `Remove ${localize(player.name, language)} from the squad`
                        : undefined
                  }
                >
                  {isOwned ? (
                    <UserMinus size={15} aria-hidden="true" />
                  ) : (
                    <Plus size={13} aria-hidden="true" />
                  )}
                </button>
              </article>
            );
          })}
          {hasMorePlayers && (
            <div
              ref={loadMoreRef}
              className="compact-market-load-more"
              aria-hidden="true"
            />
          )}
          {players.length === 0 && (
            <div className="empty-state compact-market-empty">
              <Search size={24} />
              <h3>ไม่พบนักเตะ</h3>
              <p>ลองเปลี่ยนคำค้นหาหรือตัวกรอง</p>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={clearMarketFilters}
                >
                  {translate("ล้างตัวกรอง")}
                </Button>
              )}
            </div>
          )}
        </div>
      </aside>
    </Localized>
  );
}
