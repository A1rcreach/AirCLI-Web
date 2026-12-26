import { useEffect, useState } from "react";
import { fromUnixMillis, type UnixSeconds } from "../primitive/time/unix-seconds";

/** 当前时间（Unix 秒），每 intervalMs 更新一次；“剩余几天”“几分钟前”这类显示用，渲染里不直接读时钟。 */
export function useNow(intervalMs = 60_000): UnixSeconds {
  const [now, setNow] = useState(() => fromUnixMillis(Date.now()));
  useEffect(() => {
    const id = setInterval(() => setNow(fromUnixMillis(Date.now())), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
