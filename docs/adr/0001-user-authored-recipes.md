---
status: accepted
---

# Recipes are user data, not built into the app

Flowsheet has no built-in Recipes. Every Recipe is data that the user enters, and Presets (such as vanilla Minecraft or Create) are ready-made Recipes in that same form. The app exists to design modded factories, Create first. Keeping all Recipes as user data means modded Recipes work exactly like vanilla ones, with no code tied to an edition, game version, or mod.

## Considered Options

- **Build in vanilla Recipes per edition and version.** Rejected. Mods would then be second-class, and every game update would mean a code change.
- **Import Recipe files from mods and datapacks.** Not chosen for now. Each mod, and each recipe type within a mod, uses its own file format, so every format would need its own importer.
