# Grimhollow Manor — Game Plan

## Story
During a storm you take shelter in an old abandoned mansion. The front door slams and locks.
The mansion is far bigger inside than outside, and the rooms seem to move. Someone still lives here.

**Goal:** Find the **8 Gate Keys**, unlock the giant front door, and escape.
**Length:** Should take hours to beat (each wing ~30–60 minutes).

## The mansion
**Grand Hall** — the hub. Huge staircase, the locked front door.

| Wing | What's there | Key puzzle |
|---|---|---|
| Library | Tall shelves, ladders, secret passages | Pull the right books to open a hidden room |
| Kitchen & Cellar | Dark basement, barrels, old furnace | Light the furnace to melt ice off the key |
| Greenhouse | Overgrown plants, broken glass, fountain | Water the giant plant so it grows into a bridge |
| Attic & Clock Tower | Dusty boxes, giant gears | Set the clock to the right time to open the vault |
| Ballroom | Huge dance floor, fallen chandeliers | (to design) |
| Bedrooms | Many look-alike rooms | (to design) |
| Chapel | Stained glass, organ | (to design) |
| Flooded Basement | Water, floating crates | (to design) |

Wings unlock in order: tools from one open another (crowbar from Kitchen opens the Greenhouse).
Backtracking: later tools open locked spots in earlier rooms.

## Very confusing
- Giant rooms with ceilings too high for the flashlight to reach
- GIANT stairways everywhere: splitting, crossing, twisting, some leading nowhere
- Weird stairs: going up can drop you in the basement; some go sideways/upside down
- Look-alike hallways
- Landmarks (broken chandelier, giant clock, fallen statue) to learn your way
- Map fills in only where you've been; find map pieces
- At midnight (in-game clock) some doors lead to different rooms

## Very abandoned
- Holes in floors and walls, missing stair steps
- Fallen chandeliers, tipped furniture, ripped curtains, sheets over chairs
- Dust in the air, cobwebs, cracked windows, moonlight
- Rain leaking in, puddles
- Roots and GIANT vines taking over
- Half-collapsed rooms where you can see down two floors

## Moving around
- Swing on giant vines
- Climb vines, bookshelves, ladders, pipes
- Jump missing stairs and between balconies
- Slide down banisters and fallen beams
- Ride dumbwaiters and chandeliers on chains
- Drop through floor holes as shortcuts

## Other features
- Flashlight with batteries
- Inventory: keys, tools, notes
- Diary pages tell the family's story
- The Caretaker: tall creepy figure that roams. If it sees you, run and hide (closets, beds, curtains).
  Gets faster later in the game.
- Secret passages behind paintings and fireplaces
- Collectibles: diary pages, treasures, secret rooms
- Saving at old candles/clocks

## Endings
- **Escape (built):** beat the Caretaker, the final boss in the Food Hall -> "You Escaped" ending screen.
  (Replaces the old "8 keys" plan; the user decided beating the boss wins the whole game.)
- **Secret ending:** find every diary page, learn the secret, free the Caretaker

## Realistic look
- CC0 textures (Poly Haven, ambientCG) for wood, stone, wallpaper, dirt
- CC0 models for furniture/statues
- Soft shadows, moonbeams, dust in light, flashlight glow, fog, moody colors
- Performance: load only nearby rooms, test speed often
- Approach: gameplay in plain shapes first, then realistic test on ONE room, then everywhere

## Build order
1. Title screen ✅
2. Walk, jump, flashlight in one big room ✅ (Grand Hall, styled after reference photo)
3. One giant staircase room to test scale
4. Climbing and vine swinging
5. Abandoned look test (textures, dust, cobwebs, moonlight) on one room
6. Grand Hall + first wing connected
7. Pick up items and keys, inventory
8. Build the 8 wings one at a time, each with puzzles
9. Confusing tricks: look-alike halls, weird stairs, map
10. The Caretaker and hiding spots
11. Story notes, endings, sounds, saving
