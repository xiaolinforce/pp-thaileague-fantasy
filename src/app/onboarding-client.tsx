"use client";
import { trackEvent } from "@/lib/analytics";

import {
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  Mail,
  UserRound,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { useRouter } from "next/navigation";

import { completeAuthenticationAction } from "@/app/auth-actions";
import { checkEmailAvailabilityAction } from "@/app/auth-email-actions";
import { useSetAppIdentity } from "@/components/fantasy/identity";
import { Localized, useLanguage } from "@/components/fantasy/i18n";
import { authClient } from "@/lib/auth/client";
import { authCompleteHref } from "@/lib/auth/return-to";

const onboardingCopy = {
  th: {
    hero: "จัดทีมของคุณ",
    guest: "ทดลองเล่นแบบไม่สมัครสมาชิก",
    recoverGuest: "ย้ายทีม Guest จากเว็บเก่าโดยใช้เบราว์เซอร์เดิม",
    google: "ดำเนินการต่อด้วย Google",
    email: "ดำเนินการต่อด้วยอีเมล",
    emailHeading: "เข้าสู่ระบบด้วยอีเมล",
    upgradeGoogle: "สมัครด้วย Google",
    upgradeEmail: "สมัครด้วยอีเมล",
    changeEmail: "เปลี่ยนอีเมลหรือขอรหัสใหม่",
  },
  en: {
    hero: "Build your squad",
    guest: "Play as Guest",
    recoverGuest: "Transfer your Guest team using your original browser",
    google: "Continue with Google",
    email: "Continue with email",
    emailHeading: "Sign in with email",
    upgradeGoogle: "Sign up with Google",
    upgradeEmail: "Sign up with email",
    changeEmail: "Change email or get a new code",
  },
};

declare global {
  interface Window {
    turnstile?: {
      render: (
        element: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
          theme: "light";
          size: "flexible" | "compact";
        },
      ) => string;
      remove: (widgetId: string) => void;
    };
  }
}

function Turnstile({
  siteKey,
  onToken,
}: {
  siteKey: string;
  onToken: (token: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scriptId = "cloudflare-turnstile-script";
    if (!document.getElementById(scriptId)) {
      const script = document.createElement("script");
      script.id = scriptId;
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    let widgetId: string | null = null;
    const interval = window.setInterval(() => {
      if (!window.turnstile || !containerRef.current || widgetId) return;
      window.clearInterval(interval);
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: onToken,
        "expired-callback": () => onToken(""),
        "error-callback": () => onToken(""),
        theme: "light",
        size: "flexible",
      });
    }, 100);
    return () => {
      window.clearInterval(interval);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [onToken, siteKey]);
  return <div ref={containerRef} className="turnstile-slot" />;
}

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    return String(error.message);
  }
  return "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
}

export default function OnboardingClient({
  emailEnabled,
  emailAvailable = true,
  guestRecoveryHref,
  googleEnabled,
  turnstileSiteKey,
  mode = "onboarding",
  returnTo = "/team",
}: {
  emailEnabled: boolean;
  emailAvailable?: boolean;
  guestRecoveryHref?: string;
  googleEnabled: boolean;
  turnstileSiteKey: string | null;
  mode?: "onboarding" | "embedded" | "upgrade";
  returnTo?: string;
}) {
  const upgradeMode = mode === "upgrade";
  if (mode === "onboarding") {
    preload("/onboarding-pitch-pattern.svg", {
      as: "image",
      fetchPriority: "high",
    });
  }
  const router = useRouter();
  const setIdentity = useSetAppIdentity();
  const { language, setLanguage, translate } = useLanguage();
  const copy = onboardingCopy[language];
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [emailUnavailable, setEmailUnavailable] = useState(!emailAvailable);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaEpoch, setCaptchaEpoch] = useState(0);
  const [busyAction, setBusyAction] = useState<
    "guest" | "google" | "send-otp" | "verify-otp" | "check-email" | null
  >(null);
  const [error, setError] = useState("");
  const [authView, setAuthView] = useState<"choices" | "email">("choices");
  const busy = busyAction !== null;

  const finishSignIn = async (guest = false) => {
    const completion = await completeAuthenticationAction({ returnTo });
    if (guest) trackEvent("guest_start");
    if (mode === "embedded") {
      // Read the new session even when returning to the current URL.
      window.location.replace(completion.destination);
    } else {
      setIdentity(completion.identity);
      router.replace(completion.destination);
    }
  };

  const sendOtp = async () => {
    setBusyAction("send-otp");
    setError("");
    try {
      const result = await authClient.emailOtp.sendVerificationOtp(
        { email: email.trim(), type: "sign-in" },
        captchaToken
          ? { headers: { "x-captcha-response": captchaToken } }
          : undefined,
      );
      if (result.error) throw result.error;
      setOtpSent(true);
    } catch (requestError) {
      if (
        requestError &&
        typeof requestError === "object" &&
        "code" in requestError &&
        requestError.code === "EMAIL_DELIVERY_UNAVAILABLE"
      ) {
        setEmailUnavailable(true);
      } else {
        setError(errorMessage(requestError));
      }
      setCaptchaToken("");
      setCaptchaEpoch((value) => value + 1);
    } finally {
      setBusyAction(null);
    }
  };

  const verifyOtp = async () => {
    setBusyAction("verify-otp");
    setError("");
    try {
      const result = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: otp.trim(),
      });
      if (result.error) throw result.error;
      await finishSignIn();
    } catch (requestError) {
      setError(errorMessage(requestError));
      setBusyAction(null);
    }
  };

  const playAsGuest = async () => {
    setBusyAction("guest");
    setError("");
    try {
      const result = await authClient.signIn.anonymous();
      if (result.error) throw result.error;
      await finishSignIn(true);
    } catch (requestError) {
      setError(errorMessage(requestError));
      setBusyAction(null);
    }
  };

  const signInWithGoogle = async () => {
    setBusyAction("google");
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: authCompleteHref(returnTo),
      });
      if (result?.error) throw result.error;
    } catch (requestError) {
      setError(errorMessage(requestError));
      setBusyAction(null);
    }
  };

  const toggleLanguage = () => {
    setLanguage(language === "th" ? "en" : "th");
  };

  const checkEmail = async () => {
    setBusyAction("check-email");
    setError("");
    try {
      setEmailUnavailable(!(await checkEmailAvailabilityAction()));
    } catch {
      setEmailUnavailable(true);
    } finally {
      setBusyAction(null);
    }
  };

  const emailStatus =
    emailEnabled && emailUnavailable ? (
      <div
        id="email-delivery-status"
        className="auth-email-status"
        role="status"
      >
        <p>ขณะนี้ไม่สามารถส่งรหัส OTP ทางอีเมลได้ กรุณาลองใหม่ภายหลัง</p>
        {googleEnabled && (
          <p>คุณยังสามารถเข้าสู่ระบบด้วย Google โดยใช้อีเมลเดียวกับบัญชีเดิม</p>
        )}
        <button
          type="button"
          className="auth-text-button"
          onClick={checkEmail}
          disabled={busy}
          aria-busy={busyAction === "check-email"}
        >
          {busyAction === "check-email" ? "กำลังตรวจสอบ…" : "ตรวจสอบอีกครั้ง"}
        </button>
        {googleEnabled && authView === "email" && (
          <button
            type="button"
            className="auth-text-button"
            onClick={signInWithGoogle}
            disabled={busy}
          >
            เข้าสู่ระบบด้วย Google
          </button>
        )}
      </div>
    ) : null;

  const showEmailForm = () => {
    setError("");
    setAuthView("email");
  };

  const showAuthChoices = () => {
    setAuthView("choices");
    setOtpSent(false);
    setOtp("");
    setCaptchaToken("");
    setCaptchaEpoch((value) => value + 1);
    setError("");
  };

  const emailAuthForm = (
    <div className="email-auth-form">
      <button
        type="button"
        className="auth-back-button"
        onClick={showAuthChoices}
        disabled={busy}
      >
        <ArrowLeft aria-hidden="true" /> ย้อนกลับ
      </button>
      <h3 data-localize="off">
        {upgradeMode ? copy.upgradeEmail : copy.emailHeading}
      </h3>
      {!otpSent && emailStatus}
      <label htmlFor="auth-email">อีเมล</label>
      <div className="auth-input-wrap">
        <Mail aria-hidden="true" />
        <input
          id="auth-email"
          name="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          spellCheck={false}
          disabled={otpSent || busy}
        />
      </div>
      {otpSent ? (
        <>
          <label htmlFor="auth-otp">รหัส OTP 6 หลัก</label>
          <input
            id="auth-otp"
            name="otp"
            className="otp-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            spellCheck={false}
          />
          <button
            type="button"
            className="auth-button primary-auth-button"
            onClick={verifyOtp}
            disabled={busy || otp.length !== 6}
            aria-busy={busyAction === "verify-otp"}
          >
            {busyAction === "verify-otp" ? (
              <>
                <LoaderCircle className="spin" aria-hidden="true" />
                กำลังตรวจสอบรหัส…
              </>
            ) : (
              <>
                ยืนยันและเริ่มเล่น <ArrowRight aria-hidden="true" />
              </>
            )}
          </button>
          <button
            type="button"
            className="auth-text-button"
            onClick={() => {
              setOtpSent(false);
              setOtp("");
              setCaptchaToken("");
              setCaptchaEpoch((value) => value + 1);
            }}
            disabled={busy}
            data-localize="off"
          >
            {copy.changeEmail}
          </button>
        </>
      ) : (
        <>
          {turnstileSiteKey && !emailUnavailable && (
            <Turnstile
              key={captchaEpoch}
              siteKey={turnstileSiteKey}
              onToken={setCaptchaToken}
            />
          )}
          <button
            type="button"
            className="auth-button primary-auth-button"
            onClick={sendOtp}
            disabled={
              busy ||
              emailUnavailable ||
              !email.includes("@") ||
              Boolean(turnstileSiteKey && !captchaToken)
            }
            aria-busy={busyAction === "send-otp"}
          >
            {busyAction === "send-otp" ? (
              <>
                <LoaderCircle className="spin" aria-hidden="true" />
                กำลังส่งรหัส OTP…
              </>
            ) : (
              <>
                ส่งรหัส OTP ทางอีเมล <ArrowRight aria-hidden="true" />
              </>
            )}
          </button>
        </>
      )}
    </div>
  );

  const legalNotice = (
    <p className="auth-legal-notice" data-localize="off">
      {language === "th"
        ? "เมื่อดำเนินการต่อ คุณยอมรับ"
        : "By continuing, you agree to the"}{" "}
      <Link href="/terms">
        {language === "th" ? "ข้อกำหนดการใช้งาน" : "Terms"}
      </Link>{" "}
      {language === "th" ? "และรับทราบ" : "and acknowledge the"}{" "}
      <Link href="/privacy">
        {language === "th" ? "นโยบายความเป็นส่วนตัว" : "Privacy Policy"}
      </Link>
    </p>
  );

  if (upgradeMode) {
    return (
      <Localized>
        <main id="main-content" className="upgrade-page">
          <Link
            href={returnTo === "/team" ? "/profile" : returnTo}
            className="upgrade-back-link"
          >
            <ArrowLeft aria-hidden="true" /> ย้อนกลับ
          </Link>

          <section
            className="upgrade-auth-panel"
            aria-labelledby="upgrade-title"
          >
            <h1 id="upgrade-title" className="sr-only">
              สมัครสมาชิก
            </h1>
            {authView === "choices" ? (
              <div className="auth-choice-stack">
                <button
                  type="button"
                  className="auth-button google-button"
                  onClick={signInWithGoogle}
                  disabled={busy || !googleEnabled}
                  aria-busy={busyAction === "google"}
                  aria-describedby={
                    googleEnabled ? undefined : "google-upgrade-unavailable"
                  }
                  title={
                    googleEnabled
                      ? undefined
                      : "การสมัครสมาชิกด้วย Google ยังไม่เปิดใช้งาน"
                  }
                >
                  {busyAction === "google" ? (
                    <LoaderCircle className="spin" aria-hidden="true" />
                  ) : (
                    <Image
                      className="google-sign-in-icon"
                      src="/google-sign-in-icon.svg"
                      width={40}
                      height={40}
                      alt=""
                      unoptimized
                    />
                  )}
                  {busyAction === "google" ? (
                    "กำลังเปิด Google…"
                  ) : (
                    <span data-localize="off">{copy.upgradeGoogle}</span>
                  )}
                </button>
                {!googleEnabled ? (
                  <p id="google-upgrade-unavailable" className="sr-only">
                    การสมัครสมาชิกด้วย Google ยังไม่เปิดใช้งาน
                  </p>
                ) : null}

                <button
                  type="button"
                  className="auth-button email-choice-button"
                  onClick={showEmailForm}
                  disabled={busy || !emailEnabled || emailUnavailable}
                  aria-describedby={
                    emailUnavailable
                      ? "email-delivery-status"
                      : emailEnabled
                        ? undefined
                        : "email-upgrade-unavailable"
                  }
                  title={
                    emailEnabled
                      ? undefined
                      : "การสมัครสมาชิกด้วยอีเมลยังไม่เปิดใช้งาน"
                  }
                >
                  <Mail aria-hidden="true" />
                  <span data-localize="off">{copy.upgradeEmail}</span>
                </button>
                {!emailEnabled ? (
                  <p id="email-upgrade-unavailable" className="sr-only">
                    การสมัครสมาชิกด้วยอีเมลยังไม่เปิดใช้งาน
                  </p>
                ) : null}
                {emailStatus}
              </div>
            ) : (
              <div className="member-card">{emailAuthForm}</div>
            )}

            {legalNotice}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
          </section>
        </main>
      </Localized>
    );
  }

  const embedded = mode === "embedded";
  const SignInHeading = embedded ? "h1" : "h2";

  return (
    <Localized>
      <main
        id="main-content"
        className={embedded ? "fantasy-sign-in" : "onboarding-page"}
      >
        {!embedded && (
          <section className="onboarding-hero">
            <button
              type="button"
              className="onboarding-language-switcher"
              role="switch"
              aria-checked={language === "en"}
              aria-label={
                language === "th" ? "เปลี่ยนเป็น English" : "Switch to Thai"
              }
              title={
                language === "th" ? "เปลี่ยนเป็น English" : "สลับเป็นภาษาไทย"
              }
              onClick={toggleLanguage}
            >
              <span className={language === "th" ? "is-active" : undefined}>
                TH
              </span>
              <span className={language === "en" ? "is-active" : undefined}>
                EN
              </span>
            </button>

            <div className="onboarding-kicker">PP THAI LEAGUE FANTASY</div>
            <h1 data-localize="off">{copy.hero}</h1>
            <p>
              {translate(
                "เลือกนักเตะไทยลีก 15 คน ลุ้นคะแนนจากผลงานจริง และแข่งกับเพื่อน",
              )}
            </p>
          </section>
        )}

        <section
          className={embedded ? undefined : "onboarding-panel"}
          aria-labelledby="start-title"
        >
          <SignInHeading id="start-title" className="sr-only">
            {translate("เลือกวิธีเริ่มเล่น")}
          </SignInHeading>

          <div
            className={
              authView === "choices"
                ? "member-card auth-choice-card"
                : "member-card"
            }
          >
            {authView === "choices" ? (
              <div className="auth-choice-stack">
                {guestRecoveryHref && (
                  <a
                    className="flex min-h-11 items-center justify-center text-center text-sm text-balance underline"
                    href={busy ? undefined : guestRecoveryHref}
                    aria-disabled={busy}
                    rel="nofollow noreferrer"
                    data-localize="off"
                  >
                    {copy.recoverGuest}
                  </a>
                )}
                <button
                  type="button"
                  className="auth-button guest-button"
                  onClick={playAsGuest}
                  disabled={busy}
                  aria-busy={busyAction === "guest"}
                >
                  {busyAction === "guest" ? (
                    <LoaderCircle className="spin" aria-hidden="true" />
                  ) : (
                    <UserRound aria-hidden="true" />
                  )}
                  {busyAction === "guest" ? (
                    translate("กำลังเริ่มโหมด Guest…")
                  ) : (
                    <span data-localize="off">{copy.guest}</span>
                  )}
                </button>

                {googleEnabled && (
                  <button
                    type="button"
                    className="auth-button google-button"
                    onClick={signInWithGoogle}
                    disabled={busy}
                    aria-busy={busyAction === "google"}
                  >
                    {busyAction === "google" ? (
                      <LoaderCircle className="spin" aria-hidden="true" />
                    ) : (
                      <Image
                        className="google-sign-in-icon"
                        src="/google-sign-in-icon.svg"
                        width={40}
                        height={40}
                        alt=""
                        unoptimized
                      />
                    )}
                    {busyAction === "google" ? (
                      translate("กำลังเปิด Google…")
                    ) : (
                      <span data-localize="off">{copy.google}</span>
                    )}
                  </button>
                )}

                {emailEnabled && (
                  <button
                    type="button"
                    className="auth-button email-choice-button"
                    onClick={showEmailForm}
                    disabled={busy || emailUnavailable}
                    aria-describedby={
                      emailUnavailable ? "email-delivery-status" : undefined
                    }
                  >
                    <Mail aria-hidden="true" />
                    <span data-localize="off">{copy.email}</span>
                  </button>
                )}

                {emailStatus}
                {!emailEnabled && !googleEnabled && (
                  <p className="auth-unavailable">
                    {translate(
                      "การเข้าสู่ระบบสมาชิกยังไม่เปิดใน environment นี้ แต่ยังทดลองเล่นแบบ Guest ได้",
                    )}
                  </p>
                )}
              </div>
            ) : (
              emailAuthForm
            )}
          </div>

          {legalNotice}

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          {!embedded && (
            <nav
              className="onboarding-links"
              aria-label={language === "th" ? "ข้อมูลเกม" : "Game information"}
              data-localize="off"
            >
              <Link href="/rules">
                {language === "th"
                  ? "กติกาและวิธีเล่น"
                  : "Rules and how to play"}
              </Link>
              <Link href="/fixtures">
                {language === "th"
                  ? "โปรแกรมไทยลีก 1"
                  : "Thai League 1 fixtures"}
              </Link>
              <Link href="/standings" prefetch={false}>
                {language === "th" ? "ตารางคะแนน" : "Standings"}
              </Link>
              <Link href="/thai-football" prefetch={false}>
                {language === "th" ? "ปฏิทินบอลไทย" : "Thai football calendar"}
              </Link>
              <Link href="/help">
                {language === "th" ? "ช่วยเหลือ" : "Help"}
              </Link>
            </nav>
          )}
        </section>
      </main>
    </Localized>
  );
}
