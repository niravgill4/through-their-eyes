#!/bin/bash
# Standard inspection set. usage: tools/shots.sh outdir
D=${1:-/tmp/shots}; cd "$(dirname "$0")/.."
node tools/shot.mjs $D start '{"pos":[0.3,0.55,7.4],"at":[0,0.62,0]}' dog '{"pos":[0.1,0.52,1.9],"at":[0,0.55,0]}' flowers '{"pos":[-0.35,0.95,0.55],"at":[-0.02,0.98,-0.25],"near":0.002,"fov":60}' flowers_bee '{"pos":[-0.35,0.95,0.55],"at":[-0.02,0.98,-0.25],"near":0.002,"fov":60,"sp":"bee"}' seam '{"pos":[0.10,0.047,0.325],"at":[0.13,0.022,0.28],"near":0.001,"fov":74}' face '{"pos":[-0.29,0.93,-0.13],"at":[-0.24,0.94,-0.26],"near":0.001,"fov":60}'
cd $D; ffmpeg -v error -y -i start.png -i dog.png -i flowers.png -i flowers_bee.png -i seam.png -i face.png -filter_complex "[0]scale=960:-1[a];[1]scale=960:-1[b];[2]scale=960:-1[c];[3]scale=960:-1[d];[4]scale=960:-1[e];[5]scale=960:-1[f];[a][b]hstack[x];[c][d]hstack[y];[e][f]hstack[z];[x][y][z]vstack=3" m.png
