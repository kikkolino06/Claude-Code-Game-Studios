#!/bin/bash
# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
# Is the C++ hockey the same game as the browser's? Builds the C++ side and compares both, step by step.
#   ./same.sh                                          a set of short evenings
#   ./same.sh match <seed> <home> <away> <minutes> <flags> <steps>    one of your own (flags: see same.js)
cd "$(dirname "$0")" || exit 1
out=${OUT:-/tmp/fsh-same}; mkdir -p "$out"; core=../Source/FullStrengthHockey/Core
cat > "$out/Makefile" <<MAKE
CXXFLAGS = -std=c++20 -O2 -ffp-contract=off -DFSH_PARITY -Wall -Wextra -Wshadow
OBJ = $(for f in "$core"/*.cpp; do printf '%s ' "$out/$(basename "$f" .cpp).o"; done) $out/same.o
$out/same: \$(OBJ)
	\$(CXX) -o \$@ \$^
$out/%.o: $core/%.cpp $(echo "$core"/*.h)
	\$(CXX) \$(CXXFLAGS) -c -o \$@ \$<
$out/same.o: same.cpp $(echo "$core"/*.h)
	\$(CXX) \$(CXXFLAGS) -c -o \$@ \$<
MAKE
make -s -j4 -f "$out/Makefile" "$out/same" || exit 1

fails=0
values() { # name: compares two lists of "name number bits"
  node same.js "$1" > "$out/$1.js.txt"; "$out/same" "$1" > "$out/$1.cpp.txt"
  python3 -I - "$out/$1.js.txt" "$out/$1.cpp.txt" "$1" <<'PY' || fails=$((fails + 1))
import sys
a, b = (open(p).read().split('\n') for p in sys.argv[1:3])
bad = [(x, y) for x, y in zip(a, b) if x.split()[-1:] != y.split()[-1:]]
print(f"{sys.argv[3]}: {len(a) - 1} numbers here, {len(b) - 1} there, {len(bad)} differ")
for x, y in bad[:12]: print('  browser', x, '\n  C++    ', y)
sys.exit(1 if bad or len(a) != len(b) else 0)
PY
}
evening() {
  local name; name=$(echo "$*" | tr ' ' '_')
  node same.js match "$@" > "$out/$name.js.txt"; "$out/same" match "$@" > "$out/$name.cpp.txt"
  if cmp -s "$out/$name.js.txt" "$out/$name.cpp.txt"; then echo "same  match $*: $(tail -1 "$out/$name.js.txt")"; return 0; fi
  local at; at=$(cmp "$out/$name.js.txt" "$out/$name.cpp.txt" | grep -o 'line [0-9]*' | cut -d' ' -f2); at=$((at - 1))
  echo "DIFFERENT  match $* from step $at"; tail -1 "$out/$name.js.txt"; tail -1 "$out/$name.cpp.txt"
  node same.js match "$@" "$at" > "$out/a.txt"; "$out/same" match "$@" "$at" > "$out/b.txt"
  paste -d'|' "$out/a.txt" "$out/b.txt" | awk -F'|' '{ n = split($1, a, " "); m = split($2, b, " "); if (a[n] != b[m]) { print "  browser " $1 "   C++ " $2; if (++c > 24) exit } }'
  return 1
}
if [ $# -gt 0 ]; then "$@" ; exit $?; fi
values clubs; values poses
n=0
while read -r line; do [ -z "$line" ] && continue; n=$((n + 1)); ( evening $line > "$out/run$n.txt" ) & while [ "$(jobs -rp | wc -l)" -ge 3 ]; do wait -n; done; done <<'LIST'
1 0 1 2 1f 9000
2 2 3 1 2 20000
3 4 5 1 p3 20000
4 1 4 1 s 9000
5 0 2 2 u1f 9000
6 3 1 2 U 9000
7 5 0 1 u3 20000
8 2 4 3 0 9000
9 1 5 1 hu2 9000
10 5 2 2 hf 9000
LIST
wait
for i in $(seq 1 $n); do cat "$out/run$i.txt"; grep -q DIFFERENT "$out/run$i.txt" && fails=$((fails + 1)); done
echo "$fails differ"; exit $((fails > 0))
