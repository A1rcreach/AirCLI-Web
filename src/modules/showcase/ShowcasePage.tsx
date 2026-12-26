import { useSettingValue } from "../../settings";
import { useId, useRef, useState, type ReactNode } from "react";
import { Save, Trash2, Plus, ShieldAlert, Server, Search } from "lucide-react";
import { BrandMark } from "../../brand/BrandMark";
import { useI18n } from "../../i18n/i18n-context";
import { useTheme } from "../../theme/theme-context";
import { extractOriginFromEvent } from "../../primitive/theme";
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
import { Drawer, type DrawerMode, type DrawerSide } from "../../components/base/Drawer";
import { InlineExpand } from "../../components/base/InlineExpand";
import { useToast } from "../../components/base/toast-context";
import { Skeleton } from "../../components/base/Skeleton";
import { Kbd } from "../../components/base/Kbd";
import { ActionButton } from "../../domain-ui/composite/ActionButton";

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
  ["type-title", "Title · 16 Sora 600", "airctl.service"],
  ["type-body", "Body · 14/1.55 IBM Plex Sans", "主机代理只管机器侧，业务数据都在控制服务。The host agent owns the machine side."],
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSide, setDrawerSide] = useState<DrawerSide>("right");
  const [drawerMode, setDrawerMode] = useState<DrawerMode>("modal");
  const [drawerNote, setDrawerNote] = useState("");
  const [inlineOpen, setInlineOpen] = useState(false);
  const [inlineName, setInlineName] = useState("");
  const inlineTriggerRef = useRef<HTMLButtonElement>(null);
  const inlinePanelId = useId();

  return (
    <PageScaffold
      hero
      eyebrow="AirCreach Design System · Phase 1"
      title={<span>航迹 <span className="brand-text">Contrail</span></span>}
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
              onClick={(e) => setTheme(name, { origin: extractOriginFromEvent(e) })}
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
          <Card className="material-contour overflow-hidden">
            <CardBody className="flex items-center gap-5 py-8">
              <BrandMark size={128} />
              <div>
                <BrandMark variant="wordmark" size={40} label="AirCreach" />
                <p className="mt-1 font-mono text-sm text-fg-tertiary">airctl · control plane</p>
                <div className="trail-line mt-4 w-48" />
              </div>
            </CardBody>
          </Card>
          <div className="grid grid-cols-3 gap-3">
            {[["极光靛蓝", "Aurora", "--brand-ribbon-start"], ["星云紫光", "Nebula", "--brand-ribbon-mid"], ["冷霜高光", "Frost", "--brand-highlight"]].map(([name, hex, v]) => (
              <div key={v} className="flex flex-col overflow-hidden rounded-lg border border-line-subtle bg-surface">
                <div className="h-20" style={{ background: `var(${v})` }} />
                <div className="p-2.5">
                  <p className="type-label text-fg">{name}</p>
                  <p className="font-mono text-2xs text-fg-tertiary">{hex}</p>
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
              <p className="truncate font-mono text-[calc(10.5px*var(--font-scale))] text-fg-tertiary">{v}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section id="type" title="字体层级" hint="Sora 标题 · IBM Plex Sans 正文 · JetBrains Mono 代码，中文回退系统黑体">
        <Card>
          <CardBody className="flex flex-col divide-y divide-line-subtle py-0">
            {typeRoles.map(([cls, meta, sample]) => (
              <div key={cls} className="grid grid-cols-1 items-baseline gap-1 py-3 compact:grid-cols-[200px_1fr]">
                <span className="font-mono text-2xs text-fg-tertiary">{meta}</span>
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
              <span className="font-mono text-2xs text-fg-tertiary">radius-lg · 12px</span>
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
              <ConfirmButton question="保存站点 docs？" detail="只写入控制服务；执行 gateway.apply 后才加载到网关。" icon={<Save aria-hidden className="size-4" />} onConfirm={() => notify({ title: "站点已保存", description: "docs · 待应用到网关", tone: "success" })}>
                保存站点
              </ConfirmButton>
              <HoldToConfirmButton holdMs={holdMs} icon={<ShieldAlert aria-hidden className="size-4" />} onConfirm={() => notify({ title: "证书已吊销", description: "link-ca / client-07", tone: "danger" })}>
                按住吊销证书
              </HoldToConfirmButton>
              <Button unavailableReason="需要权限 access.role.edit。你当前的角色（User + 运维）都没有这项权限。">编辑角色</Button>
              <ActionButton op="access.role.edit" resource="admin" onRun={() => undefined}>修改 admin</ActionButton>
              <ActionButton op="service.restart" resource="nginx.service" question="重启 nginx.service？" onRun={() => notify({ title: "已重启 nginx.service", tone: "success" })}>
                重启 nginx（有权限）
              </ActionButton>
            </div>
          </CardBody>
        </Card>
      </Section>

      <Section id="forms" title="表单" hint="标签、说明、错误三段对齐；等宽用于 unit、路径">
        <div className="grid gap-4 compact:grid-cols-2">
          <Card>
            <CardHeader title="站点" description="域名与上游" />
            <CardBody className="flex flex-col gap-4">
              <TextField label="上游" defaultValue="127.0.0.1:8080" mono description="站点转发到的地址" leading={<Server aria-hidden className="size-3.5" />} />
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
                    description="发布一个与预置版本 factory-v1 相同的新版本，旧版本保留，可回滚。"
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

      <Section id="overlays" title="通用浮层抽屉与受控内联展开" hint="Drawer 永远浮层叠加不挤内容；InlineExpand 承接就地新增/配置卡片">
        <div className="flex flex-col gap-4">
          <Card>
            <CardBody className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setDrawerSide("right");
                  setDrawerMode("modal");
                  setDrawerOpen(true);
                }}
              >
                右侧浮层抽屉
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setDrawerSide("bottom");
                  setDrawerMode("modal");
                  setDrawerOpen(true);
                }}
              >
                底部 Sheet 抽屉
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setDrawerSide("right");
                  setDrawerMode("non-modal");
                  setDrawerOpen(true);
                }}
              >
                非模态比对抽屉
              </Button>
              <Button
                ref={inlineTriggerRef}
                size="sm"
                variant="secondary"
                aria-expanded={inlineOpen}
                aria-controls={inlinePanelId}
                onClick={() => setInlineOpen((prev) => !prev)}
              >
                {inlineOpen ? "收起内联卡片" : "展开内联新增卡片"}
              </Button>
            </CardBody>
          </Card>

          <InlineExpand
            id={inlinePanelId}
            open={inlineOpen}
            onOpenChange={(next) => {
              setInlineOpen(next);
              if (!next) setInlineName("");
            }}
            dirty={inlineName.trim().length > 0}
            returnFocusRef={inlineTriggerRef}
            title="新建内联配置项"
            description="平滑展开并推开下方内容，输入文字后点击关闭或按 Escape 可验证未保存拦截。"
            footer={
              <>
                <Button size="sm" variant="ghost" onClick={() => { setInlineName(""); setInlineOpen(false); }}>
                  重置并收起
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    notify({ title: "内联配置已保存", description: inlineName.trim() || "默认配置", tone: "success" });
                    setInlineName("");
                    setInlineOpen(false);
                  }}
                >
                  保存
                </Button>
              </>
            }
          >
            <div className="grid gap-3 narrow:grid-cols-2">
              <TextField
                label="配置名称"
                placeholder="输入任意字符激活脏态保护"
                value={inlineName}
                onChange={(e) => setInlineName(e.target.value)}
              />
              <TextField label="说明" placeholder="可选备注" />
            </div>
          </InlineExpand>

          <Card>
            <CardBody className="text-xs text-fg-tertiary">
              下方内容锚点：展开上方 InlineExpand 时本卡片平滑下移；打开 Drawer 时本区域保持原位不被挤压。
            </CardBody>
          </Card>
        </div>

        <Drawer
          open={drawerOpen}
          onOpenChange={(next) => {
            setDrawerOpen(next);
            if (!next) setDrawerNote("");
          }}
          side={drawerSide}
          mode={drawerMode}
          size="md"
          dirty={drawerNote.trim().length > 0}
          title={drawerMode === "non-modal" ? "非模态浮层抽屉" : drawerSide === "bottom" ? "底部 Sheet 抽屉" : "右侧浮层抽屉"}
          description={
            drawerMode === "non-modal"
              ? "无遮罩浮层，可直接点选底层页面内容进行对照。"
              : "纯 fixed Portal 浮层叠加在主舞台之上；输入内容后按 Escape 或点遮罩将触发未保存确认。"
          }
          headerAside={<Badge tone={drawerNote.trim() ? "warning" : "info"}>{drawerNote.trim() ? "未保存" : drawerMode}</Badge>}
          footer={
            <>
              <Button variant="ghost" onClick={() => { setDrawerNote(""); setDrawerOpen(false); }}>
                清空并关闭
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  notify({ title: "抽屉表单已提交", description: drawerNote.trim() || "无附加备注", tone: "success" });
                  setDrawerNote("");
                  setDrawerOpen(false);
                }}
              >
                提交
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <TextField
              label="变更备注"
              placeholder="输入任意文字后尝试关闭抽屉，验证脏态拦截"
              value={drawerNote}
              onChange={(e) => setDrawerNote(e.target.value)}
            />
            <Select
              label="部署策略"
              defaultValue="rolling"
              options={[
                { value: "rolling", label: "滚动更新（默认）" },
                { value: "bluegreen", label: "蓝绿切换" },
              ]}
            />
          </div>
        </Drawer>
      </Section>
    </PageScaffold>
  );
}
