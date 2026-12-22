import { hostSsh as hostSshZh } from "../zh-CN/host-ssh";

export const hostSsh: Record<keyof typeof hostSshZh, string> = {
  "hostSsh.user": "User",
  "hostSsh.needUser": "Name a user who can hold keys.",
  "hostSsh.needKey": "Paste a public key first.",
  "hostSsh.add": "Add key",
  "hostSsh.added": "Key added",
  "hostSsh.revoke": "Revoke",
  "hostSsh.empty": "This user has no keys.",
  "hostSsh.publicKey": "Public key",
  "hostSsh.col.name": "Name",
  "hostSsh.col.type": "Type",
  "hostSsh.col.fingerprint": "Fingerprint",
  "hostSsh.col.status": "Status",
  "hostSsh.col.actions": "Actions",
};
