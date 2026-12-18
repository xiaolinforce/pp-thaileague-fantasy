"use client";

import {
  BookOpenText,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  CircleHelp,
  ListChecks,
  ListOrdered,
  LockKeyhole,
  LogOut,
  Menu,
  Newspaper,
  Play,
  Radio,
  Settings,
  Shirt,
  Trophy,
  UserPlus,
  UserRound,
  ShieldCheck,
  LayoutDashboard,
  Users,
  History,
  ArrowLeft,
  Database,
  MailCheck,
  FileInput,
  House,
} from "lucide-react";
import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { DevelopmentLanguageTester } from "@/components/fantasy/development-language-tester";
import { Localized, useLanguage } from "@/components/fantasy/i18n";
import { useNavigationAvailability } from "@/components/fantasy/navigation-availability";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAppIdentity } from "@/components/fantasy/identity";
import { useNavigationBlocker } from "@/components/fantasy/navigation-blocker";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/components/ui/sonner";
import { authClient } from "@/lib/auth/client";
import { START_FANTASY_PATH } from "@/lib/auth/return-to";
import type { AppIdentity } from "@/lib/auth/types";
import { commonMessages } from "@/lib/i18n/common";
import styles from "./app-shell.module.css";

const navigation = [
  { label: commonMessages.homeNav, href: "/", icon: House },
  {
    label: commonMessages.thaiLeagueFixturesNav,
    href: "/fixtures",
    icon: CalendarDays,
  },
  {
    label: commonMessages.thaiFootballFixturesNav,
    href: "/thai-football",
    icon: CalendarRange,
  },
  {
    label: "ตารางคะแนน",
    shortLabel: "ตาราง",
    href: "/standings",
    icon: ListOrdered,
  },
  { label: commonMessages.newsNav, href: "/news", icon: Newspaper },
  { label: "ทีมของฉัน", shortLabel: "ทีม", href: "/team", icon: Shirt },
  {
    label: "คะแนนทีมฉัน",
    shortLabel: "คะแนนทีมฉัน",
    href: "/points",
    icon: ListChecks,
  },
  {
    label: "ลีกของฉัน",
    shortLabel: "ลีกของฉัน",
    href: "/leagues",
    icon: Trophy,
  },
  {
    label: "กติกาเกม",
    href: "/rules",
    icon: BookOpenText,
  },
];

const showDevelopmentLanguageTester = process.env.NODE_ENV === "development";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand" aria-label="PP Thai League Fantasy">
      <span className="brand-mark">
        <Image
          className="brand-logo"
          src="/logo.png"
          alt="PP Thai League Fantasy"
          width={44}
          height={44}
          priority
        />
      </span>
      {!compact && (
        <span className="brand-copy">
          <strong>THAI LEAGUE</strong>
          <span>FANTASY</span>
        </span>
      )}
    </div>
  );
}

const accountNavigation = [
  {
    label: "โปรไฟล์",
    href: "/profile",
    icon: UserRound,
  },
  {
    label: "ตั้งค่า",
    href: "/settings",
    icon: Settings,
  },
  {
    label: "ช่วยเหลือ",
    href: "/help",
    icon: CircleHelp,
  },
  {
    label: "แอดมิน",
    href: "/admin/fantasy",
    icon: ShieldCheck,
    requiresAdmin: true,
  },
] as const;

const adminNavigation = [
  { label: "ภาพรวม", href: "/admin/fantasy", icon: LayoutDashboard },
  { label: "ผู้เล่นและทีม", href: "/admin/fantasy/participants", icon: Users },
  { label: "Gameweek", href: "/admin/fantasy/gameweeks", icon: CalendarDays },
  {
    label: "อีเมลเตือนจัดทีม",
    href: "/admin/fantasy/reminders",
    icon: MailCheck,
  },
  {
    label: "ทีมคะแนนสูงสุด",
    href: "/admin/fantasy/optimal-team",
    icon: Trophy,
  },
  {
    label: "ผลการแข่งขันและสถิติ",
    href: "/admin/fantasy/matches",
    icon: ListChecks,
  },
  {
    label: "นำเข้าผลและคะแนน",
    href: "/admin/fantasy/match-operations",
    icon: FileInput,
  },
  {
    label: "จัดการโปรแกรมบอลไทย",
    href: "/admin/fantasy/thai-football",
    icon: CalendarRange,
  },
  {
    label: "แหล่งสกอร์สด",
    href: "/admin/fantasy/live-scores",
    icon: Radio,
  },
  {
    label: "จัดการตารางคะแนน",
    href: "/admin/fantasy/standings",
    icon: ListOrdered,
  },
  {
    label: { th: "จัดการข่าวสาร", en: "Manage news" },
    href: "/admin/fantasy/news",
    icon: Newspaper,
  },
  { label: "ข้อมูลนักเตะ", href: "/admin/fantasy/players", icon: Database },
  { label: "ประวัติการแก้ไข", href: "/admin/fantasy/audit", icon: History },
];

type AdminAccess =
  { mode: "account" } | { mode: "password"; signOut: () => Promise<void> };

function AdminSignOutButton() {
  const { pending } = useFormStatus();
  const { translate } = useLanguage();

  return (
    <button
      type="submit"
      className={styles.adminSignOut}
      disabled={pending}
      aria-busy={pending}
    >
      <LogOut size={19} aria-hidden="true" />
      {translate(pending ? "กำลังออกจากระบบ…" : "ออกจากโหมดแอดมิน")}
    </button>
  );
}

function ManagerMenu({
  identity,
  pathname,
  onNavigate,
  onNavigationStart,
}: {
  identity: NonNullable<AppIdentity>;
  pathname: string;
  onNavigate?: () => void;
  onNavigationStart: (href: string) => void;
}) {
  const router = useRouter();
  const { requestNavigation, isBlocked } = useNavigationBlocker();
  const { language, translate } = useLanguage();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const accountRouteActive = accountNavigation.some(
    ({ href }) => pathname === href,
  );

  const closeAndNavigate = (
    event: Parameters<typeof requestNavigation>[0],
    href: string,
  ) => {
    if (!requestNavigation(event, href)) return;
    setOpen(false);
    onNavigationStart(href);
    onNavigate?.();
  };

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        toast.error(
          language === "th"
            ? "ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง"
            : "Could not sign out. Please try again.",
        );
        return;
      }
      setOpen(false);
      onNavigate?.();
      router.replace("/");
      router.refresh();
    } catch {
      toast.error(
        language === "th"
          ? "ออกจากระบบไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"
          : "Could not sign out. Check your connection and try again.",
      );
    } finally {
      setConfirmSignOut(false);
      setSigningOut(false);
    }
  };

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      className={`manager-card manager-menu-trigger${accountRouteActive ? " active" : ""}`}
      aria-label={translate("เปิดเมนูทีม")}
      aria-expanded={open}
    >
      <span className="manager-avatar" aria-hidden="true">
        <UserRound size={20} strokeWidth={1.9} />
      </span>
      <span className="manager-card-copy">
        <strong data-localize="off">{identity.teamName}</strong>
      </span>
      <ChevronDown
        className={open ? "manager-menu-chevron open" : "manager-menu-chevron"}
        size={17}
        aria-hidden="true"
      />
    </button>
  );

  const menu = (
    <div className="manager-menu-panel">
      <div className="manager-menu-identity">
        <strong data-localize="off">{identity.teamName}</strong>
        <span>
          {identity.isGuest
            ? translate("ผู้เล่น Guest")
            : (identity.email ?? translate("บัญชีสมาชิก"))}
        </span>
      </div>
      <nav aria-label={translate("เมนูบัญชี")}>
        {accountNavigation
          .filter(
            (item) => !("requiresAdmin" in item) || identity.role === "admin",
          )
          .map(({ label, href, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                href={href}
                className={active ? "active" : undefined}
                aria-current={active ? "page" : undefined}
                onNavigate={(event) => closeAndNavigate(event, href)}
                key={href}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{translate(label)}</span>
              </Link>
            );
          })}
      </nav>
      <div className="manager-menu-actions">
        {identity.isGuest && (
          <Link
            href="/upgrade"
            onNavigate={(event) => closeAndNavigate(event, "/upgrade")}
          >
            <UserPlus size={18} aria-hidden="true" />
            <span>{translate("สมัครสมาชิก")}</span>
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            if (identity.isGuest || isBlocked) {
              setOpen(false);
              setConfirmSignOut(true);
            } else {
              void signOut();
            }
          }}
          disabled={signingOut}
          aria-busy={signingOut}
        >
          <LogOut size={18} aria-hidden="true" />
          <span>
            {translate(signingOut ? "กำลังออกจากระบบ…" : "ออกจากระบบ")}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={trigger} />
        <PopoverContent
          className="manager-menu-popover"
          side="top"
          align="start"
          sideOffset={10}
        >
          {menu}
        </PopoverContent>
      </Popover>
      <AlertDialog
        open={confirmSignOut}
        onOpenChange={(next) => {
          if (!signingOut) setConfirmSignOut(next);
        }}
      >
        <AlertDialogContent
          className="product-dialog max-h-[90dvh] overflow-y-auto"
          finalFocus={triggerRef}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === "th" ? "ออกจากระบบหรือไม่?" : "Sign out?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {identity.isGuest && (
                <span className="block">
                  {language === "th"
                    ? "เมื่อออกจากระบบแล้ว คุณจะกลับมาใช้ทีม Guest นี้ไม่ได้ หากต้องการเก็บทีม ให้สมัครด้วยบัญชีใหม่ก่อน"
                    : "You won’t be able to access this Guest team after signing out. To keep it, sign up with a new account first."}
                </span>
              )}
              {isBlocked && (
                <span className="block">
                  {language === "th"
                    ? "การเปลี่ยนแปลงที่ยังไม่ได้บันทึกจะหายไป"
                    : "Your unsaved changes will be lost."}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <AlertDialogCancel className="min-h-11" disabled={signingOut}>
              {language === "th" ? "ยกเลิก" : "Cancel"}
            </AlertDialogCancel>
            {identity.isGuest && !signingOut && (
              <Link
                href="/upgrade"
                className={buttonVariants({
                  className:
                    "min-h-11 bg-(--orange-action) hover:bg-(--orange-action-hover)",
                })}
                onNavigate={(event) => {
                  setConfirmSignOut(false);
                  closeAndNavigate(event, "/upgrade");
                }}
              >
                {translate("สมัครสมาชิก")}
              </Link>
            )}
            <AlertDialogAction
              className="min-h-11"
              variant="destructive"
              onClick={signOut}
              disabled={signingOut}
              aria-busy={signingOut}
            >
              {translate(signingOut ? "กำลังออกจากระบบ…" : "ออกจากระบบ")}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * Public data routes render without a route skeleton so their first paint is
 * the real content. While the next page loads, the clicked sidebar link takes
 * the selected treatment with a pulsing edge marker. It is absolutely
 * positioned, so long labels keep their full width.
 */
function NavigationPendingHint() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span
      className={`nav-pip ${styles.navigationPendingPip}`}
      aria-hidden="true"
    />
  ) : null;
}

const NAVIGATION_PROGRESS_TIMEOUT_MS = 15_000;

/**
 * A thin bar across the top of the viewport while a shell navigation loads.
 * It stays visible after the compact drawer closes. The same state makes the
 * outgoing page content inert and, after a short delay, dims it. It clears
 * when the pathname changes, with a timeout for navigations that end on the
 * same path.
 */
function useNavigationProgress(pathname: string) {
  const [pendingFrom, setPendingFrom] = useState<string | null>(null);
  const [settledPathname, setSettledPathname] = useState(pathname);

  if (settledPathname !== pathname) {
    setSettledPathname(pathname);
    setPendingFrom(null);
  }

  useEffect(() => {
    if (pendingFrom === null) return;
    const timeout = window.setTimeout(
      () => setPendingFrom(null),
      NAVIGATION_PROGRESS_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [pendingFrom]);

  const start = useCallback(
    (href: string) => {
      if (href.split(/[?#]/, 1)[0] === pathname) return;
      setPendingFrom(pathname);
    },
    [pathname],
  );

  return { loading: pendingFrom !== null, start };
}

function NavigationProgressBar({ loading }: { loading: boolean }) {
  return (
    <div
      className={styles.navigationProgress}
      data-state={loading ? "loading" : "idle"}
      aria-hidden="true"
    />
  );
}

function SidebarContent({
  pathname,
  identity,
  adminAccess,
  onNavigate,
  onNavigationStart,
}: {
  pathname: string;
  identity: AppIdentity;
  adminAccess?: AdminAccess;
  onNavigate?: () => void;
  onNavigationStart: (href: string) => void;
}) {
  const { requestNavigation } = useNavigationBlocker();
  const { pointsEnabled } = useNavigationAvailability();
  const { language, message, translate } = useLanguage();
  const showStartPlaying = !identity && !adminAccess;
  const pointsDisabledLabel =
    language === "th"
      ? "คะแนนทีมฉัน — เปิดใช้งานหลัง Gameweek 1 ปิดรับจัดทีม"
      : "My Team Points — available after Gameweek 1 closes";
  const linkFor = ({
    href,
    className,
    ariaCurrent,
    children,
  }: {
    href: string;
    className?: string;
    ariaCurrent?: "page";
    children: ReactNode;
  }) => {
    return (
      <Link
        href={href}
        prefetch={false}
        className={className}
        aria-current={ariaCurrent}
        onNavigate={(event) => {
          if (!requestNavigation(event, href)) return;
          onNavigationStart(href);
          onNavigate?.();
        }}
      >
        {children}
        <NavigationPendingHint />
      </Link>
    );
  };

  return (
    <>
      <Brand />
      {adminAccess && (
        <p className={styles.adminMode}>{translate("ผู้ดูแลระบบ")}</p>
      )}
      <nav
        className={`side-nav ${styles.sidebarNavigation}`}
        aria-label={translate("เมนูหลัก")}
      >
        {(adminAccess ? adminNavigation : navigation).map(
          ({ label: itemLabel, href, icon: ItemIcon }) => {
            if (
              showStartPlaying &&
              (href === "/points" || href === "/leagues")
            ) {
              return null;
            }

            const isStartPlaying = showStartPlaying && href === "/team";
            const destination = isStartPlaying ? START_FANTASY_PATH : href;
            const label = isStartPlaying
              ? commonMessages.startPlaying
              : itemLabel;
            const Icon = isStartPlaying ? Play : ItemIcon;
            const localizedLabel =
              typeof label === "string" ? translate(label) : label[language];
            const active =
              pathname === href ||
              pathname === destination ||
              (href !== "/" &&
                href !== "/admin/fantasy" &&
                pathname.startsWith(`${href}/`));
            const disabled = identity && href === "/points" && !pointsEnabled;

            if (disabled) {
              return (
                <button
                  key={href}
                  type="button"
                  className={styles.disabledNavigationItem}
                  disabled
                  aria-label={pointsDisabledLabel}
                  title={pointsDisabledLabel}
                >
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  <span>{localizedLabel}</span>
                  <LockKeyhole
                    className={styles.disabledNavigationLock}
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </button>
              );
            }

            return (
              <Fragment key={href}>
                {!adminAccess && href === "/team" && (
                  <>
                    <div
                      className={styles.navigationSeparator}
                      aria-hidden="true"
                    />
                    <p className={styles.navigationGroupLabel}>
                      {message("fantasyNavigation")}
                    </p>
                  </>
                )}
                {linkFor({
                  href: destination,
                  className: active ? "active" : undefined,
                  ariaCurrent: active ? "page" : undefined,
                  children: (
                    <>
                      <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                      <span>{localizedLabel}</span>
                      {active && <span className="nav-pip" />}
                    </>
                  ),
                })}
              </Fragment>
            );
          },
        )}
      </nav>
      <div
        className={`sidebar-bottom ${styles.sidebarFooter}${adminAccess ? ` ${styles.adminFooter}` : ""}`}
      >
        {adminAccess?.mode === "account" &&
          linkFor({
            href: "/team",
            className: styles.returnToPlayer,
            children: (
              <>
                <ArrowLeft size={19} aria-hidden="true" />
                <span>{translate("กลับโหมดผู้เล่น")}</span>
              </>
            ),
          })}
        {adminAccess?.mode === "password" ? (
          <form action={adminAccess.signOut}>
            <AdminSignOutButton />
          </form>
        ) : identity ? (
          <ManagerMenu
            identity={identity}
            pathname={pathname}
            onNavigate={onNavigate}
            onNavigationStart={onNavigationStart}
          />
        ) : null}
      </div>
    </>
  );
}

export function AppShell({
  children,
  localizeContent = true,
  adminAccess,
}: {
  children: ReactNode;
  localizeContent?: boolean;
  adminAccess?: AdminAccess;
}) {
  const { message } = useLanguage();
  const pathname = usePathname();
  const identity = useAppIdentity();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigationProgress = useNavigationProgress(pathname);
  const hasSidebar =
    Boolean(identity || adminAccess) ||
    pathname === START_FANTASY_PATH ||
    pathname === "/help" ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    navigation.some(
      ({ href }) => pathname === href || pathname.startsWith(`${href}/`),
    );
  const compactTopbar = (
    <div className="compact-topbar">
      {hasSidebar && (
        <SheetTrigger
          className="compact-menu-trigger"
          aria-label={message("openNavigation")}
        >
          <Menu size={23} strokeWidth={2} aria-hidden="true" />
        </SheetTrigger>
      )}
      <Brand />
    </div>
  );
  return (
    <>
      <div className="app-shell">
        <a className="skip-link" href="#main-content">
          {message("skipContent")}
        </a>
        {showDevelopmentLanguageTester ? <DevelopmentLanguageTester /> : null}
        <NavigationProgressBar loading={navigationProgress.loading} />
        {hasSidebar && (
          <aside className="sidebar">
            <SidebarContent
              pathname={pathname}
              identity={identity}
              adminAccess={adminAccess}
              onNavigationStart={navigationProgress.start}
            />
          </aside>
        )}

        <div
          className={`main-shell${hasSidebar ? "" : ` ${styles.publicMainShell}`}`}
        >
          {hasSidebar ? (
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              {compactTopbar}
              <SheetContent
                side="left"
                className="compact-sidebar-sheet"
                showCloseButton={false}
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>{message("mainNavigation")}</SheetTitle>
                </SheetHeader>
                <aside className="drawer-sidebar">
                  <SheetClose
                    className="compact-sidebar-close"
                    aria-label={message("closeNavigation")}
                  >
                    <Menu size={17} strokeWidth={2} aria-hidden="true" />
                    <span className="sr-only">
                      {message("closeNavigation")}
                    </span>
                  </SheetClose>
                  <SidebarContent
                    pathname={pathname}
                    identity={identity}
                    adminAccess={adminAccess}
                    onNavigate={() => setMenuOpen(false)}
                    onNavigationStart={navigationProgress.start}
                  />
                </aside>
              </SheetContent>
            </Sheet>
          ) : (
            compactTopbar
          )}
          <div
            className={styles.mainContent}
            data-navigating={navigationProgress.loading ? "" : undefined}
            inert={navigationProgress.loading}
            aria-busy={navigationProgress.loading || undefined}
          >
            {localizeContent ? <Localized>{children}</Localized> : children}
          </div>
        </div>
      </div>
    </>
  );
}

type PageHeaderProps = {
  eyebrow?: string;
  title: string;
  titleClassName?: string;
  description?: string;
  actions?: ReactNode;
};

export function PageHeader({ title, actions }: PageHeaderProps) {
  const { translate } = useLanguage();
  return (
    <Localized>
      <>
        <h1 className="sr-only">{translate(title)}</h1>
        {actions ? (
          <section className="page-intro product-page-intro page-intro--actions-only">
            <div className="intro-actions">{actions}</div>
          </section>
        ) : null}
      </>
    </Localized>
  );
}
