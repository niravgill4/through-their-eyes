#!/bin/bash
# tools/sheet.sh out.png a.png b.png ... : two-column contact sheet
o=$1; shift; n=$#; a=(); f=""; l=""; i=0; for x in "$@"; do a+=(-i "$x"); f+="[$i]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540[v$i];"; l+="$((i%2*960))_$((i/2*540))|"; i=$((i+1)); done
v=""; for ((k=0;k<n;k++)); do v+="[v$k]"; done; ffmpeg -v error -y "${a[@]}" -filter_complex "${f}${v}xstack=inputs=$n:layout=${l%|}:fill=black" "$o"
