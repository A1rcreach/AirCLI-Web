import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BellRing,
  Box,
  Clock,
  Compass,
  Cpu,
  Crown,
  FileText,
  Globe,
  HardDrive,
  Layers,
  Lock,
  MemoryStick,
  Network,
  Radio,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
} from "lucide-react";

export type MetricIconKind =
  | "cpu"
  | "memory"
  | "disk"
  | "network"
  | "upload"
  | "download"
  | "traffic"
  | "uptime"
  | "region"
  | "hosts"
  | "services"
  | "sites"
  | "certificates"
  | "runtimes"
  | "alerts"
  | "security"
  | "audit"
  | "sync"
  | "restore"
  | "hub"
  | "edge";

export interface MetricIconSpec {
  readonly icon: LucideIcon;
  /** 语义前景色工具类（严格走主题令牌，自动适配暗色 / 浅色 / Liquid Glass 2.0） */
  readonly toneClass: string;
}

export const METRIC_ICON_REGISTRY: Readonly<Record<MetricIconKind, MetricIconSpec>> = {
  cpu: { icon: Cpu, toneClass: "text-state-info" },
  memory: { icon: MemoryStick, toneClass: "text-decor-warm" },
  disk: { icon: HardDrive, toneClass: "text-state-warning" },
  network: { icon: Network, toneClass: "text-accent-fg" },
  upload: { icon: ArrowUp, toneClass: "text-state-info" },
  download: { icon: ArrowDown, toneClass: "text-state-success" },
  traffic: { icon: ArrowUpDown, toneClass: "text-accent-fg" },
  uptime: { icon: Clock, toneClass: "text-state-success" },
  region: { icon: Globe, toneClass: "text-accent-fg" },
  hosts: { icon: Server, toneClass: "text-accent-fg" },
  services: { icon: Layers, toneClass: "text-state-info" },
  sites: { icon: Compass, toneClass: "text-accent-fg" },
  certificates: { icon: ShieldCheck, toneClass: "text-state-success" },
  runtimes: { icon: Box, toneClass: "text-decor-warm" },
  alerts: { icon: BellRing, toneClass: "text-state-danger" },
  security: { icon: Lock, toneClass: "text-state-warning" },
  audit: { icon: FileText, toneClass: "text-fg-secondary" },
  sync: { icon: RefreshCw, toneClass: "text-state-info" },
  restore: { icon: RotateCcw, toneClass: "text-decor-warm" },
  hub: { icon: Crown, toneClass: "text-accent-fg" },
  edge: { icon: Radio, toneClass: "text-state-info" },
};
