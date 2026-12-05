---
title: RIME
summary: Frost crystals branch across a window pane in the morning. Trace it and it melts; let go and it freezes again.
techniques:
  - id: phase field
    name: Crystal growth simulation
    description: The pane is divided into small cells, and how frozen each cell is and its temperature are computed every frame. Freezing releases heat, and that heat slows the freezing around it. The branches are not drawn; they come out of this loop.
  - id: anisotropy
    name: Six favoured directions
    description: An ice crystal grows more easily in six directions. Making the interface freeze more or less readily depending on its direction breaks a flat edge up into branches. The directions turn slightly from place to place on the pane, so the branches curve.
  - id: relief
    name: Thickness and shading
    description: Ice that froze first, in colder water, is laid down thicker, and that thickness is recorded. The surface direction is taken from its relief and shaded by the low morning sun. Fine needles lying along the crystal's axes are laid over the surface, and only the facets turned to throw the sun at the eye light up.
  - id: hoar
    name: Thin frost between the branches
    description: A fine frost of short needles settles around the branches. It appears first close to the ice and spreads outward as time passes. Glass that has been warmed stays bare until it has dried.
  - id: defocus
    name: A view out of focus
    description: The focus is on the glass, so the snowy landscape outside is blurred. The thicker the frost, the whiter and more diffuse the view behind it.
controls:
  pointer: Move the pointer and the frost melts where it passes. Hold the button down to melt a wider area. Leave it for a while and it freezes again from the edges.
  touch: Drag across the screen and the frost melts where your finger passes. Leave it for a while and it freezes again from the edges.
thumbAlt: Fern-like frost crystals spreading across a window pane, with a snowy landscape at sunrise behind it
---

Frost crystals spread across a cold window pane, branching as they go. Where you touch it, the frost melts from your warmth; when you let go, branches grow back from the edge of the ice that is left. Once the pane has frozen over, the morning sun melts it and it starts again with a new pattern.

Not one crystal shape is drawn. Repeating three things, freezing, releasing heat and letting the heat spread, makes the fern-like shapes appear on their own. The same pattern never comes twice.
