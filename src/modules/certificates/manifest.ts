import { ShieldCheck } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const certificatesModule: ModuleManifest = {
  id: "certificates",
  path: "/certificates",
  titleKey: "module.certificates",
  descriptionKey: "module.certificates.desc",
  icon: ShieldCheck,
  group: "edge",
  readPermission: "certificate.read",
  sections: [
    { title: { "zh-CN": "证书清单", en: "Certificate inventory" }, items: [{ "zh-CN": "站点证书、链路 CA、mTLS 客户端证书", en: "Site certs, link CA, mTLS client certs" }, { "zh-CN": "到期时间线", en: "Expiry timeline" }] },
    { title: { "zh-CN": "证书详情", en: "Certificate detail" }, items: [{ "zh-CN": "主体、SAN、指纹、签发者链", en: "Subject, SANs, fingerprint, chain" }, { "zh-CN": "吊销（按住确认）", en: "Revoke (hold to confirm)" }] },
  ],
};
