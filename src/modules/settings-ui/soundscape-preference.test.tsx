import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { readSoundscapeEnabled, SOUNDSCAPE_STORAGE_KEY } from "../../primitive/soundscape";
import { resetSoundscapePreference } from "../../primitive/soundscape/preference";

beforeEach(() => {
  localStorage.clear();
  resetSoundscapePreference();
});

describe("设置页：声景交互反馈（本机偏好）", () => {
  it("“确认与交互”里有开关与试听；开关只写 localStorage，不向后端保存设置", async () => {
    await renderRoute("/account/settings/interaction");
    const toggle = await screen.findByRole("switch", { name: "声景交互反馈" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("button", { name: "试听" })).toBeInTheDocument();

    await userEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "true"));
    expect(localStorage.getItem(SOUNDSCAPE_STORAGE_KEY)).toBe("on");
    expect(readSoundscapeEnabled()).toBe(true);

    // 试听在 jsdom 无 AudioContext 时也安全
    await userEvent.click(screen.getByRole("button", { name: "试听" }));

    await userEvent.click(toggle);
    await waitFor(() => expect(localStorage.getItem(SOUNDSCAPE_STORAGE_KEY)).toBe("off"));
  });

  it("其他设置类别不显示声景开关", async () => {
    await renderRoute("/account/settings/appearance");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("switch", { name: "声景交互反馈" })).toBeNull();
  });
});
