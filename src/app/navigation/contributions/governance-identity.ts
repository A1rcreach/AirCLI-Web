import { AppWindow, Award, KeyRound, MonitorSmartphone, Network, Shield, Ticket, UserCheck, Users } from "lucide-react";
import { defineNavContribution } from "../registry";

export const governanceEnrollContribution = defineNavContribution({
  id: "governance.enroll",
  scope: "governance",
  order: 10,
  children: [
      {
        kind: "group",
        id: "enroll",
        titleKey: "nav.gov.group.enroll",
        children: [
          {
            kind: "route",
            id: "gov:fleetDirectory",
            path: "/governance/enroll",
            matchPath: "/enroll",
            exact: true,
            moduleId: "fleet",
            titleKey: "nav.gov.fleetDirectory",
            icon: Network,
            requires: "node.list",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:enrollSetup",
            path: "/governance/enroll/setup",
            matchPath: "/enroll/setup",
            moduleId: "fleet",
            titleKey: "nav.gov.enrollSetup",
            icon: MonitorSmartphone,
            requires: "node.hub.status",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:enrollTokens",
            path: "/governance/enroll/tokens",
            matchPath: "/enroll/tokens",
            moduleId: "fleet",
            titleKey: "nav.gov.enrollTokens",
            icon: KeyRound,
            requires: "node.token.list",
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});

export const governanceIdentityContribution = defineNavContribution({
  id: "governance.identity",
  scope: "governance",
  order: 20,
  children: [
      {
        kind: "group",
        id: "identity",
        titleKey: "nav.gov.group.identity",
        children: [
          {
            kind: "route",
            id: "gov:identityAccounts",
            path: "/governance/identity/accounts",
            matchPath: "/identity/accounts",
            moduleId: "identity",
            titleKey: "nav.gov.identityAccounts",
            icon: Users,
            requires: "identity.account.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "gov:identityAccounts:detail",
                segmentPattern: ":account",
                path: "/governance/identity/accounts/$account",
                entityKind: "account",
                fallbackTitleKey: "nav.view.detail",
              },
            ],
          },
          {
            kind: "route",
            id: "gov:identityRoles",
            path: "/governance/identity/roles",
            matchPath: "/identity/roles",
            moduleId: "identity",
            titleKey: "nav.gov.identityRoles",
            icon: Shield,
            requires: "access.show",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "gov:identityRoles:detail",
                segmentPattern: ":role",
                path: "/governance/identity/roles/$role",
                entityKind: "role",
                fallbackTitleKey: "nav.view.detail",
              },
            ],
          },
          {
            kind: "route",
            id: "gov:identityTokens",
            path: "/governance/identity/tokens",
            matchPath: "/identity/tokens",
            moduleId: "identity",
            titleKey: "nav.gov.identityTokens",
            icon: KeyRound,
            requires: "identity.token.list",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:identityCredentials",
            path: "/governance/identity/credentials",
            matchPath: "/identity/credentials",
            moduleId: "identity",
            titleKey: "nav.gov.identityCredentials",
            icon: Award,
            requires: "cert.remote_cli.list",
            placement: { sidebar: true, commandPalette: true },
            children: [
              {
                kind: "entity",
                id: "gov:identityCredentials:detail",
                segmentPattern: ":kind/:id",
                path: "/governance/identity/credentials/$kind/$id",
                entityKind: "credential",
                fallbackTitleKey: "nav.view.detail",
              },
            ],
          },
        ],
      }
  ],
});

export const governanceSsoContribution = defineNavContribution({
  id: "governance.sso",
  scope: "governance",
  order: 30,
  children: [
      {
        kind: "group",
        id: "sso",
        titleKey: "nav.gov.group.sso",
        children: [
          {
            kind: "route",
            id: "gov:ssoUsers",
            path: "/governance/sso/users",
            matchPath: "/sso/users",
            moduleId: "sso",
            titleKey: "nav.gov.ssoUsers",
            icon: UserCheck,
            requires: "sso.account.list",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:ssoOidc",
            path: "/governance/sso/oidc",
            matchPath: "/sso/oidc",
            moduleId: "sso",
            titleKey: "nav.gov.ssoOidc",
            icon: AppWindow,
            requires: "sso.oidc.client.list",
            placement: { sidebar: true, commandPalette: true },
          },
          {
            kind: "route",
            id: "gov:ssoTickets",
            path: "/governance/sso/tickets",
            matchPath: "/sso/tickets",
            moduleId: "sso",
            titleKey: "nav.gov.ssoTickets",
            icon: Ticket,
            requires: "sso.account.list",
            placement: { sidebar: true, commandPalette: true },
          },
        ],
      }
  ],
});
