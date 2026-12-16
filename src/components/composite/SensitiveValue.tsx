import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Button } from "../base/Button";
import { useI18n } from "../../i18n/i18n-context";

/** A value's display capability. Reveal is supplied by the owning feature so
 * authorization and auditing remain in that feature's server contract. */
export type SensitiveValueMode = "masked" | "partial" | "revealable" | "unavailable";

type StaticValueProps = {
  mode: Exclude<SensitiveValueMode, "revealable">;
  /** Safe server-projected text. Partial values must already be masked by the owning backend. */
  display: string;
};

type RevealableValueProps = {
  mode: "revealable";
  /** Safe server-projected masked text, never the original secret. */
  display: string;
  /** Calls the owning feature's authorized and audited read endpoint. */
  reveal: () => Promise<string>;
  /** Temporary reveal lifetime in milliseconds. Defaults to 15 seconds. */
  revealFor?: number;
};

export type SensitiveValueProps = StaticValueProps | RevealableValueProps;

/** Renders the feature-provided safe projection, with a time-limited reveal
 * affordance only when the feature has explicitly supplied an authorized read. */
export function SensitiveValue(props: SensitiveValueProps) {
  const { t } = useI18n();
  const { mode, display } = props;
  const reveal = mode === "revealable" ? props.reveal : undefined;
  const revealFor = mode === "revealable" ? Math.max(1000, Math.min(props.revealFor ?? 15_000, 30_000)) : 15_000;
  const [shown, setShown] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    if (shown === null) return;
    const timer = window.setTimeout(() => setShown(null), revealFor);
    const hideOnBlur = () => setShown(null);
    const hideOnBackground = () => {
      if (document.visibilityState !== "visible") setShown(null);
    };
    window.addEventListener("blur", hideOnBlur);
    document.addEventListener("visibilitychange", hideOnBackground);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("blur", hideOnBlur);
      document.removeEventListener("visibilitychange", hideOnBackground);
    };
  }, [shown, revealFor]);

  async function toggleReveal() {
    if (shown !== null) {
      generation.current += 1;
      setShown(null);
      return;
    }
    if (!reveal) return;
    const gen = ++generation.current;
    let discarded = false;
    const discard = () => {
      discarded = true;
    };
    const discardIfHidden = () => {
      if (document.visibilityState !== "visible") discard();
    };
    window.addEventListener("blur", discard);
    document.addEventListener("visibilitychange", discardIfHidden);
    setLoading(true);
    setFailed(false);
    try {
      const value = await reveal();
      if (gen !== generation.current || discarded || document.visibilityState !== "visible") return;
      setShown(value);
    } catch {
      if (gen === generation.current) setFailed(true);
    } finally {
      window.removeEventListener("blur", discard);
      document.removeEventListener("visibilitychange", discardIfHidden);
      if (gen === generation.current) setLoading(false);
    }
  }

  const canReveal = mode === "revealable";
  const text = shown ?? display;
  return (
    <span className="inline-flex min-w-0 items-center gap-2 align-middle">
      <span className="min-w-0 break-all font-mono text-xs" aria-live={shown ? "polite" : undefined} aria-label={mode === "masked" ? t("sensitive.masked") : undefined}>
        {mode === "unavailable" ? <span className="inline-flex items-center gap-1.5 text-fg-tertiary"><LockKeyhole aria-hidden className="size-3.5 shrink-0" />{display}</span> : text}
      </span>
      {mode === "partial" ? <span className="shrink-0 text-[11px] text-fg-tertiary">{t("sensitive.partiallyHidden")}</span> : null}
      {canReveal ? (
        <Button variant="ghost" size="sm" icon={shown ? <EyeOff aria-hidden className="size-3.5" /> : <Eye aria-hidden className="size-3.5" />} onClick={() => void toggleReveal()} aria-label={t(shown ? "sensitive.hide" : "sensitive.reveal")}>
          {loading ? t("common.loading") : t(shown ? "sensitive.hide" : "sensitive.reveal")}
        </Button>
      ) : null}
      {failed ? <span role="status" className="text-xs text-state-danger">{t("sensitive.revealFailed")}</span> : null}
      {shown !== null ? <span className="text-[11px] text-fg-tertiary">{t("sensitive.temporary")}</span> : null}
    </span>
  );
}
