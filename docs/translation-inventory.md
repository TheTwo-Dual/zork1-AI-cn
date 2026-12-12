# Zork I 待翻译文本清单

生成自 commit `e822fb9`。

## 总量

| 指标 | 数量 |
|---|---:|
| 字符串出现次数（含编译期字符串） | 2229 |
| 编译期/非玩家可见字符串 | 63 |
| 待翻译字符串（出现次数） | 2151 |
| 待翻译字符串（去重后） | 1668 |
| 待翻译字符数 | 82,158 |
| 待翻译英文词数 | 15,421 |

## 按文件

| 文件 | 全部字符串 | 待翻译 | 去重后 | 字符数 | 英文词数 |
|---|---:|---:|---:|---:|---:|
| `zork1.zil` | 11 | 0 | 0 | 0 | 0 |
| `gmacros.zil` | 28 | 27 | 17 | 84 | 27 |
| `gsyntax.zil` | 4 | 3 | 3 | 61 | 8 |
| `1dungeon.zil` | 477 | 459 | 375 | 23,699 | 4,396 |
| `gglobals.zil` | 61 | 59 | 55 | 2,120 | 404 |
| `gclock.zil` | 4 | 3 | 0 | 14 | 3 |
| `gmain.zil` | 46 | 44 | 32 | 397 | 85 |
| `gparser.zil` | 110 | 105 | 53 | 1,753 | 339 |
| `gverbs.zil` | 571 | 562 | 392 | 11,350 | 2,199 |
| `1actions.zil` | 917 | 889 | 741 | 42,680 | 7,960 |

## 按类别

| 类别 | 出现次数 | 字符数 | 英文词数 |
|---|---:|---:|---:|
| routine | 1572 | 55,363 | 10,477 |
| room | 275 | 14,742 | 2,813 |
| object | 199 | 9,012 | 1,593 |
| action | 36 | 1,345 | 242 |
| parser | 19 | 981 | 164 |
| verb | 12 | 448 | 73 |
| main | 8 | 84 | 17 |
| macro | 26 | 81 | 26 |
| syntax | 3 | 61 | 8 |
| dungeon | 1 | 41 | 8 |

## 按优先级

| 优先级 | 出现次数 | 字符数 | 英文词数 |
|---|---:|---:|---:|
| P0 | 543 | 25,450 | 4,702 |
| P1 | 1608 | 56,708 | 10,719 |

## 最长的 15 条待翻译文本

- `1dungeon.zil:1011` (1173 字符): " Flood Control Dam #3 FCD#3 was constructed in year 783 of the Great Underground Empire to harness the mighty Frigid River. This work wa...
- `1dungeon.zil:625` (598 字符): (Close cover before striking) YOU too can make BIG MONEY in the exciting field of PAPER SHUFFLING! Mr. Anderson of Muddle, Mass. says: "B...
- `1dungeon.zil:2387` (575 字符): You are at the top of the Great Canyon on its west wall. From here there is a marvelous view of the canyon and parts of the Frigid River ...
- `1actions.zil:411` (489 字符): Inside the Barrow As you enter the barrow, the door closes inexorably behind you. Around you it is dark, but ahead is an enormous cavern,...
- `1dungeon.zil:222` (439 字符): Commandment #12592 Oh ye who go about saying unto each: "Hello sailor": Dost thou know the magnitude of thy sin before the gods? Yea, ver...
- `1dungeon.zil:949` (406 字符): !!!!FROBOZZ MAGIC BOAT COMPANY!!!! Hello, Sailor! Instructions for use: To get into a body of water, say "Launch". To get to shore, say "...
- `1dungeon.zil:1521` (378 字符): This appears to have been an artist's studio. The walls and floors are splattered with paints of 69 different colors. Strangely enough, n...
- `1dungeon.zil:1212` (368 字符): There is a golden clockwork canary nestled in the egg. It seems to have recently had a bad experience. The mountings for its jewel-like e...
- `1actions.zil:2975` (368 字符): The canary chirps, slightly off-key, an aria from a forgotten opera. From out of the greenery flies a lovely songbird. It perches on a li...
- `1dungeon.zil:1093` (366 字符): The engravings were incised in the living rock of the cave wall by an unknown hand. They depict, in symbolic form, the beliefs of the anc...
- `gglobals.zil:141` (360 字符): The seaman looks up and maneuvers the boat toward shore. He cries out "I have waited three ages for someone to say those words and save m...
- `1actions.zil:2491` (349 字符): This is a large, cold room whose sole exit is to the north. In one corner there is a machine which is reminiscent of a clothes dryer. On ...
- `1actions.zil:1241` (334 字符): You are lifted up by the rising river! You try to swim, but the currents are too strong. You come closer, closer to the awesome structure...
- `1dungeon.zil:754` (322 字符): The prayer is inscribed in an ancient script, rarely used today. It seems to be a philippic against small insects, absent-mindedness, and...
- `1dungeon.zil:1165` (318 字符): In the bird's nest is a large egg encrusted with precious jewels, apparently scavenged by a childless songbird. The egg is covered with f...

## 高频字符串片段（`zork1freq.xzap`）

共 96 条。它们是 Infocom 原编译器的压缩优化数据，ZILF 1.10 生成的 ZAP 中未引用这些片段，因此汉化时无需翻译，可保留或从构建中移除。

## 完整清单

逐条文本见 `docs/translation-inventory.csv`；机器可读版本见 `docs/translation-inventory.json`。
