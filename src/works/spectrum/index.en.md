---
title: SPECTRUM
summary: On a dark desk, a single beam of white light passes through a prism and parts into a rainbow, and a lens brings it back to a point. Move the glass and rebuild the light's path.
techniques:
  - id: ray tracing
    name: 2D ray tracing
    description: About a thousand rays are followed from the lamp every frame. Each time a ray meets a face of glass, the point and the direction of the face are found, and the ray either bends or bounces. The tracing is done in JavaScript, not in a shader, and only the paths the rays take are drawn, as fine lines.
  - id: dispersion
    name: Refraction by wavelength
    description: Each ray has one wavelength between 400 and 700 nm, and its index of refraction comes from the wavelength by Cauchy's equation. Shorter wavelengths bend more, so white light fans out from violet to red. The spread is about four times that of real glass, so it can be seen on a screen.
  - id: spectral color
    name: The colour of a wavelength
    description: The colour of each line is found from its wavelength through the response of the human eye (the CIE 1931 colour matching functions). They are balanced so that all the wavelengths together make white, and where the colours overlap again, the light turns white again.
  - id: fresnel
    name: Reflection and total internal reflection
    description: The Fresnel equations give the share of light a face reflects, from the angle at which the light strikes it; a ray is reflected with that probability. Light meeting a face from inside the glass at a shallow angle cannot leave, and is reflected entirely. The right-angle prism turns the light with this total internal reflection.
  - id: accumulation
    name: Accumulation
    description: Each frame's rays are chosen with slightly different wavelengths and places in the beam, and added to the picture so far as a running mean. When nothing moves, the thousand rays become seventy thousand in about a second, and the grain gives way to smooth bands. Drawing then stops, and nothing is computed until something moves again.
  - id: lens
    name: Gathering with a lens
    description: The faces of the biconvex lens are arcs. Each point of the fine polyline carries the direction of the true circle, and the directions are blended between them. The lens gathers the colours the prism parted into one point, white again, and past it they part once more, in the opposite order.
controls:
  pointer: Drag a piece of glass or the lamp to move it. Drag the small circle outside a piece of glass to turn it. Press anywhere else and the lamp turns to face that way. The wheel also turns what is under the pointer.
  touch: Drag a piece of glass or the lamp to move it. Drag the small circle outside a piece of glass to turn it. Touch anywhere else and the lamp turns to face that way.
thumbAlt: On a dark desk, a beam of white light passes through a glass prism, fans out into a rainbow, and is gathered back to a point by a lens
---

A lamp, a prism, a lens and a right-angle prism lie on a dark desk. The beam of white light from the lamp bends in the prism and fans out from violet to red. The lens beyond gathers the colours back into one point, white again, and past it they part once more, in the opposite order. It repeats on a desk what Newton showed with his prisms: white light is a mixture of colours.

Every piece of glass can be moved and turned. Turn the prism and the fan opens and closes; at one angle the light is bent the least. The right-angle prism turns the light by reflecting it entirely inside the glass.

The rainbow is not drawn. Follow the rays one by one, bend each wavelength in a slightly different direction, add them up, and the bands appear on their own.
