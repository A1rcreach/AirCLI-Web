import type { NavContribution, NavScopeDescriptor } from "../registry";
import { accountPreferencesContribution, accountToolsContribution } from "./account";
import { globalRoutesContribution } from "./global";
import {
  governanceEnrollContribution,
  governanceIdentityContribution,
  governanceSsoContribution,
} from "./governance-identity";
import {
  governanceOperationsContribution,
  governanceSecurityContribution,
  governanceSettingsContribution,
} from "./governance-platform";
import {
  hostAccountsContribution,
  hostGatewayContribution,
  hostSystemContribution,
} from "./host-infrastructure";
import {
  hostOverviewContribution,
  hostRuntimesContribution,
  hostServicesContribution,
} from "./host-workloads";

export const NAV_SCOPES: readonly NavScopeDescriptor[] = [
  { id: "global", order: 10, homePath: "/overview" },
  { id: "host", order: 20, homePath: "/hosts/$hostId" },
  { id: "governance", order: 30, titleKey: "nav.global.governance", homePath: "/governance/enroll" },
  { id: "account", order: 40, titleKey: "nav.account.scope", homePath: "/account/settings" },
];

export const NAV_CONTRIBUTIONS: readonly NavContribution[] = [
  globalRoutesContribution,
  hostOverviewContribution,
  hostServicesContribution,
  hostGatewayContribution,
  hostRuntimesContribution,
  hostAccountsContribution,
  hostSystemContribution,
  governanceEnrollContribution,
  governanceIdentityContribution,
  governanceSsoContribution,
  governanceSecurityContribution,
  governanceOperationsContribution,
  governanceSettingsContribution,
  accountPreferencesContribution,
  accountToolsContribution,
];
