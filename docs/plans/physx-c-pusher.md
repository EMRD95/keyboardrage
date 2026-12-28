# KeyboardRage PhysX coin-pusher Implementation Plan

> For Hermes: Use subagent-driven-development skill to implement this plan task-by-task.

Goal: integrate an original KeyboardRage cabinet as the existing game's background, with original C gameplay compiled to WASM and independently licensed open-source PhysX physics.

Architecture: the existing Game/word-input/theme loop remains authoritative for typing. A small original C/WASM state machine owns mechanical timing, physical drops, rewards, claw, wheel, slots, silver trail, RGB-key vault, bomb, tower, side gates and tilt/skill stop. PhysX's separately licensed C++ WASM build supplies rigid-body simulation through an adapter. Three.js renders entirely new procedural KeyboardRage cabinet assets and instanced tokens. No decompiled Unity/game code, extracted art/audio/fonts, old framework or binaries enter this repository.

Licensing decision: user explicitly selected open-source PhysX plus new machine/code. PhysX upstream currently uses Apache-2.0; physx-js-webidl bindings use MIT and may bundle additional notices. Preserve actual installed notices and version. Do not promise pixel-identical or trajectory-identical Unity behavior. No push/deployment.

Preflight: preserve all existing modified/untracked work. Snapshot saved outside repository before edits. Keep classic game, local fonts, other themes and existing input pipeline. Existing experimental Cannon files remain available but must not be the active PhysX backend.

Tasks and ownership:
1. Physics adapter worker: public/pusher-physx.ts, its dedicated tests and vendor-license notes. Load pinned local physx-js-webidl package, create real PhysX rigid bodies/convex cylinders, kinematic targets, impulses, motion locks and fixed joints, implement the frozen C import ABI. Actual collision/momentum/disposal tests, no Cannon fallback.
2. Cabinet worker: public/pusher-native-machine.ts only plus visual-design notes. Full-screen original keyboard-circuit cabinet, physical bodies matching dimensions, articulated claw and roulette, slots, trail and RGB vault panels, controls/counters printed on cabinet. No copied assets, no independent RAF; responsive desktop/portrait; dispose GPU resources.
3. Typing/reward worker: public/pusher-engine.ts, public/game.ts and their dedicated tests. Three clean common words -> one physical paid drop; three clean silver words -> queued claw; three clean gold -> queued spin. Dirty words contribute nothing, typo resets common streak only, rare progress is retained. No old silver/gold cash/shower reward. Preserve telemetry, classic score, language preference and pause. Retain credits until native machine accepts them. Tests before implementation.
4. Parent: native/coin-pusher/machine.c, build script, public/pusher-native-runtime.ts, shared types/contract, theme and server integration, dependencies. Compile C/WASM and exercise actual native state, no simulated result substitution. Stable initial board, actual PhysX pressure transfer and front-only collection, bounded active-time step/queues.
5. Integration: minimal native drop slice first; compiler then full real-browser typing path. Test actual common/silver/gold thresholds, errors, pause/restart/theme changes, mobile layout, body-cap credit retention, claw/wheel end paths, physical momentum and no rear startup spill. Record scope of numerical/fidelity verification.
6. Spec review followed by code-quality review. Fix critical/important findings, run npm run build, node --test tests/*.test.js, git diff --check, desktop/portrait browser captures and provenance checks. Keep all local.

Frozen runtime/render/physics ABI is in native/coin-pusher/CONTRACT.md. Independent workers own disjoint files. Parent owns shared integration files.
