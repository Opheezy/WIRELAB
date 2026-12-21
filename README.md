# WireLab

A local-first electrical trade school practice board. The opening wall contains six fixtures, four duplex receptacles, three switches and a simulated breaker panel. It starts unwired and powered off.

## Launch

Open `index.html` in a modern desktop browser, or run `node serve.mjs` in this folder with Node 22 or later and visit **http://127.0.0.1:4173/**. The HTTP launch gives projects a consistent browser storage origin. No install, package manager, database, credentials or build step is required.

## First exercise

1. Open the upper-left workshop menu and choose **Guided practice**, then **First circuit**. The assignment is to control L1 with S1.
2. Select **Cable**, choose a Romex or BX cable, tap a source component, tap optional bends, then tap the destination. A newly routed cable has open ends. Single conductors are there for sandbox experiments.
3. Tap a component, choose **Wire and splice by hand**, then drag each bare end onto its terminal. Do the same at the other end of the cable. Multiple ends on a splice terminal share one net.
4. Tap **Guide** for the next suggested connection. Use **Test** to grade the current board. Turn on simulated power, then tap S1 on the wall to operate it. With power off, tapping S1 opens its inspector.
5. For a worked example, use **Solver**. Specify a controller for each load, generate the proposal, reveal its routes and terminal assignments, and open a powered copy. Switch the copy between Physical wall, Cable routing, Connections and Schematic. Undo on the copy restores the previous wiring. The original remains in Saved projects.

**Practical exam** starts the same assignment without hints. **Troubleshooting** starts from a circuit with a deliberately disconnected conductor. Both can be repaired and graded in the workbench.

## Junction box exercise

Open the workshop menu, choose **Guided practice**, then **Wire a light through a junction box**. The strip above the wall shows one step at a time and its button picks up the right tool. **Junction box · cables already run** skips to the splices. **Troubleshooting → Junction box · one loose end** starts with power on, a dark light and a fault inside the box. Its hints appear only when you ask.

1. Place the box, then run a cable to it from P1, S1 and L1. Use 14/3 Romex for S1 and 14/2 for the others.
2. Open each device and drag its bare ends onto the terminals. S1 does not need a neutral, so tap its white wire and choose **Cap as spare**.
3. Tap the box lid. Labels show which cable each end belongs to. Drag one bare end onto another to gather them, and drag more onto the group.
4. Choose a cap that holds that many wires, then circle clockwise on the dial or on the cap itself. Three quarters of a turn seats it. **Tighten cap** does the same with one tap. A green check marks a finished splice.
5. Close the lid, turn on power and tap S1. Power, switches and lights are also live at the top of the open box.

Switches, lights, receptacles and the panel have room for splices too. Open one with **Wire and splice by hand** and cap wires that pass through it, such as the neutrals in a switch box.

You can tap one end and then another instead of dragging. A seated cap locks its wires. Circle counter-clockwise, or use **Remove cap**, to take it off. Undo covers wiring and layout. It skips power, switches, breakers and lids, so one undo after a test takes off the last cap.

## 3-way and 4-way switches

**Guided practice** has lessons for a light controlled from two places with 3-way switches, and from three places with a 4-way between them. Power runs to the common of the first 3-way. The black and red wires of the 14/3 carry the travelers. The common of the last 3-way feeds the light. Cap the white neutrals together in each switch.

On your own wall, set a load's control to **From several places** in Solver and pick the switches. Test then checks that every flip of any switch changes the light.

Cables are named as on the jacket: 14/2 Romex has black and white, 14/3 adds red, and both include a ground, drawn green.

## BX

BX is armored cable, wired here the way the shop does it. **BX 14/2** has black and white, **14/3** adds red, and **14/4** adds blue. There is no ground wire inside: the armor joins one box to the next, and a copper wire grounds each device to its box. Cable that touches the panel or a disconnect gets a green ground inside automatically, and Test fails a board that lacks it. Bushings, connectors and the copper wire from each device to its box are put on for you. A junction box shows a **Box ground** screw once BX runs to it.

Pick Romex or BX under **Wire it with** in Circuit solver, or on the shop plan. The shop plan holds BX to the same clean-wiring rules as Romex, and can use 14/4 to carry two travelers with a hot and a neutral. If the cables on the wall are the other kind, a plan replaces them. Walls that mix both can be wired by hand, but a plan uses one.

Whether armor alone may serve as the ground on a real job depends on the type of cable and the local code. Ask your instructor. WireLab does not check it.

## GFCI receptacles and disconnects

A **GFCI receptacle** has two pairs of terminals. Land the feed on LINE. Anything wired from LOAD is protected and goes off with it. Anything passed on from LINE is not protected. With power on, open a GFCI to press **TEST** or **RESET**, or open any load and choose **Simulate a ground fault here** to see what trips. If no GFCI is ahead of that load, nothing does.

Wiring mistakes behave as they do on the job. A GFCI fed on its LOAD terminals will not set. It trips when a protected load takes its neutral from LINE, when a neutral touches ground after it, or when LINE and LOAD are tied together.

A **disconnect switch** opens the hot to whatever is wired after it. White wires are capped together inside. With power on, tap it to turn it off or on.

With one GFCI, one disconnect, or one of each, the board is set up the usual shop way: the disconnect comes first, then the GFCI, and every light, switch and outlet is on its load side. **Circuit solver** says so under Whole board. Tap **Choose the parts myself** to change it. Walls with choices already made keep them, wiring already on a wall is asked about instead of changed, and a wall with two GFCIs is left for you to divide.

When choosing yourself in **Circuit solver**, mark the loads that need GFCI protection and the loads each disconnect shuts off. The solver feeds them from the LOAD side of the nearest suitable GFCI or from the disconnect, and leaves everything else ahead of it. Test checks both.

## Dimmers and photocells

A **dimmer** wires like a single-pole switch, with constant hot on Hot in and the lights on To light. With power on, tap it to turn it on, then slide its brightness. It is for lights only: Test and the solver refuse a receptacle on a dimmer. Real dimmers need bulbs marked dimmable, and both carry a wattage limit. Neither is modeled, and there is no 3-way dimmer.

A **photocell** turns its lights on when it is dark. It has three wires besides ground: hot in, its own neutral, and the switched wire to the lights. Without the neutral it never works, and Test says so. With power on, tap it to cover its eye, as you would to test one in daylight. Put either one in a switch group by itself. A photocell with a switch or a timer ahead of it is not supported by the solver.

## Outlets

The outlet you place tells the solver how to feed it. The parts bar calls them Full hot, Full switch, Half-hot and GFCI:

- **Outlet (full hot)** is always powered. There is nothing to choose.
- **Outlet (full switch)** has both halves on a switch.
- **Half-hot** has its top half on a switch and its bottom half always hot.
- **GFCI** is always powered unless you put it in a switch group.

If the wall has one switch, or one complete 3-way or 4-way set, switched outlets use it. With more than one, the solver asks which switch, and nothing else. Change the type of an outlet from its sheet under **Device in this box**. Walls saved before these types existed are sorted when opened: an outlet on a switch becomes full switch, any other becomes full hot.

## Half-switched receptacles

A half-switched (half-hot) receptacle has the tab broken off on its brass side, so it has three terminals besides ground: **Top · SW** for the switched hot, **Bottom · hot** for constant hot, and one **Neutral** shared by both halves. Put it in a switch group in Circuit solver, and its switches work the top half while the bottom half stays live. The solver feeds it with one 14/3 from the switch box when it can: black to the bottom, red to the top.

Each half has its own ON or OFF tag and its own glow, and flipping the switch says "R1 top half is live" or "dead". Test fails if the bottom half ever loses power.

## Smoke alarms

A **smoke alarm** is a 120 V hardwired type with Hot, Neutral and Signal connections. Run 14/2 to the first alarm, then 14/3 from alarm to alarm, with the red wires on Signal. With power on, open any alarm and press **TEST**. Every powered alarm joined to it sounds. One that is not linked stays quiet.

Test fails alarms that are not all interconnected, a signal wire tied to hot, neutral or ground, linked alarms on different circuits, an alarm that a switch can turn off, and an alarm that goes off when a GFCI trips.

With one disconnect and alarms on the wall, the solver asks once whether they stay on or go off when it is off. Change the answer under **Smoke alarms** in Circuit solver. Test then holds the wiring to it. Linked alarms go on and off together. Real homes usually may not have a switch that turns the alarms off. The solver keeps all alarms on one circuit and links them in one unbroken 14/3 run. Other boxes on that circuit can still share power with them.

The ground lands on the box. Battery backup and where alarms are required are not modeled.

## X-ray

Tap **X-ray**, then pinch or scroll to zoom in, or use **Wall**, **Wires** and **Copper**. At first the wall looks normal. Closer, the jackets and covers clear to show the colored wires running from terminal to terminal. Closer still, the insulation opens to show copper with electrons moving in it. Tap a wire to see its job, what it is doing now, and why its color matters. A ground wire can show what happens when a hot wire touches metal.

The current is worked out from the board's own wiring, so opening a switch stops the electrons, and a live wire with no current still glows. Faster dots mean more current. Each light and receptacle draws its VA from the board rules. Turn off **Outlets in use** to see receptacles with nothing plugged in.

House wiring is AC. The usual picture shows one half of a cycle, when electrons leave on the hot and return on the neutral. **Back and forth (AC)** shows them reversing. Electron size, number and speed are not to scale. The ground fault is an illustration and does not change the board.

## Boxes and cable runs

Every device is mounted in its box. Lights, smoke alarms and pass-throughs use a steel octagon box. Each switch and receptacle uses a single-gang box. Knockouts line the rim of each box, and a cable enters through a free one with a clamp. Runs keep to their own lanes, go around other boxes and follow any bends you tap. Where two must cross, one is drawn clearly over the other. **Cables** view shows the empty boxes for planning a rough-in. Sharing one 2-, 3- or 4-gang box between devices is not modeled yet.

## How the solver plans power

The solver plans a board the way an electrician would. It brings power from the panel once for each branch circuit, then passes it on from box to box. Only boxes with constant hot, neutral and ground can pass power on: receptacles and lights that are always on, the feed side of a switch, and pass-through boxes. Switched wires and travelers never feed anything else.

It decides in this order: electrical correctness, switch behavior, fewest home runs, shortest cable, then fewest bends and crossings. Box space is respected throughout. The best few plans are laid on the wall and compared, and the winner is tested in every switch position. A plan that fails is rejected.

**Optimize for shop** uses the white wire as a traveler when a cable has no neutral, which saves cable. Any white working as a traveler is marked with black tape automatically, in the box, in Connections view and in X-ray. **Panel feeds first** in the shop plan picks the box the panel feeds; left alone, the plan uses the least cable.

**Box fill** is not checked unless you turn it on in Circuits and rules. The number of knockouts still limits how many cables a box takes.

**Panel power** is automatic: the panel feeds a project of any size, and the solver uses one feed unless a rule asks for more. This is for practice boards only. Real circuits have limits, so switch it to breaker limits to plan with them.

**Circuits and rules**, inside Circuit solver, holds every assumption: breaker size, voltage, loading, VA per light, receptacle and smoke alarm, loads per circuit, box sizes, and whether lights and receptacles may share a circuit. Each load can be given a circuit or a dedicated one. The defaults are practice values. A solution lists the assumptions it used.

A panel can have up to three branch circuits. Open the panel to change the number by hand. Test fails a board that joins two circuits, borrows a neutral from another circuit, or puts a load on the wrong one. All circuits share one main control and trip together.

Solver solutions use only whole Romex or BX cables. Test lists any other wiring as a note that does not affect the grade.

## Changing a finished wall

Place new parts beside a wall that already works, then open **Circuit solver**. Lights and switches that work together share one group. A load with no control chosen is filled in from its wiring when the wiring leaves no doubt. Otherwise the solver asks.

**Generate solution** then says whether the change is possible, and why not if the parts cannot do it. For example, six places of control need two 3-way and four 4-way switches. It offers device swaps or fewer switches, shows new, removed and kept cable on a picture of the wall, and can list the work step by step. Nothing changes until you apply it, and one Undo puts the old wall back.

The planner first tries to add to the wiring in place. If that cannot work, it plans again and favors the cables already there. Every plan shown has passed the same test as manual wiring and the board rules. Test offers **Show me how to fix it** on a wired wall that fails, except in lessons and the exam.

It swaps switches for other switch types and a receptacle for a GFCI. It does not move devices or buy extra ones for you. Loose connectors must be replaced with box splices first.

## Check my build

**Check my build**, in the menu and in **Test** once a wall passes, looks for ways to make a working wall better. It sorts them into **Must fix** (a shop rule is broken), **Good trade habits** (a neutral that is not white, a hot and neutral in different cables, a white used as a hot, a wire that loops back) and **Could be cleaner** (less cable, fewer wires, caps or bends, boxes nearly in line). Each one starts with a hint. **Show me where** lights it up on the wall, and **Show the fix** gives the answer and the reason. **Show me a better version** appears when a tested layout beats the one on the wall. When no layout tried avoids a split hot and neutral, it is listed under **Worth asking about** instead. Habits never fail a board, since only the instructor knows how strictly they count.

## Carl's shop rules

Some shops grade the runs as well as the circuit. In Carl's shop:

- A cable never runs past a box to reach another. If a box is in the way, the cable lands in it, the wires are capped there, and a new cable goes on.
- Cables never cross or lie on top of each other. Bends are fine.
- Each knockout takes one cable.

**Test** reads a wall in three parts: does it work, is anything loose, and is the wiring clean. The last part lists any runs that break these rules, and points out unused wires and doubled cables. **Optimize for shop**, in Test and in Circuit solver, plans the same circuit again with these rules. It keeps every connection, keeps each circuit's neutral beside its own hot, checks box fill before it passes a cable through a box, and looks for a layout with no wire left unused. In a cable that carries both, black is constant hot and red is switched. It shows the new layout, with new, removed and rerouted cable and wire caps, before anything changes. Apply it as one change, follow it step by step, or cancel.

When a rule cannot be kept, the plan numbers each spot on the picture, says why (most often a box too full for one more cable in and out), and suggests a fix: land in a nearby box, move a box, add a junction box, or set deeper boxes in Circuits and rules. If no layout breaks fewer rules than the wall already does, the wall is left as it is and only the explanations are shown. A very full wall can take several seconds to plan.

## Sound and effects

Switches click, lights flicker on and a tripped breaker throws sparks. A receptacle box carries a badge: a green bolt when it has power, grey when it does not. When a switch turns a receptacle on or off, the message bar says so. Turn sound off or on from the menu. Effects are skipped when the phone asks for reduced motion.

With the Cable tool, put a finger on a box and drag to the next one. The cable hangs and swings as you pull it, and the box under your finger is marked. Let go there to lay the cable. Let go on bare wall and it springs back, then waits for you to tap or drag to its other end. Start and end the drag on the knockout you want: the box under your finger shows its knockouts and rings the one the cable will use. Let go in the middle of a box and the best free hole is picked for you. Tapping two boxes still works, and picks the knockout nearest each tap. A cable's sheet lets you change the knockout at either end later. The effects only draw; the cable that is laid is the same as tapping would lay.

## Editing and saving

Tap a library part and then a board location, or drag from the library on desktop. Drag a placed part, or choose Move, tap a component and tap its destination. The inspector supports rotation, duplication and removal. Use Settings to rename a project, resize the board or set the grid spacing. Drag empty wall to pan, pinch or scroll to zoom and tap Fit to recenter. Tap a cable to see which ends are still loose, redraw its bends or change the wires inside it.

Projects autosave in this browser's local storage. Use the menu for named projects, duplication and JSON export/import. Imports receive new identities. Export backups before clearing browser storage or changing browsers, devices or site URLs.

## GitHub Pages and home screen

1. Put the **contents of this folder** at the root of your GitHub repository, including `.nojekyll`. Commit and push to the branch you intend to publish.
2. In repository Settings → Pages, select **Deploy from a branch**, choose that branch and **/(root)**, then save. The branch publisher automatically deploys subsequent pushes.
3. Open the published address shown in Pages settings. For a standard project repository it is `https://OWNER.github.io/REPOSITORY/`. Every application resource uses a relative URL.
4. Open that URL on a phone and use the browser's **Add to Home Screen** command. The manifest supplies the application name, icon and standalone presentation. Offline caching is a future feature.

[GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Electrical scope

One idealized source has separate line, neutral and equipment-ground reference terminals. A breaker can open manually and latches on a detected line-to-neutral or line-to-ground short. A switch joins or separates its two contact terminals. Conductors and splices form equipotential nets. Lights and receptacles require a line/neutral pair. A reversed pair can energize a load while failing validation. Grounding is checked separately.

The solver handles always-powered loads, groups controlled by one single-pole switch, and groups controlled by two 3-way switches with any 4-way switches between them. It generates terminal-level connections for a new board copy, then grades the result through the same validator as manual wiring. Validation evaluates every combination of up to eight switches. On a wall with more, each group gets every combination of its own switches with the others off and then on. It checks each assigned load, loose ends, grounding, polarity and shorts. A test evaluates hypothetical energized operation even when the main control is off. The physical preview uses the actual power and breaker states.

Each splice in a junction box is its own net and joins wires only while its cap is seated. With Romex the box itself joins nothing, and bonding of a metal box is not modeled. With BX the box is part of the ground path. Cap wire counts are practice values, not manufacturer ratings. Romex names set the wires in a cable. Gauge and ampacity are not checked. The solver can route through junction boxes. Box fill is a planning estimate from the board rules, shown in Test as a note. Knockout counts are not checked.

The model excludes measured current (X-ray shows an estimate from planning loads), impedance, voltage drop, series-load behavior, overload trips, separate breaker trips, multiwire branch circuits, arc-fault protection, GFCI breakers, two-pole and fused disconnects, GFCI behavior on an open neutral, split duplex devices, conduit capacity, terminal capacity, wire sizing and code compliance. The schematic is a terminal connection drawing. Its conductor paths may overlap. Two cables may land on one terminal, where a real device might need a pigtail. Only one source is supported. Fully wired custom splice networks can be tested manually. Custom constraints and free-text blueprint interpretation are outside the solver.

**Passing a simulated test does not establish installation safety or code compliance. Real installations require inspection and approval by a qualified instructor or professional before energizing.**

## Testing

Run `node --test tests/circuit.test.cjs` for deterministic network and persistence tests. Run `node --test tests/junction.test.cjs` for junction box, hint and save-format tests. Run `node --test tests/planner.test.cjs` for changes to finished walls. Run `node tests/junction-touch.mjs` to play the junction box exercise with native touch input at 390, 360 and 320 pixels wide; set `WIRELAB_SHOTS` to a folder to keep its screenshots. Run `node tests/browser.mjs` for a loopback browser test using native touch input at 390 × 844 under a repository subpath. The browser tests require Node 22+ and Edge on Windows, or set `WIRELAB_BROWSER` to a Chromium executable. They use an isolated temporary browser profile. In a restricted, already isolated CI container, `WIRELAB_ISOLATED_TEST=1` enables Chromium's sandbox compatibility flags for them.

## Extending the prototype

- **model.js** owns component definitions, route records, project format checks and local persistence. Routes reference stable component IDs. Each conductor separately records its two terminal assignments. The save format is version 2. Version 1 projects are upgraded by `migrate` when loaded or imported. A conductor end at a junction box holds the ID of its splice, or is empty while loose. `committed` decides which electrical node an end belongs to, and every view and test uses it.
- **junction.js** gathers, releases, caps and uncaps conductors, and finds where a cable enters the box. **coach.js** works out the next hint from the board.
- **runs.js** defines the boxes and their knockouts, and lays each cable in its own lane. Runs are derived from the layout and never saved.
- **engine.js** builds electrical nets, evaluates breaker and load behavior, and grades circuit requirements across switch states. Add a component rule here alongside deterministic tests before exposing it in the inventory.
- **review.js** looks for ways to improve a working wall: split hots and neutrals, neutrals that are not white, loops, and layouts that take less.
- **shop.js** checks Carl's shop rules and plans shop runs: which boxes each wire passes through, then a knockout and a non-crossing path for every cable.
- **fx.js** holds sounds, sparks, the receptacle glow and the cable you drag. It only draws, and any failure in it is ignored.
- **planner.js** reads what existing wiring does, diagnoses a request, and plans the smallest tested change to a wired wall. Add a check to `diagnose`, or a device swap to `repairs`, to cover a new part. **planui.js** shows groups, problems and plans.
- **solver.js** constructs supported templates and defines practice assignments. Extend both assignment definitions and validator expectations when introducing a new exam.
- **xray.js** works out the current in every conductor and draws the X-ray view.
- **render.js** draws components and orthogonal routes. **schematic.js** derives the terminal diagram from the same conductors.
- **interaction.js** handles pointer gestures, placement and routing. **app.js** coordinates the interface, project history, previews and tools. **bench.js** is the close-up view where every wire is landed, with its drag and twist gestures.

## Recommended next milestones

1. Test on physical iPhones and Android devices with trade-school students. Refine dense cable selection and add terminal-probe continuity measurements.
2. Expand solver templates and instructor assignments.
3. Add shared multi-gang boxes, switch loops fed from the light, and more wire sizes with instructor review.
4. Add offline caching before expanding to blueprint import or AI-assisted explanations.

