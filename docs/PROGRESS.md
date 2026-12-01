# Progress

**FINISHED — no more updates (2026-12-01).** Version 1.0 is the final version. Beat the Caretaker in the Food Hall to win.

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

- **Pool maze**: both wings exit (far end) into a third, bigger maze (21 x 10 cells)
  - In its middle: a **giant abandoned pool hall**: drained pool (shallow steps, deep end with
    murky water), lane rope on the bottom, algae, leaves, bleachers you can climb, diving tower
    with a snapped board, starting blocks, toppled lifeguard chair, broken skylight, tree, vines
  - The pool hall has a door on every side, so it connects the two wings
- **Hollowbrook Mall** (exit at the south of the pool maze): 120 m long, two floors
  - 39 shops (clothing, toys, books, electronics, candy, shoes, records, arcade, sports, pharmacy,
    diner, pets, jewelry, furniture, empty "for lease"), each with a sign (letters missing)
  - Store fronts: open, glass with a door, half-down shutter (walk under), or rusted shut
  - Atrium with broken skylight, 2 stopped escalators, 2 bridges, railings, dry fountain with coins,
    overgrown trees, benches, kiosks, shopping carts, directory board, puddles, a "GRAND SALE" banner
  - One sign still flickers
- Tested by script: everything is reachable (all wings, pool, bleachers, mall, escalators, upstairs shops)

- **Checkpoints and saving**: 9 old lanterns (Grand Hall, stair landing, both wing entrances,
  both wing far ends, pool hall, mall entrance, mall upper floor)
  - Walk up to one: it lights, chimes, and the game saves (checkpoints, last checkpoint, health, items,
    picked-up items, opened doors). Also autosaves health/items every 20 s once you have a checkpoint.
  - Black out -> wake at your last lantern
  - Press **C**: menu of lanterns you've lit -> click one to jump there
  - Title screen **Continue** works; **New Game** asks before erasing a save
  - Tested by script: all lantern spots safe; save -> Continue restores position, health, items, lanterns

- **New intro**: "You wake up to see a dark figure standing at the top of the stairs. But before you
  can talk to them... they phase through the wall." Then you actually see the figure (red eyes) on the
  landing; it turns, drifts into the back wall, and fades (new games only).
- **Old Shotgun** pickup in an empty mall shop (ground floor, north side, around x = 7). Only an item
  for now — it "will come in handy later" (no shooting yet). Saved like other items.

- **Shotgun works**: pick it up (E), choose its slot (1-6 / wheel) to hold it, click to shoot.
  Unlimited shells (counter shows SHELLS ∞), 0.75 s reload, 8 pellets leave holes + dust puffs,
  muzzle flash, recoil, bang + reload sounds. Tested by script: pickup, equip, 5 shots, holes appear.
- **Memory/speed pass**:
  - Textures on the graphics card: ~384 MB -> ~220 MB (bump/roughness layers shrunk to 1024 px;
    color layers stay sharp). Texture files on disk: 46 MB -> 23 MB. JavaScript memory ~60 MB.
  - Drawing work per frame roughly halved (flashlight shadows only when on; still lights and
    the sun only redo shadows when needed): ~4000 draw steps, ~2 million triangles per frame.
  - Shadows after this change were NOT re-checked by screenshot (user said skip).

- **Endless Stairway** (secret): an old staff door, left open a crack, in the back corner of an empty shop on the
  mall's ground floor (south side). Behind it: a short hallway into a giant pastel shaft of stairs.
  - Stairs spiral up around the walls. It LOOKS endless (pink haze hides the ends) but it's 4 laps up and 4 laps
    down (16 m per lap): a checkerboard floor at the bottom, a ceiling at the top. A long staircase bridge crosses the middle.
  - Floating stairs that make no sense: upside-down, sideways, straight up, a door frame standing alone
  - Doors painted on the walls (press E). Only the lap you came in on has the real door and a lantern,
    so you can get lost going up or down. Lantern = new checkpoint "Endless Stairway".
  - Tested by script: walk 3 laps up, 5 laps down, across the bridge — smooth, no falling off edges
- **Food Hall** (final boss arena): on the TOP lap of the stairway, the painted door on the blue (east) wall is real.
  A hallway leads to a huge abandoned food court: a balcony all the way around, a grand staircase down to the floor,
  8 food stalls (signs missing letters), tables and chairs (some knocked over), a broken skylight, a buzzing pink
  "FOOD HALL" sign, and a round stage with claw marks where the boss will be. Lantern checkpoint "Food Hall" at the door.
  - **6 machine guns** on little balconies (2 north, 2 south, 2 east), all aimed at the staircase. They don't shoot yet;
    they're saved in the code (food.guns: each has the turning part and the muzzle) for the boss fight later.
  - Tested by script: shop -> 4 laps up -> real door -> food hall -> down the stairs -> stage; ceiling stops you at the
    top; bottom floor walkable; can't fall off balconies or the stair sides; all gun balconies reachable.
- **FINAL BOSS: The Caretaker** (the dark figure from the intro). Beating him WINS THE GAME.
  - Sleeps curled up on the food hall stage. Step onto the grand staircase -> he wakes with a roar, boss health bar appears.
  - A 3 m shadow monster: red eyes, horns, very long arms with bone claws, torn robe, floats, trails dark smoke.
  - Chases you ANYWHERE: floats straight at you through walls, floors, ceilings. Faster than walking, slower than
    running. Sometimes fades out and reappears behind you; if you're far away he hurries / teleports behind you.
  - Claw swipe = 18 damage. Shotgun pellets hurt him (150 health = about 20 point-blank shots); a good hit makes him
    flinch and can cancel a swipe. At half health he gets furious: faster, swipes quicker, teleports more.
  - The 6 machine guns track you while he's awake and FIRE whenever you're on the grand staircase (bursts, tracers,
    about 5-8 damage a second). A short "clack" warning before they start.
  - You black out -> wake at your last lantern, he goes back to sleep on the stage at full health.
  - He dies -> dissolves into smoke -> "YOU ESCAPED" ending screen (time played, Keep exploring / Title screen).
    Saved: he stays dead, and the front door is open.
  - Tested by script: wakes on the stairs, guns hit you, chase from 83 m away (he was behind you within 4 s),
    killed in 21 shots, ending screen shows, saved as beaten.
- **Saving got better**: the game now saves your exact spot (not just the last lantern) every 5 s and when the page
  closes or reloads. Continue puts you right back where you were. Works without lighting any lantern.
  The game always uses port 5190 now (saves are tied to the address). Tested by script.

- **Video recorder**: press R to record, R again to stop; saves "Grimhollow Manor alpha test" to Downloads.
- **Continue after pause**: keeps trying to grab the mouse back for ~2 s after Esc.

## Untested (on a real computer)
- Video recorder (R) and the pause/continue fix
- How smooth it runs (frames per second). If slow, press G for "fast" graphics.
- Walking over rubble piles, going into the side rooms

## What to test
- Find the secret door in the mall (empty shop, ground floor, back wall). Climb the stairway — does it feel endless?
- Play a bit, reload the page, press Continue: are you back on the same spot?
- Climb to the top of the stairway, find the real door, explore the food hall. Look at the machine guns.
- Get the shotgun first! Fight the Caretaker: is it too easy / too hard? Are the guns too strong? Run away across the mansion.
- Light some lanterns, press C and jump between them; quit, reload the page, press Continue
- Explore the pool maze, the pool, and the mall (both floors, escalators, shops)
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

## Ideas that were never built (project is finished)
- Memory/speed for adding lots more: only load areas near the player; KTX2 compressed textures
  (free tool) to cut texture memory ~4x; merge more small pieces to cut draw steps
- Shotgun use (story says it comes in handy later)
- Who is the dark figure? (the Caretaker?)
- Climbing / vine swinging
