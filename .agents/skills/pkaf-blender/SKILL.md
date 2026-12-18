---
name: pkaf-blender
description: Create, update or verify Blender landmark assets in Peta Kampung Al-Falah (PKAF) with official Blender Lab MCP and the existing Three.js map. Use for landmark geometry, GLB placement, materials, selection and fallback issues.
---

# PKAF landmark workflow

Work from the project root containing src/map/mountKampungMap.js. Check blender/README.md and the target's loader, references and existing source before changing an asset. For web-only work reuse the available GLB.

## Blender

Use the official local Blender Lab MCP for authoring. Inspect the active scene and file first. The session may still be named probe.blend even when a landmark is active. Preserve open work and export only the intended collection or isolated scene. Check the image nodes and packed textures in Material Preview. Store editable files under blender/scenes and runtime GLBs under public/models. Keep cameras, studio lighting and render floors out of map exports. Never expose MCP to website visitors.

For Al-Falah, the native shell in src/map/mosqueLod4.json and the interpreted entrance in src/map/mosqueAnnex.json feed both the Blender generator and the selection shell. Use blender/scripts/finish_mosque.py only on a fresh generator output. Do not overwrite manual edits during a website fix.

## Placement and verification

- Use localProject(origin) and the asset's geographic pivot. Blender east/north/up becomes Three.js east/up/minus north on Y-up export. Apply yaw and scale once.
- Keep source identifiers and separate LoD4 coordinates from photo-based dimensions. For shared rows clip only the occupied portion after load. Preserve GIS fallback on load failure.
- Verify the rendered model in the running site. Click a visible mesh away from its marker, test the category filter, selection highlight and close action. Check lighting and resource disposal. Keep 2D and resident data independent.
- Run relevant node tests, npm test and npm run build. Report which checks actually ran and any gaps.
