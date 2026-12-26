import { defineNavContribution } from "../registry";

export const globalRoutesContribution = defineNavContribution({
  id: "global.routes",
  scope: "global",
  order: 10,
  children: [
      {
        kind: "route",
        id: "global:overview",
        path: "/overview",
        matchPath: "/overview",
        moduleId: "overview",
        titleKey: "nav.global.overview",
        requires: "system.health",
        placement: { globalBar: true, commandPalette: true },
      },
      {
        kind: "route",
        id: "global:dashboard",
        path: "/dashboard",
        matchPath: "/dashboard",
        moduleId: "dashboard",
        titleKey: "nav.global.dashboard",
        requires: "system.health",
        placement: { globalBar: true, commandPalette: true },
      },
      {
        kind: "route",
        id: "global:governance",
        path: "/governance/enroll",
        matchPath: "/governance",
        moduleId: "fleet",
        titleKey: "nav.global.governance",
        requires: null,
        placement: { globalBar: true },
      },
      {
        kind: "route",
        id: "global:notifications",
        path: "/notifications",
        matchPath: "/notifications",
        moduleId: "notifications",
        titleKey: "module.notifications",
        requires: null,
        placement: { commandPalette: true },
      },
      ...(import.meta.env.DEV
        ? [
            {
              kind: "route" as const,
              id: "global:showcase",
              path: "/showcase" as const,
              matchPath: "/showcase",
              moduleId: "showcase",
              titleKey: "module.showcase" as const,
              requires: null,
              placement: { commandPalette: true },
            },
          ]
        : []),
  ],
});
