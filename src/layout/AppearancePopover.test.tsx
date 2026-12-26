import { afterEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsProvider } from "../settings";
import { createTestSettingSource } from "../settings/testing";
import { MotionProvider } from "../motion/MotionProvider";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AppearanceEffects } from "../theme/AppearanceEffects";
import { I18nProvider } from "../i18n/I18nProvider";
import { TooltipProvider } from "../components/base/Tooltip";
import { resetAppearancePrefs } from "../primitive/appearance-prefs";
import { AppearancePopover } from "./AppearancePopover";

afterEach(() => {
  resetAppearancePrefs();
  delete document.documentElement.dataset.density;
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.theme;
});

function renderPopover(values: Record<string, string | number | boolean> = {}) {
  const source = createTestSettingSource({
    values: {
      "ui.theme": "dark",
      "ui.density": "comfortable",
      "ui.motion": "system",
      "ui.locale": "zh-CN",
      ...values,
    },
  });
  return render(
    <SettingsProvider source={source} hints={[]}>
      <MotionProvider>
        <ThemeProvider>
          <AppearanceEffects />
          <I18nProvider>
            <TooltipProvider delayDuration={0}>
              <AppearancePopover />
            </TooltipProvider>
          </I18nProvider>
        </ThemeProvider>
      </MotionProvider>
    </SettingsProvider>,
  );
}

describe("AppearancePopover 顶栏外观快速偏好弹层", () => {
  it("按钮以「外观」命名（不叫设置），支持点击展开与 Escape 关闭", async () => {
    const user = userEvent.setup();
    renderPopover();

    const trigger = await screen.findByRole("button", { name: "外观" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger.textContent).not.toContain("设置");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByRole("radiogroup", { name: "主题外观" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "暗色" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "浅色" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "液态玻璃" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "跟随系统" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
  });

  it("支持切换主题、界面密度（data-density）、动效偏好（data-motion）与语言", async () => {
    const user = userEvent.setup();
    renderPopover();

    await user.click(await screen.findByRole("button", { name: "外观" }));

    // 切换浅色主题
    await user.click(await screen.findByRole("radio", { name: "浅色" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("light"));

    // 切换跟随系统
    await user.click(screen.getByRole("radio", { name: "跟随系统" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "跟随系统" })).toHaveAttribute("aria-checked", "true"));

    // 切换紧凑密度
    await user.click(screen.getByRole("radio", { name: "紧凑" }));
    await waitFor(() => expect(document.documentElement.dataset.density).toBe("compact"));

    // 切换减弱动效
    await user.click(screen.getByRole("radio", { name: "减弱动效" }));
    await waitFor(() => expect(document.documentElement.dataset.motion).toBe("reduce"));

    // 交互微音效默认关闭，点击开启后同步生效
    const soundGroup = screen.getByRole("radiogroup", { name: "交互微音效" });
    expect(soundGroup.querySelector('[aria-checked="true"]')?.textContent).toBe("关闭");
    await user.click(screen.getByRole("radio", { name: "开启" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "开启" })).toHaveAttribute("aria-checked", "true"));
    await user.click(screen.getByRole("radio", { name: "关闭" }));

    // 切换英文语言
    await user.click(screen.getByRole("radio", { name: "English" }));
    await waitFor(() => expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument());
  });
});
