#!/bin/sh
# Needs clang and wasm-ld (LLVM 16 or newer). Writes engine.wasm next to this script.
cd "$(dirname "$0")" || exit 1
clang --target=wasm32 -O3 -ffast-math -msimd128 -mbulk-memory -nostdlib -fno-builtin-memset -fno-builtin-memcpy -fvisibility=hidden \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--strip-all -Wl,-z,stack-size=65536 -o engine.wasm engine.c && ls -la engine.wasm
