"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { PlayerKit } from "@/components/fantasy/player-kit";
import { PlayerMetaBadges } from "@/components/fantasy/player-meta-badges";
import { PositionBadge } from "@/components/fantasy/position-badge";
import { useLanguage } from "@/components/fantasy/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { FantasyPointsSquadMember, PlayerPointsRow } from "@/data/fantasy";
import { localize } from "@/lib/competition-types";
import {
  getBreakdownLabel,
  getDisplayedCaptainBonus,
} from "@/lib/fantasy/points-presentation";

export function PointsPlayerToken({
  member,
  points,
  counted,
  substitution,
  showPositionBadge = false,
  result,
  multiplier = 1,
  readOnly = false,
}: {
  member: FantasyPointsSquadMember;
  points: number;
  counted: boolean;
  substitution?: "in" | "out";
  showPositionBadge?: boolean;
  result?: PlayerPointsRow;
  multiplier?: number;
  readOnly?: boolean;
}) {
  const { language, translate } = useLanguage();
  const name = localize(member.name, language);
  const shortName = localize(member.shortName, language);
  const club = localize(member.clubShort, language);
  const position = {
    goalkeeper: "GK",
    defender: "DEF",
    midfielder: "MID",
    forward: "FWD",
  }[member.position] as "GK" | "DEF" | "MID" | "FWD";
  const captain =
    member.captainRole === "captain"
      ? "C"
      : member.captainRole === "vice_captain"
        ? "V"
        : null;
  const hasResult = result !== undefined;
  const hasPlayed = (result?.minutes ?? 0) > 0;
  const scoreDisplay = hasResult ? points : "-";
  const th = language === "th";
  const substitutionLabel =
    substitution === "in"
      ? th
        ? "เปลี่ยนเข้าอัตโนมัติ"
        : "Automatically subbed in"
      : substitution === "out"
        ? th
          ? "เปลี่ยนออกอัตโนมัติ"
          : "Automatically subbed out"
        : null;
  const countedLabel = translate(counted ? "นับคะแนน" : "ไม่นับคะแนน");
  const statusLabel = [substitutionLabel, countedLabel]
    .filter(Boolean)
    .join(" · ");
  const SubstitutionIcon = substitution === "in" ? ArrowUp : ArrowDown;
  const detailRows = Object.entries(result?.breakdown ?? {}).filter(
    ([key, value]) => value !== 0 || (hasResult && key === "appearance"),
  );
  const token = (
    <>
      {captain && (
        <span className="points-captain-role">
          <i
            className={`captain-badge ${
              captain === "C"
                ? "captain-badge--captain"
                : "captain-badge--vice-captain"
            }`}
            aria-label={
              captain === "C" ? translate("กัปตัน") : translate("รองกัปตัน")
            }
          >
            {captain}
          </i>
        </span>
      )}
      <span className="points-player-kit">
        <PlayerKit color={member.color} accent={member.accent} size="medium" />
        {showPositionBadge && position !== "GK" && (
          <span className="points-player-position">
            <PositionBadge position={position} />
          </span>
        )}
      </span>
      <span
        className={`points-player-name squad-name squad-name--${member.isThai ? "thai" : "foreign"}`}
      >
        {shortName}
      </span>
      <strong className="points-player-score squad-fixture">
        {substitution && (
          <SubstitutionIcon
            className="inline-block size-3 align-middle"
            aria-hidden="true"
          />
        )}
        {scoreDisplay}
      </strong>
      {readOnly && <span className="sr-only">{statusLabel}</span>}
    </>
  );

  if (readOnly) {
    return (
      <div
        className={`points-player-token is-read-only${counted ? " is-counted" : " is-uncounted"}${substitution ? ` is-sub-${substitution}` : ""}`}
        title={`${name} · ${club} · ${statusLabel}`}
      >
        {token}
      </div>
    );
  }

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button
            type="button"
            className={`points-player-token${counted ? " is-counted" : " is-uncounted"}${substitution ? ` is-sub-${substitution}` : ""}`}
            title={`${name} · ${club} · ${statusLabel}`}
            aria-label={
              language === "th"
                ? `ดูรายละเอียดคะแนนของ ${name} · ${scoreDisplay} · ${statusLabel}`
                : `View points details for ${name} · ${scoreDisplay} · ${statusLabel}`
            }
          />
        }
      >
        {token}
      </DialogTrigger>

      <DialogContent
        mobileLayout="sheet"
        className="product-dialog accessible-player-modal points-player-dialog"
        closeClassName="modal-close"
        closeLabel={
          language === "th" ? "ปิดรายละเอียดคะแนน" : "Close points details"
        }
      >
        <div className="modal-player-top">
          <PlayerKit color={member.color} accent={member.accent} size="large" />
          <div className="modal-player-identity">
            <DialogHeader className="modal-player-heading">
              <DialogTitle>{name}</DialogTitle>
              <DialogDescription>
                {club} · {statusLabel}
              </DialogDescription>
            </DialogHeader>
            <div className="modal-player-position-badge">
              <PlayerMetaBadges
                player={{
                  position,
                  tier: member.tier,
                  isThai: member.isThai,
                }}
              />
            </div>
          </div>
        </div>

        <div className="points-player-dialog-score">
          <strong>{scoreDisplay}</strong>
          <span>{translate("คะแนน")}</span>
        </div>

        <div className="points-player-breakdown">
          {detailRows.map(([key, value]) => (
            <div key={key}>
              <span>{getBreakdownLabel(key, language)}</span>
              <strong>{value > 0 ? `+${value}` : value}</strong>
            </div>
          ))}
          {multiplier > 1 && counted && result && hasPlayed && (
            <div>
              <span>
                {translate("โบนัสกัปตัน")} ×{multiplier}
              </span>
              <strong>
                {getDisplayedCaptainBonus(points, result.totalPoints)}
              </strong>
            </div>
          )}
        </div>
        {hasResult && !hasPlayed && (
          <p className="points-player-dialog-empty">
            {th ? "ไม่ได้ลงสนามในเกมวีคนี้" : "Did not play this Gameweek."}
          </p>
        )}
        {!hasResult && (
          <p className="points-player-dialog-empty">
            {language === "th"
              ? "ยังไม่มีรายละเอียดคะแนนใน Gameweek นี้"
              : "No scoring details are available for this Gameweek yet."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
