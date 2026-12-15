import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, UserRound } from "lucide-react";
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
 * 后端对“账号不存在、密码错、验证码错、暂时锁定”给同一个拒绝（不泄露是哪一项），所以验证码框常显、选填。
 */
export function LoginPage({ redirect, onSignedIn }: LoginPageProps) {
  const { t } = useI18n();
  const session = useSession();
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = account.trim();
    const need = { account: !name, password: !password };
    setMissing(need);
    if (need.account) return accountRef.current?.focus();
    if (need.password) return passwordRef.current?.focus();
    setBusy(true);
    setFailure(null);
    try {
      await session.login({ account: name, password, ...(totp.trim() ? { totp: totp.trim() } : {}) });
      onSignedIn(safeRedirect(redirect));
    } catch (err) {
      setBusy(false);
      setFailure(describeFailure(err, t));
      if (err instanceof ControlError && err.status === 403) {
        setPassword("");
        setTotp("");
        setRefocus((n) => n + 1);
      }
    }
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
          <div className="material-glass relative overflow-hidden rounded-xl p-8 shadow-overlay">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,var(--brand-contrail),transparent)] opacity-60" />
            <div className="mb-7 flex items-center justify-between">
              <BrandMark variant="wordmark" size={22} label="AirCreach" />
              <span className="font-mono text-2xs tracking-wider text-fg-tertiary uppercase">{t("app.console")}</span>
            </div>
            <h2 className="type-headline">{t("login.heading")}</h2>
            {host ? <p className="mt-1.5 font-mono text-xs text-fg-tertiary compact:hidden">{t("login.host", { host })}</p> : null}
            <form className="mt-6 flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate aria-label={t("login.title")}>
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
              <TextField
                label={t("login.totp")}
                optional
                name="totp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                mono
                value={totp}
                onChange={(e) => setTotp(e.target.value.replace(/\s/g, ""))}
                leading={<ShieldCheck aria-hidden className="size-4" />}
                description={t("login.totpHint")}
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
            </form>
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
