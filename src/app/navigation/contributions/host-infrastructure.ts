import { ArchiveRestore, ArrowLeftRight, Globe, Info, ShieldCheck, Users, UsersRound } from "lucide-react";
import { defineNavContribution } from "../registry";

export const hostGatewayContribution = defineNavContribution({
  id: "host.gateway",
  scope: "host",
  order: 30,
  children: [
      {
        kind: "group",
        id: "gateway",
        titleKey: "nav.host.group.gateway",
        children: [
          {
            kind: "route",
            id: "host:sites",
            path: "/hosts/$hostId/sites",
            matchPath: "/sites",
            moduleId: "sites",
            titleKey: "nav.host.sitesRoutes",
            icon: Globe,
            requires: "gateway.status",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "host:sites:detail",
                segmentPattern: ":name",
                path: "/hosts/$hostId/sites/$name",
                entityKind: "site",
                fallbackTitleKey: "nav.view.detail",
              },
            ],
          },
          {
            kind: "route",
            id: "host:certificates",
            path: "/hosts/$hostId/certificates",
            matchPath: "/certificates",
            moduleId: "certificates",
            titleKey: "nav.host.certificates",
            icon: ShieldCheck,
            requires: "cert.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "host:certificates:detail",
                segmentPattern: ":name",
                path: "/hosts/$hostId/certificates/$name",
                entityKind: "certificate",
                fallbackTitleKey: "nav.view.detail",
                requires: "cert.show",
                resourceParam: "name",
              },
            ],
          },
        ],
      }
  ],
});

export const hostAccountsContribution = defineNavContribution({
  id: "host.accounts",
  scope: "host",
  order: 50,
  children: [
      {
        kind: "group",
        id: "accounts",
        titleKey: "nav.host.group.accounts",
        children: [
          {
            kind: "route",
            id: "host:users",
            path: "/hosts/$hostId/users",
            matchPath: "/users",
            moduleId: "host-users",
            titleKey: "nav.host.users",
            icon: Users,
            requires: "host_user.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "host:users:detail",
                segmentPattern: ":name",
                path: "/hosts/$hostId/users/$name",
                entityKind: "hostUser",
                fallbackTitleKey: "nav.view.detail",
                // 单用户详情页由页面内细粒度校验 host_user.show / sshkey.list，避免仅有 sshkey 权限的角色被主门禁误拦
                requires: null,
              },
            ],
          },
          {
            kind: "route",
            id: "host:groups",
            path: "/hosts/$hostId/groups",
            matchPath: "/groups",
            moduleId: "host-groups",
            titleKey: "nav.host.groups",
            icon: UsersRound,
            requires: "group.list",
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});

export const hostSystemContribution = defineNavContribution({
  id: "host.system",
  scope: "host",
  order: 60,
  children: [
      {
        kind: "group",
        id: "system",
        titleKey: "nav.host.group.system",
        children: [
          {
            kind: "route",
            id: "host:system",
            path: "/hosts/$hostId/system",
            matchPath: "/system",
            moduleId: "system",
            titleKey: "nav.host.systemInfo",
            icon: Info,
            requires: "system.config.show",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "host:sync",
            path: "/hosts/$hostId/sync",
            matchPath: "/sync",
            moduleId: "sync-restore",
            titleKey: "nav.host.sync",
            icon: ArrowLeftRight,
            requires: "node.sync.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "host:sync:detail",
                segmentPattern: ":id",
                path: "/hosts/$hostId/sync/$id",
                entityKind: "syncJob",
                fallbackTitleKey: "nav.view.detail",
                requires: "node.sync.show",
              },
            ],
          },
          {
            kind: "route",
            id: "host:restore",
            path: "/hosts/$hostId/restore",
            matchPath: "/restore",
            moduleId: "sync-restore",
            titleKey: "nav.host.restore",
            icon: ArchiveRestore,
            requires: "node.restore.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "host:restore:detail",
                segmentPattern: ":id",
                path: "/hosts/$hostId/restore/$id",
                entityKind: "restoreJob",
                fallbackTitleKey: "nav.view.detail",
                requires: "node.restore.show",
              },
            ],
          },
        ],
      }
  ],
});
