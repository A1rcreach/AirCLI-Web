import { useState } from "react";
import { TextField, type TextFieldProps } from "../base/TextField";

/**
 * 过滤用的文本框：输入时只改草稿，按回车或离开输入框才提交（onCommit）。
 * 每次提交都会让服务端重查，所以不能每个按键都提交；外面的值变了（比如清除过滤）草稿跟着变。
 */
export function CommitTextField({ value, onCommit, ...rest }: Omit<TextFieldProps, "value" | "onChange"> & { value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft !== value) onCommit(draft.trim());
  };
  return (
    <TextField
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
}
