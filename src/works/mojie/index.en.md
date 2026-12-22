---
title: MOJIE
summary: A moving picture redrawn in characters of different darkness. Marbled ink in the characters of water, glass beads in kana, rain on a pond in characters of few strokes and characters of rain. Where you trace, the characters melt and the picture shows through.
techniques:
  - id: ink ranking
    name: Weighing the ink of a character
    description: Every character leaves a different amount of ink on paper. 一 leaves very little; 靄 and 灘 fill their square almost black. So each character the work uses is drawn on its own, its ink is counted, and the characters are put in order from the lightest. To match the darkness of the picture, the work takes the character whose ink is closest. The order is not set by hand, so it holds whatever the typeface.
  - id: glyph atlas
    name: A texture of characters
    description: The characters, lightest first, are drawn in one row, one cell each, into an image (an atlas) that is handed to the shader. The screen is divided into cells; the darkness of the picture is read at the centre of each, and the chosen character is copied from the atlas. The atlas is made to fit the pixels of the screen exactly, so even small characters stay sharp.
  - id: sources
    name: The pictures
    description: There are three pictures, all drawn by the shader as it runs. The marbled ink bends noise through noise twice (domain warping), which draws the ink out into thin bands. The glass beads are spheres seen from above, darker towards the rim, with a highlight on the side of the light and light gathered in their shadows. The rain is drops falling at random places and times, each sending out a ring that widens and fades.
  - id: melt
    name: Melting characters
    description: Where the pointer passes, it leaves points that fade little by little. The nearer a cell is to them, the more its character gives way to the picture. Each cell starts to melt at a slightly different strength, so at the edge the characters stay in patches.
  - id: sweep
    name: Changing the scene
    description: The next scene spreads out in a ring from where you click. As the ring reaches a cell, its characters and its picture change.
controls:
  pointer: Move the pointer and the characters melt where it passes, showing the picture. Click to change to the next scene, from where you clicked.
  touch: Trace the screen and the characters melt where your finger passes, showing the picture. Tap to change to the next scene, from where you tapped.
thumbAlt: A pattern of marbled indigo ink on white paper, drawn with rows of characters such as 水, 波 and 濁; in one place on the left the characters have melted, and the marbled pattern itself shows through
---

A moving picture is divided into cells and redrawn with the character whose darkness fits each one. The idea is the one behind *moji-e*, pictures drawn with characters, and ASCII art; but Japanese characters vary so much in shape and weight that each cell has a texture of its own.

There are three scenes. Marbled ink is drawn in the characters of water, such as 水, 波 and 渦; glass beads in hiragana; and rain on a pond in characters of few strokes, such as 一, 二 and 王, and characters under the rain radical, such as 雨, 雫 and 霧. The bright water is set in the characters of few strokes, and the dark troughs of the waves in those of rain. Each picture is a pale play of light and dark on white paper, so the characters look like ink printed on it.

Trace the screen and the characters melt there, showing the picture itself. Click, and the next scene spreads out from that place.
