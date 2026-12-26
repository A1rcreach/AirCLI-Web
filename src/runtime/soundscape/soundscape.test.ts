import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playCue, readSoundscapePreset, resetSoundscapeEngine, SOUND_CUES } from "./engine";
import { readSoundscapeEnabled, resetSoundscapePreference, setSoundscapeEnabled, SOUNDSCAPE_STORAGE_KEY, subscribeSoundscape } from "./preference";
import { cueForTarget, installSoundscape } from "./delegate";

class FakeParam {
  setValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}
class FakeContext {
  static instances = 0;
  state: AudioContextState = "running";
  currentTime = 0;
  destination = {};
  oscillators: { type: string; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  constructor() {
    FakeContext.instances += 1;
  }
  createGain() {
    return { gain: new FakeParam(), connect: vi.fn(), disconnect: vi.fn() };
  }
  createOscillator() {
    const osc = { type: "sine", frequency: new FakeParam(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null };
    this.oscillators.push(osc);
    return osc;
  }
  resume = vi.fn(() => Promise.resolve());
}

const g = globalThis as unknown as { AudioContext?: unknown };
const original = g.AudioContext;

beforeEach(() => {
  resetSoundscapeEngine();
  resetSoundscapePreference();
  localStorage.clear();
  FakeContext.instances = 0;
  g.AudioContext = FakeContext;
});

afterEach(() => {
  g.AudioContext = original;
  vi.restoreAllMocks();
});

describe("声景引擎", () => {
  it("8 种提示音都能用振荡器合成，不依赖任何音频文件", () => {
    let t = 0;
    for (const cue of SOUND_CUES) {
      t += 1000;
      expect(playCue(cue, t)).toBe(true);
    }
    expect(SOUND_CUES).toHaveLength(8);
    expect(FakeContext.instances).toBe(1);
  });

  it("支持 glass 晶体泛音预设与 muted 静默预设", () => {
    document.documentElement.dataset.soundscapePreset = "glass";
    expect(readSoundscapePreset()).toBe("glass");
    const created: FakeContext[] = [];
    g.AudioContext = class extends FakeContext {
      constructor() {
        super();
        created.push(this);
      }
    };
    expect(playCue("tap", 200_000)).toBe(true);
    expect(created[0]?.oscillators).toHaveLength(2);
    expect(playCue("success", 201_000, "muted")).toBe(false);
    document.documentElement.dataset.soundscapePreset = "studio";
  });

  it("连点与同一提示音被节流，避免刺耳", () => {
    expect(playCue("tap", 10_000)).toBe(true);
    expect(playCue("tap", 10_020)).toBe(false);
    expect(playCue("toggle", 10_030)).toBe(false);
    expect(playCue("toggle", 10_200)).toBe(true);
  });

  it("没有 AudioContext（jsdom）时静默降级，不抛异常", () => {
    delete g.AudioContext;
    expect(() => playCue("success", 50_000)).not.toThrow();
    expect(playCue("success", 60_000)).toBe(false);
  });

  it("AudioContext 构造抛错或合成抛错时静默降级", () => {
    g.AudioContext = function ThrowingAudioContext() {
      throw new Error("blocked");
    };
    expect(playCue("open", 70_000)).toBe(false);
    resetSoundscapeEngine();
    g.AudioContext = class extends FakeContext {
      override createOscillator(): never {
        throw new Error("boom");
      }
    };
    expect(() => playCue("close", 80_000)).not.toThrow();
    expect(playCue("close", 90_000)).toBe(false);
  });

  it("被自动播放策略挂起时尝试恢复，恢复被拒绝也不产生未处理异常", async () => {
    const reject = vi.fn(() => Promise.reject(new Error("NotAllowedError")));
    g.AudioContext = class extends FakeContext {
      override state: AudioContextState = "suspended";
      override resume = reject;
    };
    expect(() => playCue("tap", 100_000)).not.toThrow();
    await Promise.resolve();
    expect(reject).toHaveBeenCalled();
  });
});

describe("声景偏好（本机 localStorage）", () => {
  it("默认静音；开启后持久化，并可被订阅者感知", () => {
    expect(readSoundscapeEnabled()).toBe(false);
    const listener = vi.fn();
    const off = subscribeSoundscape(listener);
    setSoundscapeEnabled(true);
    expect(localStorage.getItem(SOUNDSCAPE_STORAGE_KEY)).toBe("on");
    expect(readSoundscapeEnabled()).toBe(true);
    expect(listener).toHaveBeenCalled();
    setSoundscapeEnabled(false);
    expect(localStorage.getItem(SOUNDSCAPE_STORAGE_KEY)).toBe("off");
    off();
  });

  it("localStorage 写入失败时退化为内存态且不抛错", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceeded");
    });
    expect(() => setSoundscapeEnabled(true)).not.toThrow();
    expect(readSoundscapeEnabled()).toBe(true);
  });
});

describe("全局交互声景委托", () => {
  it("按语义推断提示音：开关 toggle、导航链接 switch、普通按钮 tap、标注优先", () => {
    document.body.innerHTML = `
      <button id="sw" role="switch" aria-checked="false"><span id="thumb"></span></button>
      <nav data-surface="chrome" data-part="sidebar"><a id="nav" href="/governance/enroll">节点</a></nav>
      <button id="btn">保存</button>
      <button id="marked" data-sound="open">面板</button>
      <button id="mute" data-sound="off">试听</button>
      <button id="dis" disabled>禁用</button>`;
    expect(cueForTarget(document.getElementById("thumb"))).toBe("toggle");
    expect(cueForTarget(document.getElementById("nav"))).toBe("switch");
    expect(cueForTarget(document.getElementById("btn"))).toBe("tap");
    expect(cueForTarget(document.getElementById("marked"))).toBe("open");
    expect(cueForTarget(document.getElementById("mute"))).toBeNull();
    expect(cueForTarget(document.getElementById("dis"))).toBeNull();
    expect(cueForTarget(document.body)).toBeNull();
  });

  it("静音时点击不出声；开启后点击出声；Inspector 开合触发 open / close", async () => {
    document.body.innerHTML = `<div data-app-shell data-inspector="closed"></div><button id="btn">保存</button>`;
    const created: FakeContext[] = [];
    g.AudioContext = class extends FakeContext {
      constructor() {
        super();
        created.push(this);
      }
    };
    const uninstall = installSoundscape();
    const btn = document.getElementById("btn") as HTMLButtonElement;
    btn.click();
    expect(created).toHaveLength(0);

    setSoundscapeEnabled(true);
    let clock = 1_000_000;
    vi.spyOn(performance, "now").mockImplementation(() => (clock += 1000));
    btn.click();
    expect(created).toHaveLength(1);
    expect(created[0]?.oscillators).toHaveLength(1);

    const shell = document.querySelector("[data-app-shell]") as HTMLElement;
    shell.setAttribute("data-inspector", "docked");
    await new Promise((r) => setTimeout(r, 0));
    expect(created[0]?.oscillators).toHaveLength(2);
    shell.setAttribute("data-inspector", "closed");
    await new Promise((r) => setTimeout(r, 0));
    expect(created[0]?.oscillators).toHaveLength(3);
    uninstall();
    document.body.innerHTML = "";
  });

  it("默认静音态零 MutationObserver 与零 click 监听，开关切换对称挂载/卸载", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const observeSpy = vi.spyOn(MutationObserver.prototype, "observe");
    const disconnectSpy = vi.spyOn(MutationObserver.prototype, "disconnect");

    const uninstall = installSoundscape();
    expect(addSpy).not.toHaveBeenCalledWith("click", expect.any(Function), true);
    expect(observeSpy).not.toHaveBeenCalled();

    setSoundscapeEnabled(true);
    expect(addSpy).toHaveBeenCalledWith("click", expect.any(Function), true);
    expect(observeSpy).toHaveBeenCalledTimes(1);

    setSoundscapeEnabled(false);
    expect(removeSpy).toHaveBeenCalledWith("click", expect.any(Function), true);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    uninstall();
  });
});
