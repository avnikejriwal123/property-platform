#!/bin/bash
# usage: ./run-matrix.sh <label> [url]   runs: desktop 1x, desktop 4x, phone 4x (no video), 2 repeats each; prints one line each
L=$1; U=${2:-http://localhost:3002}
for rep in 1 2; do
  node measure-intro.mjs --label $L --url $U --novideo --tap --throttle 1
  node measure-intro.mjs --label $L --url $U --novideo --tap --throttle 4
  node measure-intro.mjs --label $L --url $U --novideo --tap --phone --throttle 4
done
