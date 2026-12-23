"use client";

import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  DoorOpen,
  KeyRound,
  LoaderCircle,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  Trophy,
  UserMinus,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

import type { getLeagueDetail, getLeagueOverview } from "@/data/leagues";
import {
  normalizeLeagueInviteCode,
  validatePrivateLeagueName,
} from "@/lib/fantasy/leagues";
import { Localized, useLanguage } from "@/components/fantasy/i18n";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import {
  createPrivateLeagueAction,
  deletePrivateLeagueAction,
  getLeagueDetailAction,
  joinPrivateLeagueAction,
  leavePrivateLeagueAction,
  previewPrivateLeagueInviteAction,
  regeneratePrivateLeagueInviteAction,
  removePrivateLeagueMemberAction,
  renamePrivateLeagueAction,
  type LeagueInvitePreviewResult,
} from "./actions";

type LeagueOverviewState = Awaited<ReturnType<typeof getLeagueOverview>>;
type LeagueDetailState = NonNullable<
  Awaited<ReturnType<typeof getLeagueDetail>>
>;
type SelectedLeague = {
  id: string;
  isOverallHint: boolean;
  league: LeagueDetailState | null;
  loading: boolean;
  error: string;
};

function PendingIcon() {
  return <LoaderCircle className="spin" size={16} aria-hidden="true" />;
}

function FormMessage({
  id,
  message,
  error,
  messageRef,
  reserveSpace,
}: {
  id?: string;
  message: string;
  error?: boolean;
  messageRef?: React.RefObject<HTMLParagraphElement | null>;
  reserveSpace?: boolean;
}) {
  if (!message) {
    return reserveSpace ? (
      <span className="league-form-message-slot" aria-hidden="true" />
    ) : null;
  }
  return (
    <p
      id={id}
      ref={messageRef}
      className={error ? "league-form-message error" : "league-form-message"}
      role={error ? "alert" : "status"}
      tabIndex={error ? -1 : undefined}
    >
      {message}
    </p>
  );
}

function CreateLeagueDialog({
  open,
  onOpenChange,
  onLeagueCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeagueCreated: (leagueId: string) => void;
}) {
  const { translate } = useLanguage();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setName("");
      setError("");
    }
    onOpenChange(next);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const validation = validatePrivateLeagueName(name);
    if (!validation.ok) {
      setError(validation.message);
      window.requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await createPrivateLeagueAction({ name });
      if (!result.ok) {
        setError(result.message);
        window.requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      toast.success(translate(result.message));
      handleOpenChange(false);
      if (result.leagueId) onLeagueCreated(result.leagueId);
    } catch {
      setError("ทำรายการลีกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง");
      window.requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPending(false);
    }
  };

  return (
    <Localized>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          mobileLayout="sheet"
          className="product-dialog league-dialog"
          closeLabel={translate("ปิด")}
        >
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>สร้างลีกส่วนตัว</DialogTitle>
            </DialogHeader>
            <label className="league-field">
              <span>ชื่อลีก</span>
              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                }}
                autoComplete="off"
                disabled={pending}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "create-league-error" : undefined}
              />
              <FormMessage
                id="create-league-error"
                message={translate(error)}
                error
                messageRef={errorRef}
                reserveSpace
              />
            </label>
            <DialogFooter className="league-dialog-footer league-dialog-split-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => handleOpenChange(false)}
                disabled={pending}
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={pending}
                aria-busy={pending}
              >
                {pending ? <PendingIcon /> : <Plus aria-hidden="true" />}
                {pending ? "กำลังสร้างลีก…" : "สร้างลีก"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Localized>
  );
}

type InitialInvite = LeagueInvitePreviewResult & { inviteCode?: string };

function JoinLeagueDialog({
  open,
  onOpenChange,
  invite,
  onLeagueOpened,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invite?: InitialInvite;
  onLeagueOpened: (leagueId: string) => void;
}) {
  const { translate } = useLanguage();
  const [code, setCode] = useState(invite?.inviteCode ?? "");
  const [preview, setPreview] = useState<
    Extract<LeagueInvitePreviewResult, { ok: true }> | undefined
  >(invite?.ok ? invite : undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(
    invite && !invite.ok ? invite.message : "",
  );
  const errorRef = useRef<HTMLParagraphElement>(null);

  const reset = () => {
    setCode("");
    setPreview(undefined);
    setError("");
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const inspect = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    setPreview(undefined);
    try {
      const result = await previewPrivateLeagueInviteAction({
        inviteCode: code,
      });
      if (!result.ok) {
        setError(result.message);
        window.requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      setPreview(result);
    } catch {
      setError("ทำรายการลีกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง");
      window.requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPending(false);
    }
  };

  const join = async () => {
    if (!preview || pending) return;
    setPending(true);
    setError("");
    try {
      const result = await joinPrivateLeagueAction({
        inviteCode: preview.inviteCode,
      });
      if (!result.ok) {
        setError(result.message);
        window.requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      toast.success(translate(result.message));
      handleOpenChange(false);
      if (result.leagueId) onLeagueOpened(result.leagueId);
    } catch {
      setError("ทำรายการลีกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง");
      window.requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setPending(false);
    }
  };

  return (
    <Localized>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          mobileLayout="sheet"
          className="product-dialog league-dialog"
          closeLabel={translate("ปิด")}
        >
          <form onSubmit={inspect}>
            <DialogHeader>
              <DialogTitle>เข้าร่วมลีกส่วนตัว</DialogTitle>
            </DialogHeader>
            <label className="league-field">
              <span>รหัสเชิญ 8 ตัว</span>
              <input
                className="league-code-input"
                value={code}
                onChange={(event) => {
                  setCode(
                    normalizeLeagueInviteCode(event.target.value).slice(0, 8),
                  );
                  setPreview(undefined);
                  setError("");
                }}
                minLength={8}
                maxLength={8}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                required
                disabled={pending}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "join-league-error" : undefined}
              />
              <FormMessage
                id="join-league-error"
                message={translate(error)}
                error
                messageRef={errorRef}
                reserveSpace
              />
            </label>
            {preview ? (
              <section className="league-invite-preview" aria-live="polite">
                <span aria-hidden="true">
                  <ShieldCheck />
                </span>
                <div>
                  <h3 data-localize="off">{preview.league.name}</h3>
                  <p>{preview.league.memberCount} / 100 สมาชิก</p>
                  {preview.league.alreadyMember ? (
                    <strong>ทีมของคุณอยู่ในลีกนี้แล้ว</strong>
                  ) : preview.league.full ? (
                    <strong>ลีกนี้มีสมาชิกครบแล้ว</strong>
                  ) : (
                    <strong>พร้อมเข้าร่วมด้วยทีมปัจจุบัน</strong>
                  )}
                </div>
              </section>
            ) : null}
            <DialogFooter className="league-dialog-footer league-dialog-split-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => handleOpenChange(false)}
                disabled={pending}
              >
                ยกเลิก
              </button>
              {preview &&
              !preview.league.alreadyMember &&
              !preview.league.full ? (
                <button
                  type="button"
                  className="primary-button"
                  onClick={join}
                  disabled={pending}
                  aria-busy={pending}
                >
                  {pending ? <PendingIcon /> : <Check aria-hidden="true" />}
                  {pending ? "กำลังเข้าร่วม…" : "ยืนยันเข้าร่วม"}
                </button>
              ) : preview?.league.alreadyMember ? (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    handleOpenChange(false);
                    onLeagueOpened(preview.league.id);
                  }}
                >
                  เปิดลีกนี้
                </button>
              ) : (
                <button
                  type="submit"
                  className="primary-button"
                  disabled={pending || code.length !== 8}
                  aria-busy={pending}
                >
                  {pending ? <PendingIcon /> : <KeyRound aria-hidden="true" />}
                  {pending ? "กำลังตรวจสอบ…" : "ตรวจสอบรหัส"}
                </button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Localized>
  );
}

function LeagueStandingsDialog({
  open,
  isOverallHint,
  league,
  loading,
  error,
  onOpenChange,
  onClosed,
  onPageChange,
}: {
  open: boolean;
  isOverallHint: boolean;
  league: LeagueDetailState | null;
  loading: boolean;
  error: string;
  onOpenChange: (open: boolean) => void;
  onClosed: () => void;
  onPageChange: (page: number) => void;
}) {
  const { language, translate } = useLanguage();

  const pageLabel =
    language === "th"
      ? `หน้า ${league?.pagination.page ?? 1} / ${league?.pagination.pageCount ?? 1}`
      : `Page ${league?.pagination.page ?? 1} / ${league?.pagination.pageCount ?? 1}`;

  return (
    <Localized>
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={(open) => !open && onClosed()}
      >
        <DialogContent
          mobileLayout="sheet"
          className={`product-dialog league-standings-dialog${
            isOverallHint ? " league-overall-standings-dialog" : ""
          }`}
          closeLabel={translate("ปิด")}
        >
          <DialogHeader>
            <DialogTitle>
              {isOverallHint ? (
                "100 อันดับแรก"
              ) : league ? (
                <span data-localize="off">{league.name}</span>
              ) : (
                "ตารางอันดับ"
              )}
            </DialogTitle>
          </DialogHeader>

          {loading ? (
            <div className="league-dialog-state" role="status">
              <PendingIcon />
              <span>กำลังโหลดตารางอันดับ…</span>
            </div>
          ) : error ? (
            <div className="league-dialog-state error" role="alert">
              <span>{translate(error)}</span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => onPageChange(1)}
              >
                ลองอีกครั้ง
              </button>
            </div>
          ) : league ? (
            <>
              {league.standings.length > 0 ? (
                <div className="league-table-scroll" tabIndex={0}>
                  <table className="league-standings-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">ทีม</th>
                        {!isOverallHint ? (
                          <th scope="col">GW{league.gameweek.number}</th>
                        ) : null}
                        <th scope="col">รวม</th>
                        {!isOverallHint ? <th scope="col">Transfer</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {league.standings.map((standing) => (
                        <tr
                          className={
                            standing.mine && !standing.owner
                              ? "mine"
                              : undefined
                          }
                          key={standing.teamId}
                        >
                          <td className="league-rank-cell">{standing.rank}</td>
                          <th scope="row">
                            <span className="league-team-name">
                              <span data-localize="off">
                                {standing.teamName}
                              </span>
                              {standing.mine ? <i>คุณ</i> : null}
                            </span>
                          </th>
                          {!isOverallHint ? (
                            <td>{standing.gameweekPoints.toLocaleString()}</td>
                          ) : null}
                          <td className="league-total-cell">
                            {standing.totalPoints.toLocaleString()}
                          </td>
                          {!isOverallHint ? (
                            <td>{standing.transferCount.toLocaleString()}</td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="league-dialog-state" role="status">
                  <span>ยังไม่มีอันดับที่อัปเดต</span>
                </div>
              )}
              {!isOverallHint && league.pagination.pageCount > 1 ? (
                <nav
                  className="league-dialog-pagination"
                  aria-label={translate("หน้าตารางอันดับ")}
                >
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={league.pagination.page === 1 || loading}
                    onClick={() => onPageChange(league.pagination.page - 1)}
                  >
                    <ChevronLeft aria-hidden="true" /> ก่อนหน้า
                  </button>
                  <strong>{pageLabel}</strong>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={
                      league.pagination.page === league.pagination.pageCount ||
                      loading
                    }
                    onClick={() => onPageChange(league.pagination.page + 1)}
                  >
                    ถัดไป <ChevronRight aria-hidden="true" />
                  </button>
                </nav>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </Localized>
  );
}

export function LeagueOverview({
  overview,
  invite,
  upgradeReturnTo,
}: {
  overview: LeagueOverviewState;
  invite?: InitialInvite;
  upgradeReturnTo?: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(Boolean(invite));
  const [selectedLeague, setSelectedLeague] = useState<SelectedLeague | null>(
    null,
  );
  const [leagueStandingsOpen, setLeagueStandingsOpen] = useState(false);
  const leagueRequestId = useRef(0);
  const canParticipate = !overview.isGuest && !overview.readOnly;

  const openLeague = async (
    leagueId: string,
    isOverallHint: boolean,
    page = 1,
  ) => {
    const requestId = ++leagueRequestId.current;
    setLeagueStandingsOpen(true);
    setSelectedLeague({
      id: leagueId,
      isOverallHint,
      league: null,
      loading: true,
      error: "",
    });
    try {
      const result = await getLeagueDetailAction({ leagueId, page });
      if (requestId !== leagueRequestId.current) return;
      if (!result.ok) {
        setSelectedLeague({
          id: leagueId,
          isOverallHint,
          league: null,
          loading: false,
          error: result.message,
        });
        return;
      }
      setSelectedLeague({
        id: leagueId,
        isOverallHint,
        league: result.league,
        loading: false,
        error: "",
      });
    } catch {
      if (requestId !== leagueRequestId.current) return;
      setSelectedLeague({
        id: leagueId,
        isOverallHint,
        league: null,
        loading: false,
        error: "โหลดตารางอันดับไม่สำเร็จ กรุณาลองอีกครั้ง",
      });
    }
  };

  const closeLeague = () => {
    leagueRequestId.current += 1;
    setLeagueStandingsOpen(false);
  };

  const openPrivateLeague = (leagueId: string) => {
    router.push(`/leagues/${leagueId}`);
  };

  return (
    <Localized>
      <>
        {overview.overall ? (
          <>
            <button
              type="button"
              className="league-overall-surface"
              onClick={() => {
                if (overview.overall)
                  void openLeague(overview.overall.id, true);
              }}
            >
              <span className="league-overall-mark" aria-hidden="true">
                <Trophy />
              </span>
              <div className="league-overall-copy">
                <span>อันดับทั้งหมด</span>
                <strong
                  className={
                    overview.overall.rank === null ? "waiting" : undefined
                  }
                >
                  {overview.overall.rank?.toLocaleString() ?? "รออัปเดตอันดับ"}
                </strong>
              </div>
              <span className="league-open-caret" aria-hidden="true">
                <ChevronRight />
              </span>
            </button>
            <section
              className="league-total-score"
              aria-labelledby="league-total-score-heading"
            >
              <div className="league-total-score-copy">
                <h2 id="league-total-score-heading">คะแนนรวมของคุณ</h2>
              </div>
              <div className="league-total-score-value">
                <strong>{overview.overall.totalPoints.toLocaleString()}</strong>
                <span>คะแนน</span>
              </div>
            </section>
          </>
        ) : (
          <section className="league-system-state" role="alert">
            <Trophy aria-hidden="true" />
            <div>
              <h3>ยังไม่พบ Overall League</h3>
              <p>กรุณาติดต่อผู้ดูแลก่อนเริ่มแข่งขันในฤดูกาลนี้</p>
            </div>
          </section>
        )}

        <section
          className="league-private-section"
          aria-labelledby="private-heading"
        >
          <div className="league-section-heading">
            <h2 id="private-heading">ลีกส่วนตัว</h2>
            {overview.readOnly ? (
              <span>ฤดูกาลสิ้นสุดแล้ว</span>
            ) : canParticipate ? (
              <div className="league-heading-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setJoinOpen(true)}
                >
                  <KeyRound aria-hidden="true" /> เข้าร่วมลีก
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setCreateOpen(true)}
                  disabled={
                    overview.limits.owned >= overview.limits.ownerLimit ||
                    overview.limits.memberships >=
                      overview.limits.membershipLimit
                  }
                >
                  <Plus aria-hidden="true" /> สร้างลีก
                </button>
              </div>
            ) : null}
          </div>

          {upgradeReturnTo && overview.isGuest && !overview.readOnly ? (
            <div className="league-private-empty">
              <p>
                รหัสเชิญพร้อมแล้ว
                สมัครสมาชิกเพื่อดูรายละเอียดและยืนยันเข้าร่วมลีกนี้
              </p>
              <Link
                className="secondary-button"
                href={`/upgrade?returnTo=${encodeURIComponent(upgradeReturnTo)}`}
              >
                สมัครสมาชิก
              </Link>
            </div>
          ) : overview.privateLeagues.length > 0 ? (
            <ul className="league-private-list">
              {overview.privateLeagues.map((league) => (
                <li key={league.id}>
                  <Link href={`/leagues/${league.id}`}>
                    <span className="league-list-identity">
                      <strong data-localize="off">{league.name}</strong>
                      <small>
                        {league.memberCount} สมาชิก
                        {league.isOwner ? " · คุณเป็นเจ้าของ" : ""}
                      </small>
                    </span>
                    <span className="league-list-standing">
                      <strong>
                        <em>{league.rank ?? "—"}</em> / {league.memberCount}
                      </strong>
                    </span>
                    <ChevronRight aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="league-private-empty-copy">
              {overview.isGuest && !overview.readOnly
                ? "ต้องสมัครสมาชิกเพื่อเข้าร่วมลีกเล่นกับเพื่อน"
                : "ยังไม่มีลีกส่วนตัว"}
            </p>
          )}
        </section>

        {canParticipate ? (
          <>
            <CreateLeagueDialog
              open={createOpen}
              onOpenChange={setCreateOpen}
              onLeagueCreated={openPrivateLeague}
            />
            <JoinLeagueDialog
              open={joinOpen}
              onOpenChange={setJoinOpen}
              invite={invite}
              onLeagueOpened={openPrivateLeague}
            />
          </>
        ) : null}
        <LeagueStandingsDialog
          open={leagueStandingsOpen}
          isOverallHint={selectedLeague?.isOverallHint ?? false}
          league={selectedLeague?.league ?? null}
          loading={selectedLeague?.loading ?? false}
          error={selectedLeague?.error ?? ""}
          onOpenChange={(open) => !open && closeLeague()}
          onClosed={() => setSelectedLeague(null)}
          onPageChange={(page) => {
            if (selectedLeague) {
              void openLeague(
                selectedLeague.id,
                selectedLeague.isOverallHint,
                page,
              );
            }
          }}
        />
      </>
    </Localized>
  );
}

type ConfirmAction = {
  title: ReactNode;
  description: ReactNode;
  label: ReactNode;
  run: () => Promise<void>;
};

function ConfirmationDialog({
  action,
  pending,
  error,
  errorRef,
  onClose,
}: {
  action: ConfirmAction | null;
  pending: boolean;
  error: string;
  errorRef: React.RefObject<HTMLParagraphElement | null>;
  onClose: () => void;
}) {
  const { translate } = useLanguage();
  return (
    <Localized>
      <AlertDialog
        open={Boolean(action)}
        onOpenChange={(open) => !open && onClose()}
      >
        <AlertDialogContent className="product-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle data-localize="off" className="wrap-anywhere">
              {action?.title}
            </AlertDialogTitle>
            <AlertDialogDescription data-localize="off">
              {action?.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormMessage message={translate(error)} error messageRef={errorRef} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>ยกเลิก</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={action?.run}
              disabled={pending}
              aria-busy={pending}
            >
              {pending ? <PendingIcon /> : null}
              {pending ? "กำลังดำเนินการ…" : action?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Localized>
  );
}

function RegenerateInviteDialog({
  open,
  onOpenChange,
  onRegenerate,
  pending,
  error,
  errorRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRegenerate: () => void;
  pending: boolean;
  error: string;
  errorRef: React.RefObject<HTMLParagraphElement | null>;
}) {
  const { translate } = useLanguage();

  return (
    <Localized>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          mobileLayout="center"
          className="product-dialog league-dialog"
          closeLabel={translate("ปิด")}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onRegenerate();
            }}
          >
            <DialogHeader>
              <DialogTitle>สร้างรหัสเชิญใหม่</DialogTitle>
              <DialogDescription>
                รหัสเดิมจะใช้เข้าร่วมลีกไม่ได้ทันที
                สมาชิกที่อยู่ในลีกแล้วจะไม่ถูกนำออก
              </DialogDescription>
            </DialogHeader>
            <FormMessage
              message={translate(error)}
              error
              messageRef={errorRef}
            />
            <DialogFooter className="league-dialog-footer">
              <button
                type="button"
                className="secondary-button"
                onClick={() => onOpenChange(false)}
                disabled={pending}
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={pending}
                aria-busy={pending}
              >
                {pending ? <PendingIcon /> : <RefreshCw aria-hidden="true" />}
                {pending ? "กำลังสร้างรหัส…" : "สร้างรหัสใหม่"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Localized>
  );
}

export function LeagueDetail({ league }: { league: LeagueDetailState }) {
  const router = useRouter();
  const { language, translate } = useLanguage();
  const th = language === "th";
  const isPrivateLeague = league.type === "private";
  const showMemberManagement =
    isPrivateLeague &&
    !league.readOnly &&
    league.isOwner &&
    league.standings.some((standing) => !standing.owner);
  const [name, setName] = useState(league.name);
  const [inviteCode, setInviteCode] = useState(league.inviteCode ?? "");
  const [pendingTask, setPendingTask] = useState("");
  const [formError, setFormError] = useState("");
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [regenerateError, setRegenerateError] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null,
  );
  const errorRef = useRef<HTMLParagraphElement>(null);
  const confirmErrorRef = useRef<HTMLParagraphElement>(null);
  const [confirmError, setConfirmError] = useState("");
  const regenerateErrorRef = useRef<HTMLParagraphElement>(null);

  const reportFailure = (message: string) => {
    setFormError(message);
    toast.error(translate(message));
    window.requestAnimationFrame(() => errorRef.current?.focus());
  };

  const rename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pendingTask || name.trim() === league.name) return;
    setPendingTask("rename");
    setFormError("");
    try {
      const result = await renamePrivateLeagueAction({
        leagueId: league.id,
        name,
      });
      if (!result.ok) return reportFailure(result.message);
      toast.success(translate(result.message));
      router.refresh();
    } catch {
      reportFailure(
        "ทำรายการลีกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง",
      );
    } finally {
      setPendingTask("");
    }
  };

  const regenerate = async () => {
    if (pendingTask) return;
    setPendingTask("regenerate");
    setRegenerateError("");
    try {
      const result = await regeneratePrivateLeagueInviteAction({
        leagueId: league.id,
      });
      if (!result.ok) {
        setRegenerateError(result.message);
        window.requestAnimationFrame(() => regenerateErrorRef.current?.focus());
        return;
      }
      setInviteCode(result.inviteCode ?? "");
      setRegenerateOpen(false);
      toast.success(translate(result.message));
      router.refresh();
    } catch {
      setRegenerateError(
        "ทำรายการลีกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง",
      );
      window.requestAnimationFrame(() => regenerateErrorRef.current?.focus());
    } finally {
      setPendingTask("");
    }
  };

  const copyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
      toast.success(translate("คัดลอกรหัสแล้ว"));
    } catch {
      reportFailure("คัดลอกไม่สำเร็จ กรุณาเลือกรหัสแล้วคัดลอกด้วยตนเอง");
    }
  };

  const runConfirmed = async (
    task: string,
    action: () => ReturnType<
      | typeof leavePrivateLeagueAction
      | typeof deletePrivateLeagueAction
      | typeof removePrivateLeagueMemberAction
    >,
    destination?: string,
  ) => {
    if (pendingTask) return;
    setPendingTask(task);
    setConfirmError("");
    const fail = (message: string) => {
      setConfirmError(message);
      window.requestAnimationFrame(() => confirmErrorRef.current?.focus());
    };
    try {
      const result = await action();
      if (!result.ok) return fail(result.message);
      setConfirmAction(null);
      toast.success(translate(result.message));
      if (destination) router.push(destination);
      router.refresh();
    } catch {
      fail("ทำรายการลีกไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง");
    } finally {
      setPendingTask("");
    }
  };

  const pageHref = (page: number) => `/leagues/${league.id}?page=${page}`;

  return (
    <Localized>
      <>
        <Link href="/leagues" className="league-back-link">
          <ArrowLeft aria-hidden="true" /> กลับไปลีกของฉัน
        </Link>

        <header className="league-detail-heading">
          <div>
            {!isPrivateLeague ? (
              <span className="league-type-label">Overall Classic</span>
            ) : null}
            <h2 data-localize="off">{league.name}</h2>
            {!isPrivateLeague ? (
              <p>
                {league.memberCount} ผู้จัดการ · Gameweek{" "}
                {String(league.gameweek.number).padStart(2, "0")}
              </p>
            ) : null}
          </div>
        </header>

        <div className="league-detail-layout">
          <section
            className={`league-standings-surface${
              isPrivateLeague ? " league-private-standings-surface" : ""
            }`}
            aria-labelledby="standings-heading"
          >
            <div className="league-standings-heading">
              <div>
                <h2 id="standings-heading">ตารางอันดับ</h2>
                {!isPrivateLeague ? (
                  <p>
                    เรียงจากคะแนนรวม แล้วใช้ Transfer ที่น้อยกว่าเป็นตัวตัดสิน
                  </p>
                ) : null}
              </div>
              {!isPrivateLeague ? (
                <span>
                  {league.gameweek.scoreComplete
                    ? "คะแนน Final"
                    : "คะแนนชั่วคราว"}
                </span>
              ) : null}
            </div>
            <div className="league-table-scroll" tabIndex={0}>
              <table
                className={`league-standings-table${
                  isPrivateLeague ? " league-private-standings" : ""
                }${
                  league.isOwner && league.type === "private"
                    ? " league-owner-standings"
                    : ""
                }`}
              >
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">ทีม</th>
                    <th scope="col">GW{league.gameweek.number}</th>
                    <th scope="col">รวม</th>
                    {!isPrivateLeague ? <th scope="col">Transfer</th> : null}
                    {showMemberManagement ? (
                      <th scope="col">
                        <span className="max-[769px]:sr-only">
                          จัดการสมาชิก
                        </span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {league.standings.map((standing) => (
                    <tr
                      className={
                        standing.mine && !standing.owner ? "mine" : undefined
                      }
                      key={standing.teamId}
                    >
                      <td className="league-rank-cell">{standing.rank}</td>
                      <th scope="row">
                        <span className="league-team-name">
                          <span data-localize="off" title={standing.teamName}>
                            {standing.teamName}
                          </span>
                        </span>
                      </th>
                      <td>{standing.gameweekPoints.toLocaleString()}</td>
                      <td className="league-total-cell">
                        {standing.totalPoints.toLocaleString()}
                      </td>
                      {!isPrivateLeague ? (
                        <td>{standing.transferCount.toLocaleString()}</td>
                      ) : null}
                      {showMemberManagement ? (
                        <td>
                          {standing.owner ? (
                            <span
                              className="inline-block w-9 text-center"
                              aria-hidden="true"
                            >
                              —
                            </span>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-lg"
                              className="league-row-action"
                              onClick={() =>
                                setConfirmAction({
                                  title: th
                                    ? `นำ ${standing.teamName} ออกจากลีก?`
                                    : `Remove ${standing.teamName} from this league?`,
                                  description: th
                                    ? "ทีมนี้จะออกจากตารางอันดับ แต่สามารถใช้รหัสเชิญปัจจุบันเข้าร่วมใหม่ได้"
                                    : "This team will leave the standings and can rejoin using the current invite code.",
                                  label: "นำสมาชิกออก",
                                  run: () =>
                                    runConfirmed("remove", () =>
                                      removePrivateLeagueMemberAction({
                                        leagueId: league.id,
                                        targetTeamId: standing.teamId,
                                      }),
                                    ),
                                })
                              }
                              data-localize="off"
                              aria-label={
                                th
                                  ? `นำ ${standing.teamName} ออกจากลีก`
                                  : `Remove ${standing.teamName} from this league`
                              }
                              title={
                                th
                                  ? `นำ ${standing.teamName} ออกจากลีก`
                                  : `Remove ${standing.teamName} from this league`
                              }
                            >
                              <UserMinus aria-hidden="true" />
                            </Button>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {league.pagination.pageCount > 1 ? (
              <nav className="league-pagination" aria-label="หน้าตารางอันดับ">
                {league.pagination.page > 1 ? (
                  <Link href={pageHref(league.pagination.page - 1)}>
                    <ChevronLeft aria-hidden="true" /> ก่อนหน้า
                  </Link>
                ) : (
                  <span aria-disabled="true">
                    <ChevronLeft aria-hidden="true" /> ก่อนหน้า
                  </span>
                )}
                <strong>
                  หน้า {league.pagination.page} / {league.pagination.pageCount}
                </strong>
                {league.pagination.page < league.pagination.pageCount ? (
                  <Link href={pageHref(league.pagination.page + 1)}>
                    ถัดไป <ChevronRight aria-hidden="true" />
                  </Link>
                ) : (
                  <span aria-disabled="true">
                    ถัดไป <ChevronRight aria-hidden="true" />
                  </span>
                )}
              </nav>
            ) : null}
            {!isPrivateLeague ? (
              <footer className="league-table-note">
                <span>Wildcard ไม่นับจำนวน Transfer</span>
                <span>
                  {league.gameweek.scoreComplete
                    ? "อันดับนี้สรุปแล้ว"
                    : "อันดับอาจเปลี่ยนหลังอัปเดตคะแนน"}
                </span>
              </footer>
            ) : null}
          </section>

          {isPrivateLeague && league.readOnly ? null : (
            <aside
              className="league-management"
              aria-label="ข้อมูลและการจัดการลีก"
            >
              {league.type === "overall" ? (
                <section className="league-management-section">
                  <span className="league-management-icon" aria-hidden="true">
                    <Trophy />
                  </span>
                  <h2>ลีกของผู้เล่นทุกคน</h2>
                  <p>
                    ทุกทีมเข้าร่วม Overall อัตโนมัติและไม่สามารถออกจากลีกนี้ได้
                  </p>
                </section>
              ) : league.isOwner ? (
                <>
                  <section className="league-management-section">
                    <div className="league-management-title">
                      <KeyRound aria-hidden="true" />
                      <h2>เชิญสมาชิก</h2>
                    </div>
                    <p className="league-invite-description">
                      แชร์รหัสนี้กับสมาชิกที่เข้าสู่ระบบแล้ว
                    </p>
                    <output
                      className="league-invite-code"
                      aria-label={`รหัสเชิญ ${inviteCode}`}
                    >
                      {inviteCode}
                    </output>
                    <div className="league-invite-actions">
                      <button
                        type="button"
                        className="primary-button"
                        onClick={copyInviteCode}
                      >
                        <Clipboard aria-hidden="true" /> คัดลอกรหัส
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setRegenerateError("");
                          setRegenerateOpen(true);
                        }}
                        disabled={Boolean(pendingTask)}
                      >
                        <RefreshCw aria-hidden="true" /> สร้างรหัสใหม่
                      </button>
                    </div>
                  </section>

                  <section className="league-management-section">
                    <div className="league-management-title">
                      <Settings2 aria-hidden="true" />
                      <h2>ตั้งค่าลีก</h2>
                    </div>
                    <form onSubmit={rename}>
                      <label className="league-field compact">
                        <span>ชื่อลีก</span>
                        <input
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          minLength={3}
                          maxLength={40}
                          disabled={Boolean(pendingTask)}
                          required
                        />
                      </label>
                      <div className="league-settings-actions">
                        <button
                          type="submit"
                          className="secondary-button"
                          disabled={
                            Boolean(pendingTask) || name.trim() === league.name
                          }
                        >
                          {pendingTask === "rename" ? (
                            <PendingIcon />
                          ) : (
                            <Check aria-hidden="true" />
                          )}
                          บันทึกชื่อ
                        </button>
                        <button
                          type="button"
                          className="league-danger-action"
                          onClick={() =>
                            setConfirmAction({
                              title: th
                                ? `ลบ ${league.name}?`
                                : `Delete ${league.name}?`,
                              description: th
                                ? "ลีกและสมาชิกภาพจะถูกลบถาวร แต่ทีม คะแนน และประวัติ Fantasy ของทุกคนจะไม่เปลี่ยนแปลง"
                                : "This will permanently delete the league and its memberships. Everyone will keep their team, points and Fantasy history.",
                              label: "ลบลีกถาวร",
                              run: () =>
                                runConfirmed(
                                  "delete",
                                  () =>
                                    deletePrivateLeagueAction({
                                      leagueId: league.id,
                                    }),
                                  "/leagues",
                                ),
                            })
                          }
                        >
                          <Trash2 aria-hidden="true" /> ลบลีก
                        </button>
                      </div>
                    </form>
                  </section>
                </>
              ) : (
                <section className="league-management-section">
                  <span className="league-management-icon" aria-hidden="true">
                    <UsersRound />
                  </span>
                  <h2>สมาชิก Private League</h2>
                  <p>อันดับนี้เห็นได้เฉพาะสมาชิกของลีกเท่านั้น</p>
                  <button
                    type="button"
                    className="secondary-button danger-button"
                    onClick={() =>
                      setConfirmAction({
                        title: th
                          ? `ออกจาก ${league.name}?`
                          : `Leave ${league.name}?`,
                        description: th
                          ? "ทีมของคุณจะหายจากตารางอันดับลีกนี้ หากต้องการกลับมาต้องใช้รหัสเชิญที่ยังใช้งานได้"
                          : "Your team will leave this league’s standings. You will need a valid invite code to rejoin.",
                        label: "ออกจากลีก",
                        run: () =>
                          runConfirmed(
                            "leave",
                            () =>
                              leavePrivateLeagueAction({ leagueId: league.id }),
                            "/leagues",
                          ),
                      })
                    }
                  >
                    <DoorOpen aria-hidden="true" /> ออกจากลีก
                  </button>
                </section>
              )}
              <FormMessage
                message={translate(formError)}
                error
                messageRef={errorRef}
              />
            </aside>
          )}
        </div>

        <ConfirmationDialog
          action={league.readOnly ? null : confirmAction}
          pending={Boolean(pendingTask)}
          error={confirmError}
          errorRef={confirmErrorRef}
          onClose={() => {
            if (pendingTask) return;
            setConfirmAction(null);
            setConfirmError("");
          }}
        />
        <RegenerateInviteDialog
          open={!league.readOnly && regenerateOpen}
          onOpenChange={(open) => !pendingTask && setRegenerateOpen(open)}
          onRegenerate={regenerate}
          pending={pendingTask === "regenerate"}
          error={regenerateError}
          errorRef={regenerateErrorRef}
        />
      </>
    </Localized>
  );
}
