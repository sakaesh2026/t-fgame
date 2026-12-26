# 使っている素材とライブラリ

## 3Dモデル・画像（assets/athletes, assets/crowd*.webp）

MakeHuman プロジェクトの基本メッシュ・体型データ・骨格・肌・髪・服・靴を加工して作りました。
MakeHuman の素材は CC0 1.0（パブリックドメイン相当）で公開されています。

- https://github.com/makehumancommunity/makehuman （LICENSE.ASSETS.md）
- http://www.makehumancommunity.org

靴の画像にあったロゴや柄は取りのぞき、ユニフォームとゼッケンはこのゲーム用に作ったものです。

## 実況の声（assets/voice.bin）

**VOICEVOX Nemo**（男声1・男声2・女声1）で作った音声を、聞きやすいように音の高さの配分と音量をととのえて使っています。

- VOICEVOX：https://voicevox.hiroshiba.jp
- VOICEVOX Nemo 利用規約：https://voicevox.hiroshiba.jp/nemo/term/

この音声だけを取り出して別のものに使うときも、上の規約が当てはまります（クレジットの表記が必要で、機械学習に使うことなどは禁止されています）。
ほかの人に使ってもらうときは、その人にも同じ条件を守ってもらってください。

## ライブラリ（vendor）

| 名前 | 版 | ライセンス | 配布元 |
|---|---|---|---|
| three.js | 0.188.0 | MIT © three.js authors | https://github.com/mrdoob/three.js |
| PeerJS | 1.5.5 | MIT © Michelle Bu, Eric Zhang and contributors | https://github.com/peers/peerjs |
| qrcode-generator | 2.0.4 | MIT © Kazuhiko Arase | https://github.com/kazuhikoarase/qrcode-generator |

「QRコード」は株式会社デンソーウェーブの登録商標です。

### MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## 通信に使う公開サーバー

- PeerJS Cloud（0.peerjs.com）：相手をさがすための目印の交換
- STUN：Google、Cloudflare
- MQTT公開ブローカー：EMQX、HiveMQ、Eclipse Mosquitto（直接つながらないときの中継）
