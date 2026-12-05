---
title: RIME
summary: 朝の窓ガラスに、霜の結晶が枝を伸ばしていく。なぞると溶け、離すとまた凍る。
publishedAt: 2026-12-05
tags:
  - glass
  - simulation
techniques:
  - id: phase field
    name: 結晶成長のシミュレーション
    description: 窓を細かいマスに分け、各マスの「凍り具合」と温度を毎フレーム計算します。凍ると熱が出て、その熱がまわりの凍結を遅らせます。枝の形は描いておらず、この繰り返しから生まれます。
  - id: anisotropy
    name: 六方向の伸びやすさ
    description: 氷の結晶は六つの向きに伸びやすい性質を持ちます。境界の向きによって凍りやすさを変えることで、平らな縁が崩れて枝に分かれます。向きは窓の場所ごとに少しずつ変えてあり、枝が弧を描きます。
  - id: relief
    name: 氷の厚みと陰影
    description: 冷たい水の中で先に凍った部分ほど厚く積もるようにして、厚みを記録します。その起伏から面の向きを求め、低い朝日で陰影を付けています。
  - id: defocus
    name: ピントの外の景色
    description: ピントはガラスの上にあり、外の雪景色はぼけています。霜の厚いところほど、向こうの景色は白くにじみます。
controls:
  pointer: ポインターを動かすと、通ったところの霜が溶けます。押しているあいだは、より広く溶けます。しばらく置くと、縁からまた凍っていきます。
  touch: 画面をなぞると、指の通ったところの霜が溶けます。しばらく置くと、縁からまた凍っていきます。
specs:
  - label: renderer
    value: three.js · WebGL2
  - label: simulation
    value: phase field · up to 1024 cells wide
  - label: assets
    value: none (procedural)
  - label: input
    value: pointer / drag
thumb: ./thumb.jpg
thumbAlt: 朝焼けの雪景色を背にした窓ガラスに、シダの葉のような霜の結晶が広がっている
---

冷えた窓ガラスの上を、霜の結晶が枝分かれしながら広がっていきます。触れたところは体温で溶け、手を離すと、残った氷の縁からまた枝が伸びてきます。窓がすっかり凍ると、朝日に溶かされて、新しい模様で初めからやり直します。

結晶の形は一つも描いていません。凍る・熱が出る・熱が広がるという計算を繰り返すと、シダの葉のような形がひとりでに現れます。同じ模様は二度と出ません。
