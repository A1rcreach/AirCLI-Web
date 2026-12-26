import { Activity, BellRing, Container, Cpu, ScanSearch, TerminalSquare } from "lucide-react";
import { defineNavContribution } from "../registry";

export const hostOverviewContribution = defineNavContribution({
  id: "host.overview",
  scope: "host",
  order: 10,
  children: [
      {
        kind: "group",
        id: "overview",
        children: [
          {
            kind: "route",
            id: "host:overview",
            path: "/hosts/$hostId",
            matchPath: "",
            exact: true,
            moduleId: "host-telemetry",
            titleKey: "nav.host.overview",
            icon: Activity,
            requires: null,
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});

export const hostServicesContribution = defineNavContribution({
  id: "host.services",
  scope: "host",
  order: 20,
  children: [
      {
        kind: "group",
        id: "services",
        titleKey: "nav.host.group.services",
        children: [
          {
            kind: "route",
            id: "host:services",
            path: "/hosts/$hostId/services",
            matchPath: "/services",
            moduleId: "services",
            titleKey: "nav.host.servicesList",
            icon: TerminalSquare,
            requires: "service.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "view",
                id: "host:services:new",
                segment: "new",
                path: "/hosts/$hostId/services/new",
                titleKey: "nav.view.new",
              },
              {
                kind: "view",
                id: "host:services:adopt",
                segment: "adopt",
                path: "/hosts/$hostId/services/adopt",
                titleKey: "nav.view.adopt",
              },
              {
                kind: "entity",
                id: "host:services:detail",
                segmentPattern: ":name",
                path: "/hosts/$hostId/services/$name",
                entityKind: "service",
                fallbackTitleKey: "nav.view.detail",
                requires: "service.show",
                resourceParam: "name",
                children: [
                  {
                    kind: "view",
                    id: "host:services:logs",
                    segment: "logs",
                    path: "/hosts/$hostId/services/$name/logs",
                    titleKey: "services.tab.logs",
                    requires: "service.logs",
                  },
                  {
                    kind: "view",
                    id: "host:services:metrics",
                    segment: "metrics",
                    path: "/hosts/$hostId/services/$name/metrics",
                    titleKey: "services.tab.metrics",
                    requires: "service.stats",
                  },
                  {
                    kind: "view",
                    id: "host:services:monitoring",
                    segment: "monitoring",
                    path: "/hosts/$hostId/services/$name/monitoring",
                    titleKey: "services.tab.monitoring",
                    requires: "service.show",
                  },
                  {
                    kind: "view",
                    id: "host:services:panel",
                    segment: "x/:panel",
                    path: "/hosts/$hostId/services/$name/x/$panel",
                    titleKey: "nav.view.panel",
                    requires: "service.show",
                  },
                ],
              },
            ],
          },
          {
            kind: "route",
            id: "host:discovery",
            path: "/hosts/$hostId/discovery",
            matchPath: "/discovery",
            moduleId: "discovery",
            titleKey: "nav.host.discovery",
            icon: ScanSearch,
            requires: "service.discovery.items",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "host:alerts",
            path: "/hosts/$hostId/alerts",
            matchPath: "/alerts",
            moduleId: "service-alerts",
            titleKey: "nav.host.alerts",
            icon: BellRing,
            requires: "service.monitor.alerts",
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});

export const hostRuntimesContribution = defineNavContribution({
  id: "host.runtimes",
  scope: "host",
  order: 40,
  children: [
      {
        kind: "group",
        id: "runtimes",
        titleKey: "nav.host.group.runtimes",
        children: [
          {
            kind: "route",
            id: "host:systemd",
            path: "/hosts/$hostId/runtimes/systemd",
            matchPath: "/runtimes/systemd",
            moduleId: "runtimes",
            titleKey: "nav.host.systemd",
            icon: Cpu,
            requires: "runtime.list",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "host:docker",
            path: "/hosts/$hostId/runtimes/docker",
            matchPath: "/runtimes/docker",
            moduleId: "runtimes",
            titleKey: "nav.host.docker",
            icon: Container,
            requires: "runtime.list",
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});
