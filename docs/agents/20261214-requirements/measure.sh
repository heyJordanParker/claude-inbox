#!/bin/zsh
zmodload zsh/datetime
# Times the Board reads one inbox load makes, through the cmod board command, 5 runs each.
ids=($(cmod sessions list --running --json | bun -e 'const s=JSON.parse(await Bun.stdin.text());console.log(s.filter(x=>x.isRunning).map(x=>x.id).join(" "))'))
echo "running sessions: ${#ids}"
t() { local s=$EPOCHREALTIME; eval "$1" >/dev/null 2>&1; echo $(( (EPOCHREALTIME - s) * 1000 )); }
med() { print -l $@ | sort -n | sed -n 3p | cut -d. -f1; }
a=(); b=(); c=()
for i in 1 2 3 4 5; do
  a+=$(t 'for id in $ids; do cmod board tasks --label session=$id --json & done; wait')
  b+=$(t 'for id in $ids; do cmod board read requirements --label session=$id --json & done; wait')
  c+=$(t 'cmod board read requirements --label "session=${(j:|:)ids}" --json')
done
echo "tasks today, ${#ids} parallel calls: median $(med $a) ms"
echo "requirements, ${#ids} parallel calls: median $(med $b) ms"
echo "requirements, 1 call with session=a|b|...: median $(med $c) ms"
