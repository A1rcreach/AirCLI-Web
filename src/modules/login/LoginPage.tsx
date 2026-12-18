import { useEffect, useRef, useState, type FormEvent } from "react";
import * as m from "motion/react-m";
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { SPRING_STAGE } from "../../motion";
import { OtpField } from "../../components/base/OtpField";
import { BrandMark } from "../../brand/BrandMark";
import { Button } from "../../components/base/Button";
import { TextField } from "../../components/base/TextField";
import { ControlError } from "../../control";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { safeRedirect, useSession } from "../../session";
import { LoginBackdrop } from "./LoginBackdrop";
import { Trail } from "./Trail";

interface LoginPageProps {
  /** 登录前所在的站内地址（已校验）；缺省回概览 */
  redirect?: string;
  /** 登录成功后的跳转（路由装配传整页跳转：会话变了，所有按身份缓存的状态要重建） */
  onSignedIn: (href: string) => void;
}

type Failure = { text: string; requestId: string | null };

/**
 * 登录页（pages.md 第 1.1 节，外框之外）：左侧品牌标语，右侧玻璃登录框；背景是等高线与冷暖双光，
 * 一道航迹从左下划向登录框，终点节点亮在框的左缘。
 * 两步式：默认只有账号和密码；开了两步验证的账号从“使用两步验证码登录”进入第二步，第二步只有一排分段验证码格（自动聚焦、满 6 位自动提交、可返回）。
 * 后端对“账号不存在、密码错、验证码错、暂时锁定”给同一个拒绝（不泄露是哪一项、也不说账号是否开了两步验证），所以第二步由用户选择进入，而不是由后端触发；
 * 没开两步验证的账号全程看不到验证码框。
 */
export function LoginPage({ redirect, onSignedIn }: LoginPageProps) {
  const { t } = useI18n();
  const session = useSession();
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
  // 被拒后回到密码框：要等输入框解除禁用（重新渲染）之后才能聚焦
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (refocus) passwordRef.current?.focus();
  }, [refocus]);

  /** 校验账号和密码都填了；缺哪项就标出并聚焦 */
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
      setFailure(describeFailure(err, t));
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
  return (
    <div className="relative h-dvh overflow-hidden bg-page text-fg">
      <LoginBackdrop />
      <main className="relative z-10 mx-auto grid h-full w-full max-w-[1240px] grid-cols-1 items-center gap-12 overflow-y-auto px-6 py-10 compact:grid-cols-[minmax(0,1fr)_420px] compact:px-14">
        <section className="hidden max-w-xl animate-rise-in compact:block">
          <BrandMark variant="icon" size={56} />
          <p className="type-overline mt-8">{t("login.overline")}</p>
          <h1 className="type-brand mt-4 w-fit whitespace-pre-line text-brand-gradient">{t("login.tagline")}</h1>
          <p className="mt-5 max-w-lg text-md leading-relaxed text-fg-secondary">{t("login.lead")}</p>
          {host ? (
            <p className="mt-10 inline-flex items-center gap-2 rounded-full border border-line bg-surface/40 px-3 py-1 font-mono text-xs text-fg-tertiary">
              <span className="size-1.5 rounded-full bg-[var(--brand-contrail)] shadow-[0_0_8px_var(--brand-contrail)]" />
              {t("login.host", { host })}
            </p>
          ) : null}
        </section>

        <div className="relative mx-auto w-full max-w-[420px] animate-rise-in [animation-delay:120ms]">
          <span className="hidden compact:contents">
            <Trail />
          </span>
          {/* 航迹终点：登录框左缘中线上的节点 */}
          <span aria-hidden className="absolute top-1/2 -left-[3px] z-10 hidden size-1.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_2px_var(--brand-contrail)] animate-node-pulse compact:block" />
          {/* 登录框背后的一团品牌光晕，让焦点卡从背景里浮出来 */}
          <div aria-hidden className="pointer-events-none absolute -inset-10 -z-0 rounded-[48px] bg-[radial-gradient(60%_50%_at_50%_40%,var(--material-glow-color),transparent_70%)] blur-2xl" />
          <div className="material-glass relative overflow-hidden rounded-2xl p-6 shadow-overlay narrow:p-9">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,var(--brand-contrail),transparent)] opacity-60" />
            <div className="mb-7 flex items-center justify-between">
              <BrandMark variant="wordmark" size={22} label="AirCreach" />
              <span className="font-mono text-2xs tracking-wider text-fg-tertiary uppercase">{t("app.console")}</span>
            </div>
            {step === "credentials" ? (
              <m.div
                key="credentials"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={SPRING_STAGE}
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
                      <button type="button" onClick={() => setReveal(!reveal)} aria-label={reveal ? t("login.hidePassword") : t("login.showPassword")} aria-pressed={reveal} className="inline-flex size-6 items-center justify-center rounded-sm hover:text-fg">
                        {reveal ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                      </button>
                    }
                    error={missing.password ? t("login.required", { field: t("login.password") }) : undefined}
                    disabled={busy}
                  />
                  {failure ? (
                <div role="alert" className="rounded-md border border-state-danger/40 bg-state-danger/10 px-3 py-2.5 text-sm text-fg">
                  <p>{failure.text}</p>
                  {failure.requestId ? <p className="mt-1 font-mono text-xs text-fg-tertiary">{t("error.requestId", { id: failure.requestId })}</p> : null}
                </div>
              ) : null}
                  <Button type="submit" variant="primary" size="lg" loading={busy} className="mt-2 w-full">
                    {t("login.submit")}
                  </Button>
                  <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs text-fg-tertiary">
                    {t("login.refusedHint")}
                    <button type="button" onClick={toCode} disabled={busy} className="inline-flex items-center gap-1 rounded-sm font-medium text-accent-fg transition-colors duration-fast hover:text-accent-fg-hover disabled:opacity-50">
                      <ShieldCheck aria-hidden className="size-3.5" />
                      {t("login.totp.use")}
                    </button>
                  </p>
                </form>
                </m.div>
              ) : (
                <m.div
                  key="code"
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={SPRING_STAGE}
                >
                <button type="button" onClick={() => setStep("credentials")} disabled={busy} className="-ml-1 mb-5 inline-flex items-center gap-1.5 rounded-sm px-1 text-xs text-fg-tertiary transition-colors duration-fast hover:text-fg">
                  <ArrowLeft aria-hidden className="size-3.5" />
                  {t("login.totp.back")}
                </button>
                <span aria-hidden className="mb-4 grid size-11 place-items-center rounded-lg border border-accent/30 bg-accent-soft text-accent-fg shadow-[0_0_24px_-6px_var(--color-accent-glow)]">
                  <ShieldCheck className="size-5" />
                </span>
                <h2 className="type-headline">{t("login.totp.heading")}</h2>
                <p className="mt-2 text-sm text-fg-secondary">{t("login.totp.lead", { account: account.trim() })}</p>
                <form className="mt-6 flex flex-col gap-4" onSubmit={submitCode} noValidate aria-label={t("login.totp.heading")}>
                  <OtpField label={t("login.totp")} value={totp} onChange={setTotp} onComplete={(code) => void signIn(account.trim(), code)} description={t("login.totpHint")} disabled={busy} autoFocus />
                  {failure ? (
                <div role="alert" className="rounded-md border border-state-danger/40 bg-state-danger/10 px-3 py-2.5 text-sm text-fg">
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

function describeFailure(err: unknown, t: (k: MessageKey, v?: Record<string, string | number>) => string): Failure {
  if (err instanceof ControlError) {
    if (err.offline) return { text: t("login.offline"), requestId: null };
    if (err.status === 403) return { text: t("login.refused"), requestId: err.requestId };
    return { text: t("login.failed", { message: err.message }), requestId: err.requestId };
  }
  return { text: t("login.failed", { message: err instanceof Error ? err.message : String(err) }), requestId: null };
}
