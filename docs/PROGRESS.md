# Progress

## Done
- Project set up (Three.js + Vite, port 5190)
- Title screen: 3D mansion in a storm (rain, lightning, fog, moon), menu buttons
- **Grand Hall** (main room), styled after the user's reference photo:
  - Giant hall (18 m wide, 44 m long, 12 m tall) with realistic Poly Haven textures
  - Fancy arched doorways with round fanlight windows and gold trim, carved double doors
  - Caved-in ceiling: plaster falling off, wooden lath strips, broken beams, holes to the sky
  - Floor buried in rubble (thousands of plaster chunks, wood sticks, broken molding)
  - Peeling plaster patches, water stains, vines hanging down and crawling in from the garden
  - Sunbeams, floating dust, soft shadows in corners (AO), slight glow (bloom)
  - 4 side rooms through the arches (one has an open door to an overgrown garden)
  - First-person walking: WASD, Shift run, Space jump, F flashlight, E try doors, G graphics high/fast
  - Intro text after "New Game"

- **Grand staircase** at the end of the hall (hall is now 60 m long, 16 m tall):
  - Central flight up to a landing, splitting into two flights up to two balconies
  - Abandoned look: torn red carpet, missing/leaning railing posts, a broken railing gap,
    two snapped steps, rubble on every step, fallen chandelier with crystals everywhere,
    broken back windows with daylight and bushes, sheet-covered furniture
  - Real climbing: walk up stairs, stand on landing/balconies, railings stop you, you can fall
- **Health**: bar top-left. Falls from high up hurt a little (balcony jump = about 22 health).
  At 0 you black out and wake by the front door.
- **Inventory**: 6 slots at the bottom (keys 1-6 or mouse wheel). Flashlight in slot 1.
  - Star Key on the right balcony
  - Star Key opens the little door under the LEFT stairs
- **Faster loading**: room build went from ~3.9 s to ~0.8 s; textures download during the title screen

- **Upper-floor maze wings**: both balcony doors are now open, each leading to its own wing
  - Each wing: 9 x 12 grid of 6 m cells (54 m x 72 m) = 108 cells, made by a maze generator
  - Long look-alike halls (all the same green), big rooms, small rooms, dead ends, a few loops
  - Furniture: sheet-covered lumps, toppled chairs, tables, wardrobes, paintings, fake locked doors (press E)
  - Landmarks: grand piano (right wing), giant broken statue (left wing)
  - Tested: every cell in both wings can be reached; can't walk into the maze from downstairs

## Untested (on a real computer)
- How smooth it runs (frames per second). If slow, press G for "fast" graphics.
- Walking over rubble piles, going into the side rooms

## What to test
- Go through both balcony doors and explore the mazes (use the flashlight). Do they feel confusing enough?
- Can you find the piano and the statue?
- Climb the staircase to both balconies; find the Star Key
- Use the Star Key on the little door under the left stairs
- Jump off a balcony (you should lose health)
- Does the game load faster now?
- Click New Game, read the intro, click to begin
- Walk around, go into all 4 side rooms, walk up rubble piles, jump
- Press E at the doors at each end and in the side rooms
- Press F in a dark side room (flashlight)
- Does it look like the photo? What should change?

## Next ideas
- Climbing / vine swinging
