import type {
  EscapeHatchChannel,
  EscapeHatchLease,
  MaterialBackend,
  MaterialBackendContext,
  MaterialBackendId,
} from "./types";

function applyInlineScopePatch(
  target: HTMLElement,
  owner: string,
  vars: Readonly<Record<string, string>>,
): () => void {
  const entries = Object.entries(vars);
  const previous = new Map<string, string>();

  for (const [name, value] of entries) {
    previous.set(name, target.style.getPropertyValue(name));
    target.style.setProperty(name, value);
  }
  const prevOwner = target.dataset.materialPatchOwner;
  target.dataset.materialPatchOwner = owner;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const [name, prevVal] of previous.entries()) {
      if (prevVal) {
        target.style.setProperty(name, prevVal);
      } else {
        target.style.removeProperty(name);
      }
    }
    if (target.dataset.materialPatchOwner === owner) {
      if (prevOwner !== undefined) {
        target.dataset.materialPatchOwner = prevOwner;
      } else {
        delete target.dataset.materialPatchOwner;
      }
    }
  };
}

/** 默认零 JS 解析的 CSS 材质后端：全量走 CSS 分层与语义令牌。 */
export const cssMaterialBackend: MaterialBackend = {
  id: "css",
  canActivate: () => true,
  mount(root) {
    root.dataset.materialBackend = "css";
  },
  unmount(root) {
    if (root.dataset.materialBackend === "css") {
      delete root.dataset.materialBackend;
    }
  },
  applyThemeVars(root, vars) {
    for (const [name, value] of Object.entries(vars)) {
      root.style.setProperty(name, value);
    }
  },
  applyScopePatch(target, owner, vars) {
    return applyInlineScopePatch(target, owner, vars);
  },
};

/** 按需懒挂载的 SVG 折射材质后端：仅在 refractive 模式且 Tier 2 无减弱透明时可激活。 */
export const svgRefractMaterialBackend: MaterialBackend = {
  id: "svg-refract",
  canActivate(ctx) {
    return ctx.surfaceMode === "refractive" && ctx.materialTier >= 2 && !ctx.reducedTransparency;
  },
  mount(root) {
    root.dataset.materialBackend = "svg-refract";
  },
  unmount(root) {
    if (root.dataset.materialBackend === "svg-refract") {
      delete root.dataset.materialBackend;
    }
  },
  applyThemeVars(root, vars) {
    for (const [name, value] of Object.entries(vars)) {
      root.style.setProperty(name, value);
    }
  },
  applyScopePatch(target, owner, vars) {
    return applyInlineScopePatch(target, owner, vars);
  },
};

/**
 * 材质后端策略注册表：
 * - 严格遵守原子切换顺序：先校验 next.canActivate() → 再 await next.mount() 成功 → 最后才卸载 prev.unmount()；
 * - 若 next 不可激活或 mount() 抛错，旧后端保持完整活跃，绝不出现“旧已卸、新未起”的真空态；
 * - 统一登记 6 支正交逃生口租约，保证 owner 可追踪且释放对称幂等。
 */
export class MaterialBackendRegistry {
  private readonly backends = new Map<MaterialBackendId, MaterialBackend>();
  private readonly leases = new Set<EscapeHatchLease>();
  private active: MaterialBackend | null = null;
  private activeRoot: HTMLElement | null = null;
  private switchSeq = 0;

  constructor(initialBackends: readonly MaterialBackend[] = [cssMaterialBackend, svgRefractMaterialBackend]) {
    for (const backend of initialBackends) {
      this.backends.set(backend.id, backend);
    }
  }

  register(backend: MaterialBackend): void {
    this.backends.set(backend.id, backend);
  }

  getActive(): MaterialBackend | null {
    return this.active;
  }

  getActiveLeases(): readonly EscapeHatchLease[] {
    return [...this.leases];
  }

  /** 同步激活材质后端（供 ThemeTransitionOrchestrator.commit 阶段原子写入，避免 useLayoutEffect 异步二次写入）。 */
  activateSync(
    id: MaterialBackendId,
    root: HTMLElement,
    ctx: MaterialBackendContext,
  ): boolean {
    const next = this.backends.get(id);
    if (!next || !next.canActivate(ctx)) return false;

    const prev = this.active;
    const prevRoot = this.activeRoot;
    this.switchSeq += 1;
    try {
      const res = next.mount(root, ctx);
      if (res && typeof (res as Promise<void>).then === "function") {
        void (res as Promise<void>).catch(() => undefined);
      }
    } catch {
      return false;
    }

    if (prev && prev !== next && prevRoot) {
      prev.unmount(prevRoot);
    }
    this.active = next;
    this.activeRoot = root;
    return true;
  }

  async activate(
    id: MaterialBackendId,
    root: HTMLElement,
    ctx: MaterialBackendContext,
  ): Promise<boolean> {
    const next = this.backends.get(id);
    if (!next || !next.canActivate(ctx)) return false;

    const prev = this.active;
    const prevRoot = this.activeRoot;
    if (prev === next && prevRoot === root) {
      await next.mount(root, ctx);
      return true;
    }

    const seq = ++this.switchSeq;
    try {
      // 原子切换顺序：先确保新后端挂载成功，再卸载旧后端
      await next.mount(root, ctx);
    } catch {
      return false;
    }

    // 并发切换竞态保护：若挂载期间已有更新的切换生效，立即对称卸载本次过期后端
    if (seq !== this.switchSeq) {
      next.unmount(root);
      return false;
    }

    if (prev && prev !== next && prevRoot) {
      prev.unmount(prevRoot);
    }
    this.active = next;
    this.activeRoot = root;
    return true;
  }

  acquireEscapeHatch(
    channel: EscapeHatchChannel,
    owner: string,
    cleanup: () => void,
  ): EscapeHatchLease {
    let released = false;
    const lease: EscapeHatchLease = {
      channel,
      owner,
      release: () => {
        if (released) return;
        released = true;
        this.leases.delete(lease);
        cleanup();
      },
    };
    this.leases.add(lease);
    return lease;
  }

  releaseAllEscapeHatches(): void {
    for (const lease of [...this.leases]) {
      lease.release();
    }
  }
}

export const defaultMaterialBackendRegistry = new MaterialBackendRegistry();
