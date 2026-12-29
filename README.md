# Tactical Strike 3D — Operation Nightfall

A self-contained, browser-based 3D tactical third-person shooter. Infiltrate Blacksite Echo, fight through three fortified sectors, and eliminate Warlord Viper.

Everything runs locally: Three.js is vendored, all models and textures are generated procedurally, and sound effects are synthesized with the Web Audio API. No build step or network access is required at runtime.

## The Operation

| Sector | Location | Hostiles | Notes |
| --- | --- | --- | --- |
| A | Checkpoint | 4 | Grunts + a rusher in light cover |
| B | Relay Depot | 6 | QRF with a heavy gunner among shipping containers |
| C | Command | 5 | Warlord Viper (HVT, 420 HP) + 4 guards |

Clear every hostile in a sector to unlock the gate to the next one. All 15 hostiles must be neutralized to complete the mission; going down ends the operation with a defeat report. Results are graded S–D on score, accuracy, and clear time.

### Gameplay systems

- **Combat** — twin-weapon loadout (VK-7 carbine + sidearm), aim-down-sights, crouch/cover, sprint, tactical dash, frag grenades, reload, headshots, hit markers, damage floaters.
- **Enemies** — grunts, melee rushers, armored heavies, and the Viper boss (enrages below 50% HP). They take cover, flank, call out contacts, and drop health/ammo/armor pickups.
- **Survival** — regenerating armor, destructible cover-aware fights, health/ammo crates placed around each sector.
- **HUD** — objective tracker, live tactical minimap, compass, vitals, weapon/ammo, ability cooldowns, enemy health bars, and an HVT health bar in Sector C.
- **Presentation** — animated menu camera, sector banners, kill feed/toasts, night-time lighting with searchlights, particle/tracer/blast effects, and pause / victory / defeat screens.
- **Input** — keyboard + mouse with pointer lock, plus full touch controls (virtual joystick, drag-to-aim, fire/ADS/reload/frag/dash/swap buttons) on phones and tablets.

## Controls

### Desktop

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | Move |
| Mouse | Aim |
| `Shift` | Sprint |
| Left mouse | Fire |
| Right mouse | Aim down sights |
| `R` | Reload |
| `G` | Frag grenade |
| `Space` | Tactical dash |
| `C` / `Ctrl` | Crouch / take cover |
| `1` / `2` / `Q` | Equip rifle / pistol / swap weapon |
| `M` | Mute / unmute audio |
| `Esc` / `P` | Pause / resume |

### Touch

- Left virtual joystick to move (push fully to sprint).
- Drag on the right side of the screen to aim.
- On-screen buttons for fire, aim down sights, reload, frag grenade, tactical dash, and weapon swap.
- Pause button at the top-right of the HUD.

## Running locally

The game uses ES modules, so serve the folder over HTTP rather than opening `index.html` directly:

```bash
python3 -m http.server 3002
# then open http://localhost:3002/
```

On the OMGithub runtime, `./start.sh` launches the built-in development server on port 3002.

## Project layout

```
index.html          Screens, HUD markup, and module entry point
css/style.css       Menu, HUD, modal, and responsive/touch styling
js/game.js          Game loop, combat, AI, objectives, input, HUD logic
js/world.js         Procedural battlefield, colliders, gates, sector metadata
js/models.js        Procedural operator / enemy models and weapon rigs
js/audio.js         Web Audio synthesized SFX and ambience
js/util.js          Math, material, and collision/raycast helpers
vendor/             Locally bundled Three.js + license
fonts/              Locally bundled Orbitron / Rajdhani / Share Tech Mono
```

## Credits

- [Three.js](https://threejs.org/) — MIT license (see `vendor/THREE-LICENSE.txt`).
- Fonts — Orbitron, Rajdhani, and Share Tech Mono via Google Fonts (SIL Open Font License).

---

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/rjohnmark820-code/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?style=for-the-badge&logo=github)](https://github.com/rjohnmark820-code/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/rjohnmark820-code/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/rjohnmark820-code/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/rjohnmark820-code/PlayGround).
- 🛠️ [Check build runs](https://github.com/rjohnmark820-code/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/rjohnmark820-code/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/rjohnmark820-code).
- 🌍 [Create with OMGithub](https://go.ondev.store/).

<!-- omgithub:readme:end -->
