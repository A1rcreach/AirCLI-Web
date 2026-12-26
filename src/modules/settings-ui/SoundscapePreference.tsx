import { Volume2, VolumeX } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Switch } from "../../components/base/Switch";
import { Button } from "../../components/base/Button";
import { useSoundscape } from "../../primitive/soundscape";

/**
 * 声景交互反馈开关：本机偏好，只保存在当前浏览器（localStorage），不写入后端设置。
 * 放在“确认与交互”类别末尾；“试听”不受静音限制，方便先听再决定是否开启。
 */
export function SoundscapePreference() {
  const { t } = useI18n();
  const { enabled, setEnabled, preview } = useSoundscape();
  return (
    <section aria-labelledby="soundscape-heading" data-local-pref="soundscape" className="mt-8">
      <p id="soundscape-heading" className="type-label mb-2 text-fg-secondary">{t("settings.local.title")}</p>
      <div className="flex flex-col gap-3 rounded-xl border border-line-subtle bg-surface/90 px-5 py-4 shadow-highlight">
        <Switch
          label={t("settings.soundscape.title")}
          description={t("settings.soundscape.help")}
          checked={enabled}
          onCheckedChange={setEnabled}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={enabled ? <Volume2 aria-hidden className="size-3.5" /> : <VolumeX aria-hidden className="size-3.5" />} data-sound="off" onClick={() => preview("toggle")}>
            {t("settings.soundscape.preview")}
          </Button>
          <span className="text-xs text-fg-tertiary">{t("settings.local.note")}</span>
        </div>
      </div>
    </section>
  );
}
