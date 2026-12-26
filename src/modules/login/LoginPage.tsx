import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import * as m from "motion/react-m";
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { SPRING_STAGE } from "../../runtime/motion";
import { OtpField } from "../../components/base/OtpField";
import { BrandMark, BrandOrbitMark, BrandWordmark } from "../../brand";
import { Button } from "../../components/base/Button";
import { TextField } from "../../components/base/TextField";
import { ControlError } from "../../control";
import { errorDetail } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { useMotionReduced } from "../../runtime/reduced-motion";
import { StatusIndicator } from "../../components/base/StatusIndicator";
import { safeRedirect, useSession } from "../../session";
import { LoginBackdrop } from "./LoginBackdrop";
import { Trail } from "./Trail";

interface LoginPageProps {
  redirect?: string;
  onSignedIn: (href: string) => void;
}

type Failure = { text: string; requestId: string | null };

function stageStep(step: number): CSSProperties {
  return { "--stage-step": step } as CSSProperties;
}

/**
 * AirCreach 登录舞台：
 * 左侧为阶梯式品牌极光主舞台（BrandOrbitMark + BrandWordmark → 标语 → 导语 → 主机脉搏胶囊），
 * 右侧为精密切角光学玻璃面板（1px mask-composite 方向性高光描边 + 分层海拔阴影 + 航迹终点星芒 + 两步凭证切换）。
 */
export function LoginPage({ redirect, onSignedIn }: LoginPageProps) {
    const { t, text } = useI18n();
  const session = useSession();
  const reduced = useMotionReduced();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [step, setStep] = useState<"credentials" | "code">("credentials");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<{ account?: boolean; password?: boolean }>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const accountRef = useRef<HTMLInputElement>(null);
  const [refocus, setRefocus] = useState(0);

  useEffect(() => {
    if (refocus) passwordRef.current?.focus();
  }, [refocus]);

  const credentialsReady = (): string | null => {
    const name = account.trim();
    const need = { account: !name, password: !password };
    setMissing(need);
    if (need.account) accountRef.current?.focus();
    else if (need.password) passwordRef.current?.focus();
    return need.account || need.password ? null : name;
  };

  const signIn = async (name: string, code: string) => {
    setBusy(true);
    setFailure(null);
    try {
      await session.login({ account: name, password, ...(code ? { totp: code } : {}) });
      onSignedIn(safeRedirect(redirect));
    } catch (err) {
      setBusy(false);
      setFailure(describeFailure(err, t, text));
      if (err instanceof ControlError && err.status === 403) {
        setPassword("");
        setTotp("");
        setStep("credentials");
        setRefocus((n) => n + 1);
      }
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = credentialsReady();
    if (name) void signIn(name, "");
  };

  const toCode = () => {
    if (!credentialsReady()) return;
    setFailure(null);
    setTotp("");
    setStep("code");
  };

  const submitCode = (e?: FormEvent) => {
    e?.preventDefault();
    if (totp.length === 6 && !busy) void signIn(account.trim(), totp);
  };

  const host = globalThis.location?.host ?? "";
  const stepMotion = reduced
    ? { initial: false as const, animate: { opacity: 1, x: 0 }, exit: { opacity: 1, x: 0 }, transition: { duration: 0 } }
    : { transition: SPRING_STAGE };

  return (
    <div className="relative h-dvh overflow-hidden bg-page text-fg">
      <LoginBackdrop />
      <main className="relative z-10 mx-auto grid h-full w-full max-w-[1260px] grid-cols-1 content-center items-center gap-12 overflow-y-auto px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] narrow:px-6 compact:grid-cols-[minmax(0,1fr)_432px] compact:px-14">
        {/* 手机端品牌门面：桌面左栏隐藏时，在卡片上方保留倾斜星轨徽标与字标 */}
        <header style={stageStep(0)} className="ac-stage-step mx-auto flex flex-col items-center gap-2 compact:hidden">
          <BrandOrbitMark size={60} label="AirCreach" />
          <BrandWordmark size={12} className="text-fg-secondary" />
        </header>

        {/* 左侧品牌极光主舞台：4 阶递进视觉层级 */}
        <section data-stage-hierarchy="stepped" className="hidden max-w-xl compact:block">
          <div style={stageStep(0)} className="ac-stage-step flex items-center gap-4">
            <BrandOrbitMark size={92} label="AirCreach" />
            <BrandWordmark size={15} className="text-fg-secondary" />
          </div>
          <div style={stageStep(1)} className="ac-stage-step">
            <p className="type-overline mt-8 text-accent-fg">{t("login.overline")}</p>
            <h1 className="type-brand brand-text mt-4 w-fit whitespace-pre-line">{t("login.tagline")}</h1>
          </div>
          <p style={stageStep(2)} className="ac-stage-step mt-5 max-w-lg text-md leading-relaxed text-fg-secondary">
            {t("login.lead")}
          </p>
          {host ? (
            <div style={stageStep(3)} className="ac-stage-step mt-10">
              <p className="material-rim-subtle inline-flex items-center gap-2.5 rounded-full bg-surface/55 px-3.5 py-1.5 font-mono text-xs text-fg-secondary backdrop-blur-sm">
                <StatusIndicator state="online" size="card" />
                {t("login.host", { host })}
              </p>
            </div>
          ) : null}
        </section>

        {/* 右侧精密切角光学玻璃登录面板（L3 焦点浮岛） */}
        <div style={stageStep(2)} className="ac-stage-step relative mx-auto w-full max-w-[432px]">
          <span className="hidden compact:contents">
            <Trail />
          </span>
          {/* 航迹终点星芒节点 */}
          <span
            aria-hidden
            className="absolute top-1/2 -left-[4px] z-10 hidden size-2 -translate-y-1/2 rounded-full bg-accent-fg shadow-[0_0_14px_3px_var(--brand-star-glow)] animate-node-pulse compact:block"
          />
          {/* 背后星轨弧线：轻微越出卡片，形成前后景深 */}
          <svg aria-hidden className="login-card-orbit overflow-visible" viewBox="0 0 576 640" preserveAspectRatio="none">
            <ellipse cx="288" cy="320" rx="280" ry="250" transform="rotate(-18 288 320)" fill="none" stroke="var(--login-orbit)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <ellipse cx="288" cy="320" rx="236" ry="214" transform="rotate(-18 288 320)" fill="none" stroke="var(--login-orbit)" strokeOpacity="0.5" strokeDasharray="2 8" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </svg>

          <div
            data-surface="login-card"
            data-login-step={step}
            data-panel-tone="glass" className="login-card material-rim material-rim-flagship relative overflow-hidden rounded-2xl border-transparent p-6 narrow:p-9"
          >
            <div aria-hidden className="horizon-glow" />
            <div className="mb-5 flex items-center justify-between gap-3 narrow:mb-6">
              <span className="inline-flex items-center gap-2.5">
                <BrandMark size={24} />
                <BrandWordmark size={13} label="AirCreach" />
              </span>
              <span className="material-rim-subtle rounded-full bg-inset/70 px-2.5 py-0.5 font-mono text-2xs tracking-caps text-fg-tertiary uppercase">
                {t("app.console")}
              </span>
            </div>

            {/* 阶梯进度发丝指示条（凭证 -> 两步验证） */}
            <div aria-hidden className="mb-6 flex items-center gap-1.5">
              <span className="h-[2px] flex-1 rounded-full bg-accent transition-opacity duration-normal" />
              <span
                className={
                  step === "code"
                    ? "h-[2px] flex-1 rounded-full bg-accent transition-opacity duration-normal"
                    : "h-[2px] flex-1 rounded-full bg-line-subtle transition-opacity duration-normal"
                }
              />
            </div>

              {step === "credentials" ? (
                <m.div
                  key="credentials"
                  initial={reduced ? false : { opacity: 0.01, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={stepMotion.transition}
                >
                  <h2 className="type-headline">{t("login.heading")}</h2>
                  {host ? <p className="mt-1.5 font-mono text-xs text-fg-tertiary compact:hidden">{t("login.host", { host })}</p> : null}

                  <form className="mt-7 flex flex-col gap-4" onSubmit={submit} noValidate aria-label={t("login.title")}>
                    <TextField
                      ref={accountRef}
                      label={t("login.account")}
                      name="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      autoFocus
                      value={account}
                      onChange={(e) => setAccount(e.target.value)}
                      leading={<UserRound aria-hidden className="size-4" />}
                      error={missing.account ? t("login.required", { field: t("login.account") }) : undefined}
                      disabled={busy}
                    />
                    <TextField
                      ref={passwordRef}
                      label={t("login.password")}
                      name="password"
                      type={reveal ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      leading={<KeyRound aria-hidden className="size-4" />}
                      trailing={
                        <button
                          type="button"
                          onClick={() => setReveal(!reveal)}
                          aria-label={reveal ? t("login.hidePassword") : t("login.showPassword")}
                          aria-pressed={reveal}
                          className="inline-flex size-6 items-center justify-center rounded-sm hover:text-fg"
                        >
                          {reveal ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                        </button>
                      }
                      error={missing.password ? t("login.required", { field: t("login.password") }) : undefined}
                      disabled={busy}
                    />

                    {failure ? (
                      <div role="alert" className="rounded-md border border-state-danger/40 bg-state-danger-soft px-3 py-2.5 text-sm text-fg">
                        <p>{failure.text}</p>
                        {failure.requestId ? <p className="mt-1 font-mono text-xs text-fg-tertiary">{t("error.requestId", { id: failure.requestId })}</p> : null}
                      </div>
                    ) : null}

                    <Button type="submit" variant="primary" size="lg" loading={busy} className="mt-2 w-full">
                      {t("login.submit")}
                    </Button>

                    <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-fg-tertiary">
                      {t("login.refusedHint")}
                      <button
                        type="button"
                        onClick={toCode}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-sm font-medium text-accent-fg transition-colors duration-fast hover:text-accent-fg-hover disabled:opacity-50"
                      >
                        <ShieldCheck aria-hidden className="size-3.5" />
                        {t("login.totp.use")}
                      </button>
                    </p>
                  </form>
                </m.div>
              ) : (
                <m.div
                  key="code"
                  initial={reduced ? false : { opacity: 0.01, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={stepMotion.transition}
                >
                  <button
                    type="button"
                    onClick={() => setStep("credentials")}
                    disabled={busy}
                    className="-ml-1 mb-5 inline-flex items-center gap-1.5 rounded-sm px-1 text-xs text-fg-tertiary transition-colors duration-fast hover:text-fg"
                  >
                    <ArrowLeft aria-hidden className="size-3.5" />
                    {t("login.totp.back")}
                  </button>
                  <span aria-hidden className="mb-4 grid size-11 place-items-center rounded-lg bg-accent-soft text-accent-fg">
                    <ShieldCheck className="size-5" />
                  </span>
                  <h2 className="type-headline">{t("login.totp.heading")}</h2>
                  <p className="mt-2 text-sm text-fg-secondary">{t("login.totp.lead", { account: account.trim() })}</p>
                  <form className="mt-6 flex flex-col gap-4" onSubmit={submitCode} noValidate aria-label={t("login.totp.heading")}>
                    <OtpField
                      label={t("login.totp")}
                      value={totp}
                      onChange={setTotp}
                      onComplete={(code) => void signIn(account.trim(), code)}
                      description={t("login.totpHint")}
                      disabled={busy}
                      autoFocus
                    />
                    {failure ? (
                      <div role="alert" className="rounded-md border border-state-danger/40 bg-state-danger-soft px-3 py-2.5 text-sm text-fg">
                        <p>{failure.text}</p>
                        {failure.requestId ? <p className="mt-1 font-mono text-xs text-fg-tertiary">{t("error.requestId", { id: failure.requestId })}</p> : null}
                      </div>
                    ) : null}
                    <Button type="submit" variant="primary" size="lg" loading={busy} disabled={totp.length !== 6} className="mt-2 w-full">
                      {t("login.totp.verify")}
                    </Button>
                  </form>
                </m.div>
              )}

            <p className="mt-6 text-xs leading-relaxed text-fg-tertiary">{t("login.footnote")}</p>
          </div>
        </div>
      </main>
    </div>
  );
}

function describeFailure(err: unknown, t: (k: MessageKey, v?: Record<string, string | number>) => string, text: (value: { key: string; args?: Record<string, string> }) => string): Failure {
  if (err instanceof ControlError) {
    if (err.offline) return { text: t("login.offline"), requestId: null };
    if (err.status === 403) return { text: t("login.refused"), requestId: err.requestId };
    return { text: t("login.failed", { message: errorDetail(err, text) }), requestId: err.requestId };
  }
  return { text: t("login.failed", { message: err instanceof Error ? err.message : String(err) }), requestId: null };
}
