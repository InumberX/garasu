---
title: SHOAL
summary: 澄んだ浅瀬の底に、揺れる水面を通った光が網目の模様を落とす。なぞると波紋が立ち、模様が乱れる。
publishedAt: 2026-12-06
tags:
  - water
  - simulation
techniques:
  - id: wind waves
    name: 風の波
    description: 水面は、向きと長さの違う十四本の波を重ねたものです。長い波は風の向きにそろい、短い波はいろいろな向きに走るので、重なると網のような凹凸になります。波の速さは、長い波ほど速いという水の波の性質に合わせています。
  - id: wave equation
    name: 波紋のシミュレーション
    description: 触れたところの波紋は、水面を細かいマスに分け、各マスの高さと速さを毎フレーム計算して広げています。画面の外へ出た波紋は、端で跳ね返らないよう少しずつ弱めて消しています。
  - id: caustics
    name: 集光模様（コースティクス）
    description: 水面に細かい網を張り、網の各点で屈折した日の光が底のどこに届くかを求めて、網ごと底へ写します。網の目が縮んだところは光が集まって明るく、広がったところは暗くなります。網目の模様は描いておらず、この写し方から生まれます。
  - id: dispersion
    name: 光の色の分かれ
    description: 赤・緑・青で水の屈折率を少しずつ変え、模様を三回写して重ねています。光が強く集まる線の縁で、色がわずかに分かれます。
  - id: refraction
    name: 水を通して見る底
    description: 底の砂は、真上から水面を通して見ています。水面の傾きに合わせて視線を曲げるので、波の下で砂がゆらぎます。水は赤い光を少しずつ吸うので、深いところほど青緑がかります。
  - id: shoal
    name: 浅瀬の深さ
    description: 底は片側が浅く、もう片側へ向かって深くなっています。光が集まる距離は深さで変わるので、浅いところでは模様が柔らかく、深いところでは細い線になります。
controls:
  pointer: ポインターを動かすと、通ったところに波が立ちます。クリックすると、その場所に雫が落ちて波紋が広がります。
  touch: 画面をなぞると、指の通ったところに波が立ちます。タップすると、その場所に雫が落ちて波紋が広がります。
specs:
  - label: renderer
    value: three.js · WebGL2
  - label: simulation
    value: wave equation · up to 640 cells wide
  - label: caustics
    value: refracted mesh · 3 passes (RGB)
  - label: assets
    value: none (procedural)
  - label: input
    value: pointer / drag / click
thumb: ./thumb.jpg
thumbAlt: 澄んだ浅い水の底の白い砂に、揺れる水面を通った光が網目の模様を描いている
---

晴れた日の浅瀬を、真上から見下ろしています。風に揺れる水面がレンズのように光を集め、白い砂の底に明るい網目の模様を落とします。模様は波とともに絶えず形を変え、時おり落ちる雫の波紋がそれを乱します。

網目の模様は一つも描いていません。水面で曲がった光の行き先を一本ずつ求めると、光が集まるところだけが明るくなり、模様がひとりでに現れます。
