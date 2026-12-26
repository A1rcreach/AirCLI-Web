import { asHostId, type HostId } from "./nominal";

/**
 * 本机（控制面所在主机）的规范标识：URL 中 /hosts/local 的占位、宿主机域查询键里 null 节点的归一值、
 * 以及单机模式下后端 node.list / node.show 返回的本机节点 id，全部使用这一个常量。
 */
export const LOCAL_HOST_ID: HostId = asHostId("local");
