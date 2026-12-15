import { useEffect, useState } from "react";

/** 当前时间（Unix 秒），每 intervalMs 更新一次；“剩余几天”“几分钟前”这类显示用，渲染里不直接读时钟。 */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
