import { Gauge, MonitorSmartphone, SlidersHorizontal } from "lucide-react";
import { defineNavContribution } from "../registry";

export const accountPreferencesContribution = defineNavContribution({
  id: "account.preferences",
  scope: "account",
  order: 10,
  children: [
      {
        kind: "group",
        id: "preferences",
        titleKey: "nav.account.group.preferences",
        dynamicCategories: {
          settingScope: "account",
          basePath: "/account/settings",
          categoryPath: "/account/settings/$category",
          moduleId: "account",
          fallbackTitleKey: "nav.account.settings",
          requires: null,
        },
        children: [
          {
            kind: "route",
            id: "account:settings",
            path: "/account/settings",
            matchPath: "/settings",
            moduleId: "account",
            titleKey: "nav.account.settings",
            icon: SlidersHorizontal,
            requires: null,
            placement: { accountMenu: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "account:settings:category",
                segmentPattern: ":category",
                path: "/account/settings/$category",
                entityKind: "settingsCategory",
                fallbackTitleKey: "nav.account.settings",
              },
            ],
          },
        ],
      }
  ],
});

export const accountToolsContribution = defineNavContribution({
  id: "account.tools",
  scope: "account",
  order: 20,
  children: [
      {
        kind: "group",
        id: "tools",
        titleKey: "nav.account.group.security",
        children: [
          {
            kind: "route",
            id: "account:sessions",
            path: "/account/sessions",
            matchPath: "/sessions",
            moduleId: "account",
            titleKey: "nav.account.sessions",
            icon: MonitorSmartphone,
            requires: null,
            placement: { sidebar: true, accountMenu: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "account:performance",
            path: "/account/performance",
            matchPath: "/performance",
            moduleId: "account",
            titleKey: "nav.account.performance",
            icon: Gauge,
            requires: null,
            placement: { sidebar: true, accountMenu: true, commandPalette: true },
          },
        ],
      }
  ],
});
