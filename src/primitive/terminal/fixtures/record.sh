#!/bin/sh
# 录一段真实程序的终端输出做屏幕模型的测试夹具：程序跑在 tmux 的窗格里（tmux 负责回答终端查询），
# pipe-pane 取下程序写出的原始字节，同时取 tmux 渲染出的屏幕文字和光标位置作为参照答案。
# 用法：record.sh 名字 列数 行数 "命令" 按键...   （按键用 tmux send-keys 的写法，按键之间间隔 0.6 秒）
# 输出 fixtures/名字.json：{ name, cols, rows, data, screen（每行去掉行尾空格）, cursor: [列, 行] }
set -eu
name=$1 cols=$2 rows=$3 cmd=$4
shift 4
here=$(cd "$(dirname "$0")" && pwd)
sock=air-term-fixture-$$
conf=$(mktemp)
raw=$(mktemp)
printf 'set -g default-terminal "xterm-256color"\nset -g status off\nset -g escape-time 0\n' >"$conf"
tm() { tmux -L "$sock" -f "$conf" "$@"; }
tm new-session -d -x "$cols" -y "$rows" "sleep 1; exec env LANG=C.UTF-8 $cmd"
tm pipe-pane -O -t 0 "cat >$raw"
sleep "${RECORD_WAIT:-3}"
for k in "$@"; do tm send-keys -t 0 "$k"; sleep 0.9; done
sleep 0.8
tm capture-pane -p -t 0 >"$raw.screen"
tm display-message -p -t 0 '#{cursor_x} #{cursor_y}' >"$raw.cursor"
tm kill-server || true
python3 - "$here/$name.json" "$name" "$cols" "$rows" "$raw" <<'PY'
import json, sys
out, name, cols, rows, raw = sys.argv[1:6]
data = open(raw, "rb").read().decode("utf-8", errors="replace")
screen = [l.rstrip() for l in open(raw + ".screen", encoding="utf-8").read().split("\n")]
screen = screen[: int(rows)]
while len(screen) < int(rows):
    screen.append("")
cx, cy = (int(v) for v in open(raw + ".cursor").read().split())
json.dump({"name": name, "cols": int(cols), "rows": int(rows), "data": data, "screen": screen, "cursor": [cx, cy]}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
rm -f "$conf" "$raw" "$raw.screen" "$raw.cursor"
