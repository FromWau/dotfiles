# Incident 2026-12-01: TV flashes black with "Invalid Format"

Open. Written for whoever picks this up after a restart or a handover.

## Symptom

The LG TV on HDMI-A-2 goes fully black for a moment with "Invalid Format" in the centre (the TV's own
no-signal message), sometimes several times in a row.

## Setup

- TV: LG (EDID "LG TV SSCR2"), on HDMI-A-2, run at **4096x2160@119.88** (`.config/hypr/monitors.lua`).
- GPU driving it: **RTX 3090** (`0000:43:00.0`, `/dev/dri/card2`). The RTX 2080 (`08:00.0`, `card1`) has no
  display attached.
- koboldcpp runs on both GPUs (on the 3090: about 20.8 GB VRAM, up to ~336 W of 420 W, 60% load).

## What the logs show

- Each flash is a **kernel hotplug** on `card2`: Hyprland's log (`$XDG_RUNTIME_DIR/hypr/*/hyprland.log`)
  shows `Got a hotplug event for /dev/dri/card2`, `Connector HDMI-A-2 disconnected`, `connected`, then two
  modesets (1920x1080@119.88, then 4096x2160@119.88). Hyprland reacts; it does not start it.
- That Hyprland session (since 2026-11-28) had 4 full disconnects, 3 of them on the evening of 2026-12-01.
- At 23:40 a storm: about 18 `change` events on card2 in 23 s (every 0.3 to 4 s), nothing else running.
- No NVIDIA `Xid` errors in `journalctl -k`. PCIe AER messages that evening are on other devices
  (Wi-Fi `05:00.0`, bridge `02:05.0`), not on the 3090.

## Ruled out

- **kortex**: a hotplug came while kortex-shell was idle, and the storm ran with no kortex process alive.
- **matugen**: the storm kept going long after a single matugen run had finished; a config write is one event.
- **GPU load alone**: 3 min at 120 Hz with the 3090 swinging between 1% and 62% (336 W) gave no hotplug.

## Tests so far

| time | mode | 3090 load | card2 hotplugs |
|---|---|---|---|
| 23:40 | 120 Hz | busy | ~18 in 23 s (storm) |
| 23:42 to 23:44 | 59.94 Hz | busy | 0 in 2 min |
| 23:48 to 23:51 | 120 Hz | 1% to 62% | 0 in 3 min |

The flashes come in bursts, so short clean windows prove little either way.

## Leading explanation

The HDMI 2.1 link at 4096x2160@120 runs near its full ~48 Gbit/s, with little margin; a marginal **cable**
(or TV input) drops it now and then, perhaps more readily under heavy GPU load. A dying GPU is less likely (no
Xid errors, no crashes).

## Running now

`~/.local/state/hdmi-watch/watch.sh` (started 2026-12-01 23:53, runs 2 h, detached) logs:

- `~/.local/state/hdmi-watch/hotplug-<stamp>.log`: each DRM kernel event with wall-clock time.
- `~/.local/state/hdmi-watch/gpu-<stamp>.log`: every 30 s the 3090's load, power, temperature and the refresh rate.

Read them side by side: a flash shows as `change ... card2` lines; the GPU line at that minute says what the
3090 was doing. To run it again: `setsid -f ~/.local/state/hdmi-watch/watch.sh`.

## Next steps

1. Read the logs after the run: flashes only at 120 Hz? only while koboldcpp is busy?
2. Swap in a certified **Ultra High Speed** HDMI cable (48 Gbit/s), short; check the TV input supports 4K@120.
3. Meanwhile 60 Hz is the safe mode. Switching (no dotfile change, lost on Hyprland reload):
   `hyprctl eval 'hl.monitor({ output = "HDMI-A-2", mode = "4096x2160@59.94", position = "0x0", scale = 1.0, vrr = 0 })'`
   (`hyprctl keyword` does not work: the config is Lua.) Back to 120: the same with `mode = "4096x2160@119.88"`.
4. If it persists at 60 Hz with a new cable: watch `journalctl -k` for `NVRM`/`Xid` on `0000:43:00.0`.
