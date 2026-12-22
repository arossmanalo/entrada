#!/bin/bash
# words.sh WxH out-prefixless: every screen with its words, two browsers side by side.
cd "$(dirname "$0")"; A=(); B=(); for k in veil capiz popup rose parol; do A+=("w-$k=words.html?k=$k"); B+=("b-$k=words.html?k=$k&busy"); done
node snap.mjs $1 "${A[@]}" & node snap.mjs $1 "${B[@]}" & wait
node snap.mjs 1800x2550 "sheet=sheet.html?i=w-veil,b-veil,w-capiz,b-capiz,w-popup,b-popup,w-rose,b-rose,w-parol,b-parol"
