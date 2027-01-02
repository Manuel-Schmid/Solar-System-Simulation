# Solar System Simulation

Fly through the real Solar System, travel in time, break it, and put it back together.

Everything is where it really is: the simulation starts with the positions of today and then calculates the gravity between all bodies. Change a mass, stop a planet or turn Jupiter into a star, and the others react.

![Saturn](docs/saturn.jpg)

| | |
|---|---|
| ![Spaceship at Earth](docs/ship.jpg) | ![The Sun as a black hole](docs/blackhole.jpg) |
| ![Jupiter seen from Io](docs/io.jpg) | ![Size comparison](docs/sizes.jpg) |
| ![Under the northern lights](docs/aurora.jpg) | ![The Milky Way](docs/galaxy.jpg) |
| ![Hyperspace jump](docs/jump.jpg) | ![Overview](docs/overview.jpg) |

## Run it

```
npm install
npm run dev
```

`npm run build` creates the website in `dist`, `npm test` checks the physics.

## What you can do

- **Look around**: Sun, 8 planets, 5 dwarf planets, 21 moons, 4 comets, asteroid belts, ISS, Hubble, James Webb and the Voyager probes
- **Travel in time**: pick any date, run forwards or backwards, from real time to 4 years per second. Real eclipses throw their shadow on the right day
- **Land** on planets and moons: watch the sunrise on Mars, Jupiter above the mountains of Io, or stand under the northern lights at night
- **Zoom out** past the edge, to the nearest stars and on until you see the whole Milky Way
- **Explore**: guided tours and moments like the Moon landing, Halley's visits or the great conjunction, a flash of light that crosses the system at its real speed, cuts through the inside of planets, and a mode to just sit back and drift
- **Sandbox**: change mass and speed, make stars and black holes, throw in new planets, or try one of ten "What if" experiments. Crash Mars into Earth and watch a new moon form from the debris
- **Spaceship**: fly yourself, by autopilot or with a hyperspace jump, scan worlds for your logbook, shoot asteroids, race through gates around Saturn, or switch on real physics and try to reach an orbit
- **Compare sizes**, take **photos**, show the **gravity grid**, **Lagrange points**, **constellations** and **forces**
- There is a secret key

## Keys

| Key | |
|---|---|
| `0` - `9` | Sun, planets, Pluto (`Alt`: from above) |
| `C` `J` `X` | Sun, James Webb, whole system |
| `Y` | land on the selected body |
| `E` `Shift` | follow or release the body, keep the angle to the Sun |
| `Space` `←` `→` `Backspace` | pause, slower, faster, turn time around |
| `O` `I` `V` `T` `G` | orbits, names, forces, trails, gravity grid |
| `K` `L` `Q` `U` | constellations and sky grid, real light, quality, unit of distance |
| `S` `F` `N` `M` `.` | selected body: slower, faster, half mass, double mass, turn into a star |
| `Ctrl Z` `P` | undo, repair everything |
| `/` `H` `?` | search, hide the interface, help |
| `Enter` | get into the ship, or out of it |

In the ship: mouse steers, `W` `S` thrust, `A` `D` roll, `Shift` boost, `Space` brake, `Tab` next target, `R` autopilot, `J` jump, `F` scan, click or `Q` fire, `B` cockpit, `G` real physics.

`/realistic` shows everything at its true size, `/cinematic` hides all lines.

## How it works

- `src/sim`: the physics, without any graphics. Start positions from orbital elements, a 4th order symplectic integrator, the Moon from lunar theory. Tested against real events
- `src/render`: three.js scene. Planets, air, rings, the Sun and the black hole are custom shaders
- `src/modes`: spaceship, landing, tours, size comparison, photo mode
- `src/ui`: the interface

Planets are enlarged 20 times by default, otherwise you would not find them. You can change that in the view settings. Their moons are moved outwards so they stay clear of the enlarged planet. The Sun grows at most 15 times.

## Credits

- Planet maps: [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0). Dwarf planets other than Pluto are imagined
- Maps of moons and Pluto, Milky Way, ISS, Hubble, Voyager and relief of the Moon: NASA
- Stars and constellations: [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn (BSD)
- Orbital elements: [NASA JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
- Gorilla: [hendrikReyneke](https://sketchfab.com/3d-models/gorilla-d8df49f051224c1880d061bca05f7ff4) (CC BY 4.0)
