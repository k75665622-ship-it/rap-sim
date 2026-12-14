# Real 3D cars for RAP LIFE

Put a `.glb` file in this folder and list it in `manifest.json`. The game uses it
instead of the built-in shape. Cars with no model (or a broken file) keep the
built-in shape, so nothing breaks.

```json
{
  "cars": {
    "huracan":  { "file": "models/huracan.glb", "length": 4.5 },
    "super":    { "file": "models/supercar.glb" },
    "sedan":    { "file": "models/sedan.glb", "paint": ["paint", "body"] }
  }
}
```

**Key** = a catalog car id (`hilux`, `range_rover`, `huracan`, `ferrari_sf`, …:
that car, and only that car) or a body kind (`sedan`, `hatch`, `suv`, `pickup`,
`minibus`, `taxi`, `coupe`, `super`, `wedge`: any car of that kind that has no
model of its own).

Used for: your own car, test drives, and the dealership's display cars. Street
traffic keeps the light built-in shapes (a street full of detailed models would
be too heavy for phones).

## How to make the model

- Format `.glb`, under about 5,000 triangles and under about 1 MB. Keep textures
  small (512px) or use plain colours.
- The car faces **+z** (Blender export default; set `"forward"` if not).
  The game rescales it to `length` metres (default: the body kind's length) and
  puts it on the ground, centred.
- Name the wheels so they contain `wheel` (or `tire`): `Wheel_FL`, `Wheel_FR`,
  `Wheel_RL`, `Wheel_RR`. They then spin, and the front two steer. Each wheel
  can be anywhere; the game pivots it about its own centre.
- Give the painted body a material named `paint` or `body`: that is the part
  that takes the car's colour. Other materials (glass, trim) are left alone.
