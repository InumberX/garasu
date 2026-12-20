---
title: RAMUNE
summary: Ramune marbles and cat's eyes roll and knock together in a white dish. Tip the dish and they gather that way.
techniques:
  - id: rolling
    name: Rolling spheres
    description: The marbles are moved as spheres rolling on the floor of the dish, 240 times a second. A sphere that rolls without slipping spends part of the pull on its spin, so it speeds up at five sevenths of what a sliding thing would. Rolling resistance slows it little by little, and it stops unless the slope pulls harder than the resistance holds.
  - id: collision
    name: Marbles knocking together
    description: Marbles that overlap are pushed apart along the line between their centres, and the speed at which they meet is turned back by the coefficient of restitution (0.9, glass on glass). The weight of a marble goes with the cube of its radius, so the large ones push the small ones aside. At the rim of the dish they lose more of their speed.
  - id: instancing
    name: Instancing and analytic spheres
    description: Each marble is a square that faces the camera, and all of them are drawn in one call. For each pixel of a square, the meeting of the line of sight and the sphere is solved as an equation, so the outline and the surface are an exact sphere, with no polygons.
  - id: refraction
    name: Light through a sphere
    description: The line of sight bends at the surface of the sphere as it enters, and bends again as it leaves on the far side. Where it then meets the floor of the dish, the picture of the floor drawn beforehand is read at that place. Red, green and blue bend by slightly different amounts, which leaves a faint fringe of colour at the edge. The reflection of a window lies over the surface, weighed by the Fresnel equations.
  - id: caustics
    name: Light inside the shadow
    description: A sphere of glass is also a lens that gathers the light passing through it on its far side. A sphere with an index of refraction of 1.5 brings light to a focus one and a half radii from its centre; how far the floor is from that focus sets the size and the brightness of the bright spot in each shadow.
  - id: cats eye
    name: The vanes of a cat's eye
    description: The coloured marbles hold three vanes of coloured glass, each a slightly twisted petal in a plane through the marble's axis. Whether the line of sight meets a vane on its way through the marble is worked out as it goes. A marble turns by just as far as it has rolled, so the vanes turn as it rolls.
controls:
  pointer: Press and hold the dish and it tips towards where you press, and the marbles roll that way. Move while you hold to change the direction. Let go and the dish settles level.
  touch: Touch and hold the dish and it tips towards your finger, and the marbles roll that way. Move your finger to change the direction. Let go and the dish settles level.
thumbAlt: Clear ramune marbles and marbles with red, blue and yellow vanes lie scattered in a white dish with a pale blue rim, each throwing a pale shadow with a spot of light in it
---

A white dish with a pale blue rim holds thirty-two marbles: the clear ones that seal a bottle of ramune, and cat's eyes with coloured vanes inside. Light from a window falls on the dish, and each marble throws a pale shadow. In each shadow lies a bright spot, the light the glass sphere gathered as a lens.

Press on the dish and it tips that way; the marbles roll over, crowd together and knock against each other. Let go and the dish settles level, and the marbles roll on a while before they stop. Left alone, the dish keeps swaying slowly.

The marbles are not made of polygons. At every point of the screen, where the line of sight meets the sphere, and where it reaches the floor after passing through the glass, are solved as equations.
