# Inspect, move and lay out

Turn on **Inspect** with the target icon in the preview's header. Then:

- **Hover** the phone: the container under the pointer gets an outline and its name.
- **Click** it: its code opens in the editor, with the container selected.
- Some containers are drawn several times, like each row of a list made with `repeat_by`.
  Studio then says it is **one container shown N times**: editing its code changes every copy.
  **Show where it's created** jumps to the place that makes the copies.

Turn Inspect off again with the same icon, and the phone works normally.

## Move mode

Next to Inspect is **Move**. With it on:

- **Hover** to pick a container.
- **Press and drag** it to its new place: before or after another container, or inside one.
  A line or a highlight shows where it will land.
- Let go, and Studio changes the `children: [...]` lists in your code to match. There are no
  coordinates: the container simply moves to another place in the list.
- **Ctrl+Z** puts it back.

## The Layout menu

While inspecting, **right-click** a container to open the Layout menu next to the pointer. It writes the
attributes for you:

- **Open code** jumps to the container; **Where it's used** jumps to the `children` list that shows it.

- **Alignment**: two 3 × 3 grids, one for `align_children` (where its children sit) and one for
  `align_self` (where it sits in its parent). Click a square: top-left, centre, bottom-right…
- **Direction**: children in a row or a column (`children_direction`).
- **Gap, padding and margin**: picked from a fixed scale, so spacing stays even across the app.

The code changes as you click, and the phone follows.
