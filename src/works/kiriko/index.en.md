---
title: KIRIKO
summary: A cased-glass Edo kiriko sake cup. Its cut patterns throw the light back and cast a coloured shadow on the table.
techniques:
  - id: raymarching
    name: Raymarching
    description: The cup's shape is written as a function that returns the distance to its surface. The view ray is moved forward by that distance again and again until it reaches the surface. The cut grooves are not polygons. The depth to cut is worked out from the distance to the pattern, and the function itself is hollowed out.
  - id: kiriko patterns
    name: Kiriko patterns
    description: Three patterns, kiku-tsunagi (linked chrysanthemums), asanoha (hemp leaf) and shippō (seven treasures), are computed as distances to the lines of their grooves. Each groove has the V section a spinning wheel leaves, with its edges and floor rounded slightly as polishing leaves them. A radiating star, the sokogiku, is cut into the foot.
  - id: cased glass
    name: Cased glass
    description: A thin layer of coloured glass is cased over the outside of the clear glass. Where a groove is deeper than that layer the colour is cut away and the glass is clear; along a groove's shallow edges the colour stays. The colour is absorbed according to the length of its path through the layer, so it looks deeper where the surface is seen at a slant.
  - id: internal reflection
    name: Reflection and refraction inside the glass
    description: Each view ray is followed in through the outer surface, out through the inner one, across the inside of the cup and through the far wall. Light that meets a cut facet at a shallow angle cannot leave and is turned back, which is where the kiriko's sparkle comes from.
  - id: dispersion
    name: Dispersion
    description: The refractive index differs slightly for red, green and blue, and three directions are followed side by side. At the edges of the cuts the colours separate a little.
  - id: caustics
    name: The coloured shadow
    description: From each point on the table a ray is sent towards the light, and the point's brightness depends on whether, once through the cup, it still reaches the light. Light that crossed the coloured layer becomes a coloured shadow, and light that came through the grooves draws the pattern inside it.
controls:
  pointer: Drag left and right to turn the cup, and up and down to change how far you look down on it. Click to switch to the next pattern and colour.
  touch: Drag left and right to turn the cup, and up and down to change how far you look down on it. Tap to switch to the next pattern and colour.
thumbAlt: A cobalt-blue kiriko sake cup cut with a linked-chrysanthemum pattern on a white table, the pattern showing in its blue shadow
---

An Edo kiriko sake cup. Clear glass is cased in a thin layer of coloured glass, and where grooves are cut into it with a wheel the colour falls away and the pattern appears. Inside the cup the pattern on the far side and the chrysanthemum in the foot show through, and the table catches a coloured shadow with the pattern in it.

Each click sends the wheel once round the cup to cut a new pattern, and the next pattern waits until it has gone all the way round. The patterns are kiku-tsunagi in cobalt, asanoha in red, and shippō in purple.

The shape, the pattern and the light are all computed in the shader.
