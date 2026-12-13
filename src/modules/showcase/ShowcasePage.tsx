import { useSettingValue } from "../../settings";
import { useState, type ReactNode } from "react";
import { Save, Trash2, Plus, ShieldAlert, Server, Search } from "lucide-react";
import mark from "../../assets/brand/mark.svg";
import { useI18n } from "../../i18n/i18n-context";
import { useTheme } from "../../theme/theme-context";
import { THEMES } from "../../theme/theme";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { HoldToConfirmButton } from "../../components/base/HoldToConfirmButton";
import { ConfirmButton } from "../../components/base/ConfirmButton";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { Switch } from "../../components/base/Switch";
import { Card, CardBody, CardFooter, CardHeader } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { Tooltip } from "../../components/base/Tooltip";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "../../components/base/Dialog";
import { useToast } from "../../components/base/toast-context";
import { Skeleton } from "../../components/base/Skeleton";
import { Kbd } from "../../components/base/Kbd";
import { ActionButton } from "../../components/composite/ActionButton";

const scales = ["contrail", "dawn", "neutral"] as const;
const steps: Record<(typeof scales)[number], string[]> = {
  contrail: ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"],
  dawn: ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"],
  neutral: ["0", "25", "50", "75", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"],
};

const semantic = [
  ["page", "--color-bg-page"], ["surface", "--color-bg-surface"], ["raised", "--color-bg-raised"], ["overlay", "--color-bg-overlay"],
  ["accent", "--color-accent-solid"], ["accent-text", "--color-accent-text"], ["success", "--color-success"], ["warning", "--color-warning"],
  ["danger", "--color-danger"], ["info", "--color-info"], ["focus", "--color-focus"], ["decor-warm", "--color-decor-warm"],
] as const;

const typeRoles = [
  ["type-display", "Display · 44/1.2 Sora 600", "一道光，稳稳地抵达"],
  ["type-headline", "Headline · 24 Sora 600", "服务与网关"],
  ["type-title", "Title · 16 Sora 600", "airctl-gateway.service"],
  ["type-body", "Body · 14/1.55 IBM Plex Sans", "守护进程只管机器侧，业务数据都在 CTL 服务。The daemon owns the machine side."],
  ["type-label", "Label · 13 Plex 500", "开机启用"],
  ["type-caption", "Caption · 12 Plex", "3 分钟前由 zhu 通过网页修改"],
  ["type-overline", "Overline · 11 caps", "Security"],
  ["type-code", "Code · 13 JetBrains Mono", "airctl service restart nginx --yes  # 0O 1lI"],
  ["type-metric", "Metric · 32 Sora tabular", "99.982%"],
] as const;

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-12">
      <div className="mb-4 flex items-baseline gap-3">
        <h2 id={id} className="type-title text-fg">{title}</h2>
        {hint ? <p className="text-xs text-fg-tertiary">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** 设计样张：token 与基础组件的自查页面。只用于开发自查，正式版本可从导航隐藏。 */
export function ShowcasePage() {
  const holdMs = useSettingValue("ui.confirm_hold_ms", 1200);
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const notify = useToast();
  const [autostart, setAutostart] = useState(true);
  const [restartOnUninstall, setRestartOnUninstall] = useState(false);

  return (
    <PageScaffold
      hero
      eyebrow="AirCreach Design System · Phase 1"
      title={<span>航迹 <span className="text-brand-gradient">Contrail</span></span>}
      description="设计 token、字体层级、材质与基础组件的样张。切换主题检查深色、浅色与玻璃三套变量。"
      regionLabel={t("module.showcase")}
      actions={
        <div role="radiogroup" aria-label={t("shell.theme")} className="flex rounded-md border border-line-subtle bg-surface p-0.5">
          {THEMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={theme === name}
              onClick={() => setTheme(name)}
              className="h-7 rounded-sm px-3 text-xs text-fg-tertiary transition-colors duration-fast aria-checked:bg-raised aria-checked:text-fg aria-checked:shadow-highlight"
            >
              {t(`shell.theme.${name}`)}
            </button>
          ))}
        </div>
      }
    >
      <Section id="brand" title="品牌" hint="航迹标 + 小写字标；品牌渐变一屏最多出现一次">
        <div className="grid gap-4 compact:grid-cols-[1.2fr_1fr]">
          <Card className="contour overflow-hidden">
            <CardBody className="flex items-center gap-5 py-8">
              <img src={mark} alt="" width={64} height={64} className="drop-shadow-[0_0_24px_var(--color-accent-glow)]" />
              <div>
                <p className="font-display text-4xl font-semibold tracking-wordmark text-fg">aircreach</p>
                <p className="mt-1 font-mono text-sm text-fg-tertiary">airctl · control plane</p>
                <div className="trail-line mt-4 w-48" />
              </div>
            </CardBody>
          </Card>
          <div className="grid grid-cols-3 gap-3">
            {[["航迹青", "#3dd6e6", "--brand-contrail"], ["深青", "#0a7584", "--brand-contrail-deep"], ["暖桃", "#ffc9a8", "--brand-dawn"]].map(([name, hex, v]) => (
              <div key={v} className="flex flex-col overflow-hidden rounded-lg border border-line-subtle bg-surface">
                <div className="h-20" style={{ background: `var(${v})` }} />
                <div className="p-2.5">
                  <p className="type-label text-fg">{name}</p>
                  <p className="font-mono text-[11px] text-fg-tertiary">{hex}</p>
                </div>
              </div>
            ))}
            <div className="col-span-3 h-10 rounded-lg" style={{ background: "var(--brand-gradient)" }} />
          </div>
        </div>
      </Section>

      <Section id="palette" title="色阶" hint="OKLCH 推导，锚点是品牌原值；组件不直接用色阶，只用语义色">
        <div className="flex flex-col gap-3">
          {scales.map((scale) => (
            <div key={scale} className="flex items-center gap-3">
              <span className="w-16 font-mono text-xs text-fg-tertiary">{scale}</span>
              <div className="flex flex-1 overflow-hidden rounded-md border border-line-subtle">
                {steps[scale].map((step) => (
                  <Tooltip key={step} content={`--palette-${scale}-${step}`}>
                    <div tabIndex={0} aria-label={`${scale} ${step}`} className="h-10 flex-1 transition-transform duration-fast ease-out hover:z-10 hover:scale-y-110" style={{ background: `var(--palette-${scale}-${step})` }} />
                  </Tooltip>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="semantic" title="语义色" hint="随主题换值；状态色总配文字，不只靠颜色">
        <div className="grid grid-cols-2 gap-3 narrow:grid-cols-4 compact:grid-cols-6">
          {semantic.map(([name, v]) => (
            <div key={v} className="rounded-lg border border-line-subtle bg-surface p-2">
              <div className="h-12 rounded-md border border-line-subtle" style={{ background: `var(${v})` }} />
              <p className="mt-2 type-label text-fg">{name}</p>
              <p className="truncate font-mono text-[10.5px] text-fg-tertiary">{v}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section id="type" title="字体层级" hint="Sora 标题 · IBM Plex Sans 正文 · JetBrains Mono 代码，中文回退系统黑体">
        <Card>
          <CardBody className="flex flex-col divide-y divide-line-subtle py-0">
            {typeRoles.map(([cls, meta, sample]) => (
              <div key={cls} className="grid grid-cols-1 items-baseline gap-1 py-3 compact:grid-cols-[200px_1fr]">
                <span className="font-mono text-[11px] text-fg-tertiary">{meta}</span>
                <span className={`${cls} text-fg`}>{sample}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </Section>

      <Section id="elevation" title="层级、圆角与动效" hint="深色靠明度分层；悬停卡片看缓动">
        <div className="grid grid-cols-2 gap-4 compact:grid-cols-4">
          {[["surface", "bg-surface", "shadow-highlight"], ["raised", "bg-raised", "shadow-raised"], ["overlay", "bg-overlay", "shadow-floating"], ["glass", "material-glass", "shadow-overlay"]].map(([n, bg, sh]) => (
            <div key={n} className={`${bg} ${sh} flex h-28 flex-col justify-between rounded-lg border border-line-subtle p-3 transition-transform duration-slow ease-spring hover:-translate-y-1`}>
              <span className="type-label text-fg">{n}</span>
              <span className="font-mono text-[11px] text-fg-tertiary">radius-lg · 12px</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-6 text-xs text-fg-tertiary">
          {["instant 80ms", "fast 120ms", "normal 200ms", "slow 320ms", "hold 1200ms"].map((d) => (
            <span key={d} className="font-mono">{d}</span>
          ))}
          <span className="font-mono">ease-out cubic-bezier(.23,1,.32,1)</span>
        </div>
      </Section>

      <Section id="buttons" title="按钮与确认" hint="高危 = 按住确认；普通写 = 点击 + 确认气泡；仅网页，CLI 统一 Y/N">
        <Card>
          <CardBody className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" icon={<Plus aria-hidden className="size-4" />}>新建站点</Button>
              <Button>次要操作</Button>
              <Button variant="ghost">幽灵按钮</Button>
              <Button variant="danger" icon={<Trash2 aria-hidden className="size-4" />}>删除</Button>
              <Button variant="primary" loading>保存中</Button>
              <Button size="sm">小号</Button>
              <Button size="lg" variant="primary">大号</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ConfirmButton question="保存站点 docs？" detail="只写入 CTL 服务；执行 gateway.apply 后才加载到网关。" icon={<Save aria-hidden className="size-4" />} onConfirm={() => notify({ title: "站点已保存", description: "docs · 待应用到网关", tone: "success" })}>
                保存站点
              </ConfirmButton>
              <HoldToConfirmButton holdMs={holdMs} icon={<ShieldAlert aria-hidden className="size-4" />} onConfirm={() => notify({ title: "证书已吊销", description: "link-ca / client-07", tone: "danger" })}>
                按住吊销证书
              </HoldToConfirmButton>
              <Button unavailableReason="需要权限 policy.role.edit。你当前的角色（User + 运维）都没有这项权限。">编辑角色</Button>
              <ActionButton action={{ permission: "policy.role.edit", write: true, targetLocked: true }} confirm="confirm" onRun={() => undefined}>修改 admin</ActionButton>
              <ActionButton action={{ permission: "service.restart", write: true }} confirm="confirm" question="重启 nginx.service？" onRun={() => notify({ title: "已重启 nginx.service", tone: "success" })}>
                重启 nginx（有权限）
              </ActionButton>
            </div>
          </CardBody>
        </Card>
      </Section>

      <Section id="forms" title="表单" hint="标签、说明、错误三段对齐；等宽用于 unit、路径">
        <div className="grid gap-4 compact:grid-cols-2">
          <Card>
            <CardHeader title="网关设置" description="gateway.unit 与站点" />
            <CardBody className="flex flex-col gap-4">
              <TextField label="网关 unit" defaultValue="airctl-gateway.service" mono description="供应者进程的 unit，写在 CTL 服务配置里（gateway.unit）" leading={<Server aria-hidden className="size-3.5" />} />
              <TextField label="站点域名" placeholder="console.example.com" error="域名已被站点 docs 使用" />
              <TextField label="搜索" placeholder="按名称过滤" optional leading={<Search aria-hidden className="size-3.5" />} trailing={<Kbd>/</Kbd>} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="服务" description="选择框与开关" actions={<Badge tone="success" dot live>运行中</Badge>} />
            <CardBody className="flex flex-col gap-4">
              <Select label="OIDC 签名算法" defaultValue="eddsa" options={[{ value: "eddsa", label: "EdDSA (Ed25519)" }, { value: "es256", label: "ES256" }, { value: "rs256", label: "RS256" }]} description="三种都会出现在 JWKS 里" />
              <Switch label="开机启用" description="WantedBy=multi-user.target" checked={autostart} onCheckedChange={setAutostart} />
              <Switch label="卸载时按厂商配置重启一次" description="不勾选则只删 drop-in，下次重启生效" checked={restartOnUninstall} onCheckedChange={setRestartOnUninstall} />
              <Switch label="只读模式（web.read_only）" description="只对网页生效" disabled />
            </CardBody>
            <CardFooter>
              <Button size="sm" variant="ghost">取消</Button>
              <Button size="sm" variant="primary">保存</Button>
            </CardFooter>
          </Card>
        </div>
      </Section>

      <Section id="feedback" title="徽标、提示、对话框、Toast、骨架屏">
        <div className="grid gap-4 compact:grid-cols-2">
          <Card>
            <CardBody className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                <Badge>neutral</Badge>
                <Badge tone="accent">admin · 锁定</Badge>
                <Badge tone="success" dot live>active</Badge>
                <Badge tone="warning" dot>证书 12 天后到期</Badge>
                <Badge tone="danger" dot>failed</Badge>
                <Badge tone="info">member@v3</Badge>
                <Badge mono>7b9b1f5</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Tooltip content="提示只放补充信息">
                  <Button size="sm">悬停看提示</Button>
                </Tooltip>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button size="sm">打开对话框</Button>
                  </DialogTrigger>
                  <DialogContent
                    title="重置 User 默认角色"
                    description="发布一个与出厂版本 factory-v1 相同的新版本，旧版本保留，可回滚。"
                    footer={
                      <>
                        <DialogClose asChild>
                          <Button variant="ghost">取消</Button>
                        </DialogClose>
                        <Button variant="primary">查看差异</Button>
                      </>
                    }
                  >
                    <p>将移除 2 项权限、增加 0 项，影响 14 个账号。</p>
                  </DialogContent>
                </Dialog>
                <Button size="sm" onClick={() => notify({ title: "网关配置已应用", description: "generation 12 · 子进程运行中", tone: "info" })}>
                  弹出 Toast
                </Button>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3 w-2/5" />
                  <Skeleton className="h-3 w-3/5" />
                </div>
              </div>
              <Skeleton className="h-24 w-full" label="加载中" />
            </CardBody>
          </Card>
        </div>
      </Section>
    </PageScaffold>
  );
}
