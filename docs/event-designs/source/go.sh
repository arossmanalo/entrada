#!/bin/bash
# go.sh WxH samples scene:mode ... : one render at a time, they share one graphics card.
cd "$(dirname "$0")"; D=$(pwd -W); Z=$1; N=$2; shift 2
for j in "$@"; do s=${j%%:*}; m=${j##*:}; t=$SECONDS
 timeout 400 D:/blender.exe -b --factory-startup -P $s.py -- "$D/$s-$m.jpg" $Z $N $m > $s-$m.log 2>&1
 grep -E "Error|RENDERED|line [0-9]+" $s-$m.log | tail -4; echo "$j $((SECONDS-t))s"; done
