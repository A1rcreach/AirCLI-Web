import { BellRing, HardDrive, ScrollText, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { defineNavContribution } from "../registry";

export const governanceSecurityContribution = defineNavContribution({
  id: "governance.security",
  scope: "governance",
  order: 40,
  children: [
      {
        kind: "group",
        id: "security",
        titleKey: "nav.gov.group.security",
        children: [
          {
            kind: "route",
            id: "gov:jit",
            path: "/governance/jit",
            matchPath: "/jit",
            moduleId: "jit",
            titleKey: "nav.gov.jit",
            icon: ShieldAlert,
            requires: "jit.grant.request",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:audit",
            path: "/governance/audit",
            matchPath: "/audit",
            moduleId: "audit",
            titleKey: "nav.gov.audit",
            icon: ScrollText,
            requires: "audit.authz.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "gov:audit:detail",
                segmentPattern: ":layer/:seq",
                path: "/governance/audit/$layer/$seq",
                entityKind: "auditEvent",
                fallbackTitleKey: "nav.view.detail",
              },
            ],
          },
        ],
      }
  ],
});

export const governanceOperationsContribution = defineNavContribution({
  id: "governance.operations",
  scope: "governance",
  order: 50,
  children: [
      {
        kind: "group",
        id: "operations",
        titleKey: "nav.gov.group.operations",
        children: [
          {
            kind: "route",
            id: "gov:alert-delivery",
            path: "/governance/alert-delivery",
            matchPath: "/alert-delivery",
            moduleId: "alert-delivery",
            titleKey: "nav.gov.alertDelivery",
            icon: BellRing,
            requires: "notify.pipeline.status",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:backups",
            path: "/governance/backups",
            matchPath: "/backups",
            moduleId: "backups",
            titleKey: "nav.gov.backups",
            icon: HardDrive,
            requires: "backup.status",
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});

export const governanceSettingsContribution = defineNavContribution({
  id: "governance.settings",
  scope: "governance",
  order: 60,
  children: [
      {
        kind: "group",
        id: "settings",
        titleKey: "nav.gov.group.settings",
        dynamicCategories: {
          settingScope: "system",
          basePath: "/governance/settings",
          categoryPath: "/governance/settings/$category",
          moduleId: "platform-settings",
          fallbackTitleKey: "nav.gov.settings",
          requires: null,
        },
        children: [
          {
            kind: "route",
            id: "gov:settings",
            path: "/governance/settings",
            matchPath: "/settings",
            moduleId: "platform-settings",
            titleKey: "nav.gov.settings",
            icon: SlidersHorizontal,
            requires: null,
            placement: { commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "gov:settings:category",
                segmentPattern: ":category",
                path: "/governance/settings/$category",
                entityKind: "settingsCategory",
                fallbackTitleKey: "nav.gov.settings",
              },
            ],
          },
        ],
      }
  ],
});
