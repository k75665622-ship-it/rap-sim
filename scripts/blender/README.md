# RAP LIFE — Blender production pipeline

This folder contains the first Blender-authored environment asset generator.

## First district: Accra-inspired commercial street

- Script: \`scripts/blender/generate_ghana_district.py\`
- GLB output: \`public/assets/world/ghana/accra_street_district.glb\`
- Editable Blender file: \`public/assets/world/ghana/accra_street_district.blend\`
- Scale: 1 unit = 1 metre
- Test tile: 60 m × 60 m
- Visual references: Ghanaian roadside shops, chop bar, mobile-money kiosk, provisions store, barber, phone accessories, boutique, cold store, recording studio, open drains, utility poles, water tanks, roadside stall and tropical trees.

The district is an art-direction prototype, not a claim to reproduce a specific real street. Shop names and signage are fictional.

## Requirements

- Blender 4.2 LTS or newer with the glTF 2.0 exporter enabled (included with standard Blender distributions).
- The generator uses Blender's built-in Python API only.
- No external Python packages are required.

## Run it

From the repository root:

\`\`\`powershell
blender --background --python scripts/blender/generate_ghana_district.py
\`\`\`

Or open the script in Blender's **Scripting** workspace and click **Run Script**.

If the \`blender\` command is not on PATH, run the script from Blender's UI or use the full path to \`blender.exe\`.

## Hybrid art workflow

1. Run the script to create the first pass.
2. Open \`public/assets/world/ghana/accra_street_district.blend\`.
3. Inspect the street at eye level and from above.
4. Adjust building proportions, shop signs, roof details, material roughness and prop placement.
5. Re-run the script when you want to regenerate the procedural base. Save manual polish into a separate copy or update the generator so it is not overwritten.
6. Export the GLB and inspect it in the game.

## Runtime integration policy

The existing game already builds its world in \`src/world/build.ts\` and \`src/world/layout.ts\`. This asset is deliberately kept separate from those systems for the first review. Do not overlay it on the existing procedural city in production yet: that would duplicate roads and buildings.

The next integration task is to add a feature-flagged GLB loader and replace one matching procedural test tile only after checking the actual layout coordinates, collision boxes, door markers and mobile performance. Preserve the existing procedural city as a fallback.

## Mobile performance guardrails

- Keep the first district's visible geometry and materials lean; reuse meshes/materials.
- Avoid large unique textures and expensive transparent effects.
- Use baked/static lighting in the exported asset; runtime lighting remains controlled by the game.
- Test on a real Android device before expanding the asset footprint.
- Prefer instancing/reuse for repeated street furniture and vegetation.
