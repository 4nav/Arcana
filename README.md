# Arcana

A pixel-art spellcasting game built from scratch, where you draw runes to cast magic and navigate your final examination at a school of wizardry and witchcraft.

**[Play Arcana](https://arcana-eight-nu.vercel.app)**

## Features

- **Custom game engine:** Built entirely from scratch using TypeScript and HTML Canvas. No Unity, Godot, Phaser, or other pre-existing game engine.
- **Gesture-based spellcasting:** Draw magical runes with your mouse to cast spells.
- **Rune recognition:** Custom gesture recognition using resampling, normalization, and template matching, adapted from the $1 Unistroke Recogniser.
- **Interactive environment:** Cast spells to manipulate objects in the dungeon, light torches, and more.
- **Pixel-art world:** Custom rendering, tilemaps, sprites, animations, and visual effects.

## Running Locally

```bash
git clone https://github.com/4nav/arcana
cd Arcana
npm install
npm run dev
```

## How It Works

Arcana does not use a pre-existing game engine. Its engine was implemented from scratch using TypeScript and HTML Canvas, including:

- Game loop and frame updates

- Rendering and sprite animation

- Entity and object management

- Collision detection and player movement

- Input handling and game-state management

The rune recognition is based on the $1 Unistroke Recogniser.

Built for Hackclub Terra W6 (WOOHOOO HALFWAY DONE!)
