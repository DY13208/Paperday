#!/bin/sh
set -eu
parent=$1
root=$2
profile=$3
work=$4
test -d "$work/new.app"
test -d "$root"
touch "$work/waiting"
n=0
while kill -0 "$parent" 2>/dev/null; do
  n=$((n+1))
  [ "$n" -lt 300 ] || exit 1
  sleep 0.2
done
test -e "$work/commit"
if ! /bin/mv "$root" "$work/previous.app"; then
  /usr/bin/open "$root" --args "--user-data-dir=$profile"
  exit 1
fi
if /bin/mv "$work/new.app" "$root" && /usr/bin/open "$root" --args "--user-data-dir=$profile"; then
  touch "$work/done"
  exit 0
fi
if [ -d "$root" ]; then /bin/mv "$root" "$work/new.app"; fi
/bin/mv "$work/previous.app" "$root"
/usr/bin/open "$root" --args "--user-data-dir=$profile"
exit 1
