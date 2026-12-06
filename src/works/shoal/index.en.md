---
title: SHOAL
summary: Light passing through a rippling surface throws a net of bright lines onto the bed of a clear shoal. Trace it and the ripples scatter the pattern.
techniques:
  - id: wind waves
    name: Wind waves
    description: The surface is the sum of fourteen waves of different directions and lengths. The long waves line up with the wind and the short ones run every way, so together they make a net of bumps and hollows. As with real water waves, the longer a wave, the faster it travels.
  - id: wave equation
    name: Ripple simulation
    description: The ripples you make are spread by dividing the surface into small cells and computing each cell's height and speed every frame. Ripples that run off the screen are slowly weakened at the edge, so they do not bounce back.
  - id: caustics
    name: Caustics
    description: A fine mesh is laid over the surface, and each point of it is moved to where sunlight refracted there reaches the bed. Where the mesh shrinks, the light gathers and the bed is bright; where it stretches, the bed is dark. The net is not drawn; it comes out of this mapping.
  - id: dispersion
    name: Light parting into colours
    description: The mesh is drawn three times, with the index of refraction of water slightly different for red, green and blue, and the three are added up. At the edges of the brightest lines the colours part a little.
  - id: refraction
    name: The bed seen through water
    description: The sand is seen from straight above, through the surface. The view is bent by the slope of the surface, so the sand wavers under the waves. Water absorbs red light little by little, so the deeper parts turn blue-green.
  - id: shoal
    name: A sloping bed
    description: The bed is shallow on one side and deepens toward the other. How far below the surface the light comes to a focus depends on the depth, so the pattern is soft in the shallows and turns to fine lines in the deeper water.
controls:
  pointer: Move the pointer and waves rise where it passes. Click and a drop falls there, sending out a ring of ripples.
  touch: Drag across the screen and waves rise where your finger passes. Tap and a drop falls there, sending out a ring of ripples.
thumbAlt: A net of bright light, cast through a rippling surface onto white sand at the bottom of clear, shallow water
---

A shoal on a sunny day, seen from straight above. The surface, stirred by the wind, gathers light like a lens and throws a bright net onto the white sand below. The net changes shape with every wave, and now and then a falling drop sends ripples through it.

Not one line of the net is drawn. Following where each ray of light goes after the surface bends it, only the places where light gathers turn bright, and the pattern appears on its own.
