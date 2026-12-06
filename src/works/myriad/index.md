---
title: MYRIAD
summary: 光を分ける一塊のガラスと、そのまわりを巡る九万の粒子。
publishedAt: 2026-12-04
updatedAt: 2026-12-06
tags:
  - glass
  - particles
techniques:
  - id: refraction
    name: 分光する屈折
    description: ガラスの奥の景色を先に描いておき、波長ごとに屈折率を変えて十回読み取ります。縁に虹色のにじみが出ます。
  - id: thin film
    name: 薄膜の干渉
    description: 見る角度で色が変わる、シャボン玉のような虹彩を表面の反射に重ねています。
  - id: bokeh
    name: 粒子の玉ボケ
    description: 焦点面から離れた粒子ほど大きく淡い円になり、奥行きが生まれます。
  - id: bloom
    name: 光のにじみ
    description: 明るい部分だけを段階的に縮小してぼかし、重ね戻して発光を表現しています。
controls:
  pointer: ポインターを動かすと、ガラスがそちらへ膨らみ、粒子が避けます。クリックすると配色が切り替わります。
  touch: 画面をなぞると、ガラスがそちらへ膨らみ、粒子が避けます。タップすると配色が切り替わります。
specs:
  - label: renderer
    value: three.js · WebGL2
  - label: particles
    value: '90,000'
  - label: assets
    value: none (procedural)
  - label: input
    value: pointer / click
thumb: ./thumb.jpg
thumbAlt: 暗い空間で、虹色に光を分けるガラスの塊を粒子の渦が取り巻いている
---

ゆっくり変形するガラスの塊が、周囲を巡る約九万個の粒子と光の輪を、色に分けながら屈折させます。

テクスチャも 3D モデルも使わず、形・光・色のすべてをシェーダーで、その場で描いています。
