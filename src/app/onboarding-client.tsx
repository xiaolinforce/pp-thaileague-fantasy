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
import { useRouter } from "next/navigation";

import { completeAuthenticationAction } from "@/app/auth-actions";
import { checkEmailAvailabilityAction } from "@/app/auth-email-actions";
import { useSetAppIdentity } from "@/components/fantasy/identity";
import { Localized, useLanguage } from "@/components/fantasy/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";
import { guestUpgradeWarning } from "@/lib/auth/guest-copy";
import { authCompleteHref } from "@/lib/auth/return-to";

const onboardingCopy = {
  th: {
    guest: "ทดลองเล่นแบบไม่สมัครสมาชิก",
    google: "ดำเนินการต่อด้วย Google",
    email: "ดำเนินการต่อด้วยอีเมล",
    emailHeading: "เข้าสู่ระบบด้วยอีเมล",
    upgradeGoogle: "สมัครด้วย Google",
    upgradeEmail: "สมัครด้วยอีเมล",
    keepTeam: "สมัครด้วยบัญชีใหม่เพื่อเก็บทีม Guest นี้",
    upgradeUnavailable: "ขณะนี้ยังสมัครสมาชิกไม่ได้ คุณยังเล่นทีม Guest ต่อได้",
    backToTeam: "กลับไปเล่นแบบ Guest",
    invalidEmail: "กรุณากรอกอีเมลให้ถูกต้อง เช่น you@example.com",
    otpSent: "ส่งรหัส OTP ไปยังอีเมลของคุณแล้ว",
    changeEmail: "เปลี่ยนอีเมลหรือขอรหัสใหม่",
    verificationFailed: "ยืนยันตัวตนไม่สำเร็จ กรุณาลองอีกครั้งก่อนขอรหัส OTP",
    retryVerification: "ลองยืนยันอีกครั้ง",
  },
  en: {
    guest: "Play as Guest",
    google: "Continue with Google",
    email: "Continue with email",
    emailHeading: "Sign in with email",
    upgradeGoogle: "Sign up with Google",
    upgradeEmail: "Sign up with email",
    keepTeam: "Sign up with a new account to keep your Guest team",
    upgradeUnavailable:
      "Sign-up is currently unavailable. You can keep playing as a Guest.",
    backToTeam: "Keep playing as Guest",
    invalidEmail: "Enter a valid email address, such as you@example.com.",
    otpSent: "We sent a verification code to your email.",
    changeEmail: "Change email or get a new code",
    verificationFailed:
      "Verification failed. Please try again before requesting a code.",
    retryVerification: "Retry verification",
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
          "timeout-callback": () => void;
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
  onRetry,
}: {
  siteKey: string;
  onToken: (token: string) => void;
  onRetry: () => void;
}) {
  const { language } = useLanguage();
  const copy = onboardingCopy[language];
  const [failed, setFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scriptId = "cloudflare-turnstile-script";
    let script = document.getElementById(scriptId);
    let active = true;
    let widgetId: string | null = null;
    const timeout = window.setTimeout(fail, 12_000);

    function fail() {
      if (!active) return;
      active = false;
      window.clearTimeout(timeout);
      if (!window.turnstile) script?.remove();
      onToken("");
      setFailed(true);
    }

    function render() {
      if (!active || !containerRef.current) return;
      if (!window.turnstile) return fail();
      window.clearTimeout(timeout);
      try {
        widgetId = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: (token) => {
            if (active) onToken(token);
          },
          "expired-callback": fail,
          "error-callback": fail,
          "timeout-callback": fail,
          theme: "light",
          size: "flexible",
        });
        if (!widgetId) fail();
      } catch {
        fail();
      }
    }

    if (window.turnstile) {
      render();
    } else {
      if (!script) {
        const loader = document.createElement("script");
        loader.id = scriptId;
        loader.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        loader.async = true;
        script = loader;
      }
      script.addEventListener("load", render);
      script.addEventListener("error", fail);
      if (!script.isConnected) document.head.appendChild(script);
    }
    return () => {
      active = false;
      window.clearTimeout(timeout);
      script?.removeEventListener("load", render);
      script?.removeEventListener("error", fail);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [onToken, siteKey]);
  return (
    <>
      <div ref={containerRef} className="turnstile-slot" hidden={failed} />
      {failed && (
        <div className="auth-email-status" data-localize="off">
          <p role="alert">{copy.verificationFailed}</p>
          <Button
            type="button"
            variant="link"
            className="auth-text-button"
            onClick={onRetry}
          >
            {copy.retryVerification}
          </Button>
        </div>
      )}
    </>
  );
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
  googleEnabled,
  turnstileSiteKey,
  mode = "embedded",
  returnTo = "/team",
}: {
  emailEnabled: boolean;
  emailAvailable?: boolean;
  googleEnabled: boolean;
  turnstileSiteKey: string | null;
  mode?: "embedded" | "upgrade";
  returnTo?: string;
}) {
  const upgradeMode = mode === "upgrade";
  const router = useRouter();
  const setIdentity = useSetAppIdentity();
  const { language, translate } = useLanguage();
  const copy = onboardingCopy[language];
  const [email, setEmail] = useState("");
  const [emailValid, setEmailValid] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const otpInput = useRef<HTMLInputElement>(null);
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
  const showEmailError = emailTouched && !emailValid && !otpSent;
  const canRequestOtp =
    emailEnabled &&
    !emailUnavailable &&
    emailValid &&
    (!turnstileSiteKey || Boolean(captchaToken));

  useEffect(() => {
    if (authView === "email") {
      (otpSent ? otpInput : emailInput).current?.focus();
    }
  }, [authView, otpSent]);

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
    setEmailTouched(false);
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
    <form
      className="email-auth-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) return;
        if (otpSent) {
          if (otp.length === 6) void verifyOtp();
        } else if (canRequestOtp) {
          void sendOtp();
        }
      }}
    >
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
        <Input
          ref={emailInput}
          id="auth-email"
          name="email"
          type="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.currentTarget.value);
            setEmailValid(event.currentTarget.validity.valid);
            setError("");
          }}
          onBlur={() => setEmailTouched(true)}
          onInvalid={() => setEmailTouched(true)}
          aria-invalid={showEmailError || undefined}
          aria-describedby={showEmailError ? "auth-email-error" : undefined}
          placeholder="you@example.com"
          autoComplete="email"
          spellCheck={false}
          disabled={otpSent || busy}
        />
      </div>
      {showEmailError && (
        <p
          role="alert"
          id="auth-email-error"
          className="auth-error"
          data-localize="off"
        >
          {copy.invalidEmail}
        </p>
      )}
      {otpSent ? (
        <>
          <p role="status" className="text-sm" data-localize="off">
            {copy.otpSent}
          </p>
          <label htmlFor="auth-otp">รหัส OTP 6 หลัก</label>
          <Input
            ref={otpInput}
            id="auth-otp"
            name="otp"
            className="otp-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            readOnly={busy}
            maxLength={6}
            value={otp}
            onChange={(event) => {
              setOtp(event.target.value.replace(/\D/g, ""));
              setError("");
            }}
            placeholder="000000"
            spellCheck={false}
          />
          <Button
            type="submit"
            className="auth-button primary-auth-button h-auto whitespace-normal"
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
          </Button>
          <button
            type="button"
            className="auth-text-button"
            onClick={() => {
              setError("");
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
              onRetry={() => setCaptchaEpoch((value) => value + 1)}
            />
          )}
          <Button
            type="submit"
            className="auth-button primary-auth-button h-auto whitespace-normal"
            disabled={busy || !canRequestOtp}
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
          </Button>
        </>
      )}
    </form>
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
            <h1 id="upgrade-title" className="mb-2 text-xl font-bold">
              {translate("สมัครสมาชิก")}
            </h1>
            <div className="mb-4 grid gap-2 text-sm" data-localize="off">
              {googleEnabled || (emailEnabled && !emailUnavailable) ? (
                <>
                  <p>{copy.keepTeam}</p>
                  <p className="auth-email-status">
                    {guestUpgradeWarning[language]}
                  </p>
                </>
              ) : (
                <p role="status">{copy.upgradeUnavailable}</p>
              )}
              <Link
                href="/team"
                className="inline-flex min-h-11 items-center justify-self-start underline"
              >
                {copy.backToTeam}
              </Link>
            </div>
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
                  <p
                    id="google-upgrade-unavailable"
                    className="auth-unavailable"
                  >
                    การสมัครสมาชิกด้วย Google ยังไม่เปิดใช้งาน
                  </p>
                ) : null}

                <button
                  type="button"
                  className="auth-button email-choice-button"
                  onClick={showEmailForm}
                  disabled={busy || !emailEnabled || emailUnavailable}
                  aria-describedby={
                    !emailEnabled
                      ? "email-upgrade-unavailable"
                      : emailUnavailable
                        ? "email-delivery-status"
                        : undefined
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
                  <p
                    id="email-upgrade-unavailable"
                    className="auth-unavailable"
                  >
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

  return (
    <Localized>
      <main id="main-content" className="fantasy-sign-in">
        <section aria-labelledby="start-title">
          <h1 id="start-title" className="sr-only">
            {translate("เลือกวิธีเริ่มเล่น")}
          </h1>

          <div
            className={
              authView === "choices"
                ? "member-card auth-choice-card"
                : "member-card"
            }
          >
            {authView === "choices" ? (
              <div className="auth-choice-stack">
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
        </section>
      </main>
    </Localized>
  );
}
