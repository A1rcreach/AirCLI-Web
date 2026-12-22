import { hostGroups as hostGroupsZh } from "../zh-CN/host-groups";

export const hostGroups: Record<keyof typeof hostGroupsZh, string> = {
  "hostGroups.col.name": "Group",
  "hostGroups.col.gid": "GID",
  "hostGroups.col.members": "Members",
  "hostGroups.col.manageable": "Capability",
  "hostGroups.col.actions": "Actions",
  "hostGroups.manageable": "Manageable",
  "hostGroups.readonly": "Read only",
  "hostGroups.create": "New group",
  "hostGroups.created": "Created group {name}",
  "hostGroups.needName": "Enter a name first.",
  "hostGroups.empty": "This host has no groups to list.",
  "hostGroups.addMember": "Members",
  "hostGroups.needMember": "Pick a user who can join a group.",
  "hostGroups.removeMember": "Remove {name}",
};
