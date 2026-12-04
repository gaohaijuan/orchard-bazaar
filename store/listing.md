# 上架文案（Google Play 和 App Store）

规矩见 `docs/06` 第 7 节。2026-11-30：水果换成 A 亮面卡通后局内没有苹果了（第一种是草莓），各语言说明开头的「差一颗苹果」改成草莓；收藏卡里的苹果派等卡名不变。只写游戏里真有的东西，不提任何别的游戏；数字跟着配置改（关卡数 `levels.json` 的 `total` = 160、收藏卡 `cards.json` = 48 张 8 册）。
字数上限按各商店当时的规定，提交前在后台再核一次（`python3 tools/store/check_listing.py` 按下面写的上限数一遍）。App 的每种语言一份（`game.json` 的 `languages.app`），按当地休闲游戏的说法写，不直译；道具、模式的叫法和游戏里一致（`i18n/strings.csv`）。

- 包名：`com.tengdagames.orchardbazaar`
- 名称：果园集市 / 果園集市 / Orchard Bazaar（日「果樹園マルシェ」、韩「과수원 장터」）；英文商店标题「Orchard Bazaar: Fruit Sort」（26 字符，Play 上限 30）
- 类别：App Store「游戏 → 解谜」，副类别「休闲」；Google Play「解谜」
- 内购：没有；广告：有（AdMob）
- 上架图：`store/images/`（`./store/gen.sh` 出图 → `python3 tools/store/export.py` 导出），每种语言 5 张，Google Play 置顶大图各语言共用一张
- Google Play 第 2 版（0.8.15 起）上架图：`store/play-v2/<语言>/1–5.jpg`（1080×1920）和 `store/play-v2/feature.png`（1024×500）。整幅插画由 Codex 画（`art/approved/store/play-v2/`，提示词 `art/prompts/play_v2/`），标题按语言叠字：`node tools/store/play_v2.mjs [语言…]`，文案和字体在 `store/play-v2/headlines.json`。第 2 版版本说明见 `store/release-notes-0.8.15.md`

app-ads.txt 已放在开发者网站根目录 tengda-games-studio.pages.dev，发布商 pub-9619339310682073。

---

## App Store（只上海外，不选中国大陆）

每种语言：Name（30）、Subtitle（30）、Keywords（100，逗号分隔不加空格，不重复名称和副标题里的词）、Promotional Text（170）、Description（4000）。Google Play 的完整说明用同一份 Description。

### English (U.S.) — 主语言 · `en`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Fruit Sort |
| Subtitle | One basket at a time |
| Keywords | puzzle,color,match,rope,logic,harvest,combo,cards,collection,casual |
| Promotional Text | What's in the paper bag? Bring it to the end of a rope to find out. Then line up your next two baskets for a combo. |

**Description**

```
The basket is one strawberry short, but a whole string of fruit hangs below that strawberry. Which rope has room for them all?

How to play
• Pick up a fruit and everything hanging below it comes along. Drag the bunch to an empty rope or one whose tip matches the fruit you picked. Make sure the whole bunch fits.
• Fill a rope with fruit the color of its basket to collect it. Gather the target number of baskets to clear the level. When you're one move from finishing, the game makes that move for you.
• Need a hand? Try Undo, Hint, Rope or Fill.

Around the orchard
• Take your time through 160 increasingly tricky levels. Regular levels have no timer.
• A paper bag reveals its fruit at the tip of a rope. If branches block a rope, collect baskets of the fruit pictured on the wooden sign to release it.
• Fill a glowing sun basket to thaw frozen fruit. Plan your moves around short ropes, long ropes and two rows of hanging fruit.
• Collect baskets back to back for a combo and extra coins. Try the Daily Puzzle, a special Challenge or a timed round of Endless.
• Look for Apple Pie and Rainbow Tart among the 48 cards in your eight orchard albums, one for each chapter. Come back for daily check-ins, Treasure draws and daily tasks.

There's no charge to play. The game includes ads and has no in-app purchases.
```

### 简体中文 · `zh_CN`

（App Store 不上中国大陆，这份给新加坡、马来西亚等地区的简体中文用户）

| 字段 | 内容 |
|---|---|
| Name | 果园集市：水果排序 |
| Subtitle | 挂满一串，收下一篮 |
| Keywords | 分色,益智,休闲,解谜,连击,纸袋,收集,卡片,金币,闯关 |
| Promotional Text | 纸袋里藏着什么？把它挪到绳尾看看。给下一篮腾好位置，试试能不能连收两篮，再去收藏册里找找那张彩虹水果塔。 |

**Description**

```
一串水果挂在眼前，先挪哪颗？普通关不限时，留一根空绳周转，慢慢理出这一篮的颜色。

怎么玩
• 拖起一颗水果，它下面的整串都会跟着走。找一根尾端同色的绳接上，也可以放到空绳上，记得给整串留够位置。
• 一根绳挂满和篮子同色的水果，就能收一篮。收够目标篮数就过关，只差最后一步时，游戏会帮你走完。
• 遇上难题，可以用撤销、提示、加绳或收篮。

果园里有什么
• 160 关越往后越考验眼力。纸袋到了绳尾才露出神秘水果。遇到枝叶缠住的绳，就照木牌收够相应的水果篮，把绳解开。
• 装满发光的阳光篮，冰冻水果就会解冻。绳子有长有短，碰上上下两排，还能跨排挪水果。
• 连续收篮能打出连击，多拿金币。想换个节奏，可以玩每日挑战、特殊挑战，或是在无尽模式里和时间赛跑。
• 从清晨苹果园逛到冬日暖棚，8 个章节各有一册收藏卡。48 张里既有青提，也有苹果派和彩虹水果塔。
• 每天还能来签到、抽奖、做每日任务。

游戏免费游玩，含广告，没有应用内购买。
```

### 繁體中文 · `zh_TW`

| 字段 | 内容 |
|---|---|
| Name | 果園集市：水果排序 |
| Subtitle | 挪一串，收成一整籃 |
| Keywords | 益智,解謎,配色,休閒,連擊,紙袋,卡片,圖鑑,金幣,闖關 |
| Promotional Text | 紙袋裡裝的是哪種水果？把它移到繩尾，答案就揭曉了。算好下一串的位置，試試接連收兩籃！ |

**Description**

```
還差一顆就能收成，偏偏它底下還掛著一串水果。先借用哪條空繩，把這一籃湊齊？一般關卡不限時，可以慢慢想。

怎麼玩
• 拖曳一顆水果，下方整串都會跟著移動。接到繩尾水果同色的繩子，或放上空繩，留意整串放不放得下。
• 繩子掛滿與籃子同色的水果，就能收成一籃。收齊指定的籃數即可過關，只差最後一步時，遊戲會自動幫你完成。
• 想換個走法，可以用復原、提示、加繩或收籃。

逛逛果園
• 160 關逐漸加深難度。紙袋移到繩尾才看得見裡頭的水果。遇上枝葉纏住繩子，就照木牌上的圖案收齊對應的水果籃。
• 裝滿發亮的陽光籃，就能解凍冰封的水果。繩子有長有短，排成上下兩排時，也能跨排移動。
• 接連收籃能打出連擊，賺取額外金幣。試試每日挑戰、特殊挑戰，或到限時的無盡模式挑戰手速。
• 8 個果園章節各有一冊收藏卡，48 張卡裡找得到青蘋果、櫻桃塔，還有彩虹水果塔。
• 每天都能回來簽到、抽獎、解每日任務。

遊戲可免費遊玩，含廣告，沒有 App 內購買項目。
```

### 日本語 · `ja`

| 字段 | 内容 |
|---|---|
| Name | 果樹園マルシェ：フルーツ仕分け |
| Subtitle | ひと房動かす色合わせパズル |
| Keywords | 収穫,ロープ,かご,カード,図鑑,コンボ,脳トレ,暇つぶし,デイリー |
| Promotional Text | 紙袋の中身は、ロープの先に来るまでお楽しみ。次のかごまで考えて果物を動かせば、連続収穫でコインも増えるよ。 |

**Description**

```
あとひとつでかごがいっぱい。でも、そのいちごの下にはまだ果物がずらり。空のロープをうまく使って、収穫までの手順を考えよう。

遊び方
• 果物をドラッグすると、その下の果物も全部ついてくるよ。先端の果物がつかんだ果物と同じ色なら、そこにつなげよう。全部が収まる空のロープに移してもいいよ。
• ロープをかごと同じ色の果物で満たすと、ひとかご収穫。目標のかご数に届けばクリア！ あと一手でクリアできるときは自動で仕上げてくれるよ。
• 迷ったら「もどす」「ヒント」「ロープ」「収穫」を使ってみよう。

果樹園のお楽しみ
• 少しずつ手ごたえが増す全160ステージ。通常ステージには時間制限がないから、じっくり考えられるよ。
• 紙袋はロープの先で開いて、中の果物が顔を出すよ。枝が絡んだロープは、木の看板に描かれた果物を必要なかご数だけ収穫してほどこう。
• 凍った果物は、光る太陽のかごを満たすと解凍！ 長さの違うロープや、上下2段のロープにも挑もう。
• 続けて収穫すればコンボでコインを追加。デイリーパズルや特別なチャレンジ、時間を競うエンドレスモードでも遊べるよ。
• 8つの章をめぐり、図鑑8冊にカード全48枚を集めよう。マスカットやレインボータルトもあるよ。ログボを受け取ったら、宝箱やデイリークエストものぞいてみてね。

無料で遊べます。広告あり。アプリ内課金はありません。
```

### 한국어 · `ko`

| 字段 | 内容 |
|---|---|
| Name | 과수원 장터: 과일 분류 퍼즐 |
| Subtitle | 한 줄 가득, 한 바구니 수확 |
| Keywords | 색깔,두뇌,논리,힐링,캐주얼,카드,도감,콤보,도전 |
| Promotional Text | 종이봉투에 든 과일이 궁금하다면 줄 끝으로 옮겨 보세요. 다음 바구니까지 연달아 수확하면 콤보로 코인도 더 받아요. |

**Description**

```
딸기 하나만 옮기면 한 바구니를 채울 수 있는데, 딸기 아래로 과일이 줄줄이 달렸네요. 어느 줄에 자리를 내 주면 좋을까요?

플레이 방법
• 과일 하나를 잡아 끌면 그 아래 과일까지 함께 움직여요. 잡은 과일과 같은 색이 끝에 달린 줄이나 빈 줄에 놓으세요. 한꺼번에 들어갈 자리가 있어야 해요.
• 바구니와 같은 색 과일로 줄을 가득 채우면 한 바구니 수확! 목표한 바구니 수를 채우면 클리어예요. 마지막 한 수만 남으면 자동으로 마무리해 줘요.
• 막힐 때는 되돌리기, 힌트, 줄 추가, 수확을 써 보세요.

과수원 둘러보기
• 갈수록 까다로워지는 160개 레벨이 있어요. 일반 레벨에는 시간 제한이 없어 천천히 생각해도 돼요.
• 종이봉투가 줄 끝에 오면 안에 든 과일이 보여요. 가지에 묶인 줄은 나무 팻말에 그려진 과일을 필요한 바구니 수만큼 모으면 풀려요.
• 빛나는 햇살 바구니를 채우면 얼어붙은 과일이 녹아요. 길이가 다른 줄도 있고, 위아래 두 단으로 나뉜 곳에서는 아랫단의 과일을 윗단으로 옮길 수도 있어요.
• 연달아 수확하면 콤보로 코인을 더 받아요. 데일리 퍼즐과 특별 챌린지에 도전하거나 무한 모드에서 시간 안에 몇 바구니까지 채울 수 있는지 시험해 보세요.
• 8개 챕터마다 도감이 한 권씩 있어요. 청포도부터 무지개 타르트까지 카드 48장을 모아 보세요. 출석 보상과 보물상자 뽑기, 일일 미션도 챙겨요.

무료로 플레이할 수 있어요. 광고가 포함되어 있으며 인앱 구매는 없어요.
```

### Deutsch · `de`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Obst sortieren |
| Subtitle | Farbknobelei am Seil |
| Keywords | rätsel,ernte,korb,logik,sammeln,karten,kombo,entspannung,denkspiel |
| Promotional Text | Was steckt in der Papiertüte? Am Seilende verrät sie es dir. Plane schon den nächsten Korb ein und hol dir mit zwei Ernten in Folge eine Kombo. |

**Description**

```
Ausgerechnet am kürzesten Seil fehlt nur noch eine Erdbeere. Ein Blick aufs Nachbarseil lohnt sich, denn mit einer gut geplanten Ernte kannst du gleich die nächste vorbereiten.

So geht’s
• Zieh eine Frucht mitsamt allem, was darunter hängt, an ein anderes Seil. Wähle ein leeres Seil oder eins, an dessen Ende eine Frucht derselben Farbe hängt wie die in deiner Hand.
• Hängt ein Seil bis unten voll mit Obst in der Farbe seines Korbs, ist der Korb geerntet. Sammle so viele Körbe, wie das Level verlangt. Fehlt nur noch ein Zug zum Ziel, übernimmt ihn das Spiel.
• Wenn du feststeckst, helfen dir die Extras Zurück, Tipp, Seil und Ernten.

Bei der Ernte
• Die 160 Level werden nach und nach kniffliger. In den normalen Leveln kannst du dir so viel Zeit lassen, wie du möchtest.
• Erst am Seilende zeigt sich, welches Obst in der Papiertüte steckt. Halten Äste ein Seil fest, ernte genug Körbe mit dem Obst vom Holzschild.
• Füll den leuchtenden Sonnenkorb, um gefrorenes Obst aufzutauen. Kurze und lange Seile sowie zwei Reihen übereinander bringen dich ins Tüfteln.
• Ernte mehrere Körbe hintereinander für eine Kombo und zusätzliche Münzen. Löse das Tagesrätsel, wag dich an eine besondere Challenge oder spiel im Modus Endlos gegen die Uhr.
• Zu jedem der acht Kapitel gehört ein Sammelalbum. Entdecke unter den 48 Karten den Apfelkuchen und das Kirschtörtchen. Hol dir auch deinen täglichen Bonus, öffne einen Schatz oder löse Tagesaufgaben.

Das Spiel ist kostenlos und enthält Werbung. Es gibt keine In-App-Käufe.
```

### Français · `fr`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Tri de fruits |
| Subtitle | Un panier à la fois |
| Keywords | puzzle,couleurs,récolte,cordes,énigme,logique,détente,collection,cartes,combo |
| Promotional Text | Que cache le sac en papier ? Amène-le au bout de la corde pour le découvrir. Prépare déjà la récolte suivante pour enchaîner deux paniers. |

**Description**

```
Tu pourrais déjà récolter ce panier, mais avec un peu d’astuce, tu peux en préparer deux d’affilée. Prends le temps de regarder ce qui pend au bout de chaque corde.

Comment jouer
• Fais glisser un fruit avec tous ceux qui pendent en dessous. Choisis une corde qui se termine par un fruit de la même couleur que celui que tu as saisi, ou une corde vide. Il faut assez de place pour toute la grappe.
• Quand une corde est pleine de fruits assortis à son panier, tu récoltes le panier. Atteins le nombre de paniers demandé pour réussir le niveau. Quand il ne reste qu’un coup à jouer pour finir, le jeu s’en charge.
• En cas de besoin, utilise les bonus Annuler, Indice, Corde ou Cueille.

Au verger
• Les 160 niveaux se corsent petit à petit. Dans les niveaux classiques, prends ton temps, il n’y a pas de chrono.
• Un sac en papier dévoile son fruit au bout de la corde. Des branches bloquent le passage ? Récolte assez de paniers du fruit dessiné sur la pancarte en bois pour dégager la corde.
• Remplis le panier soleil pour dégeler les fruits. Joue avec des cordes de plusieurs longueurs et fais passer tes fruits d’une rangée à l’autre.
• Enchaîne les récoltes pour gagner des pièces en plus grâce aux combos. Essaie le Défi du jour, une Épreuve spéciale ou le mode Sans fin contre la montre.
• Huit chapitres, huit albums et 48 cartes à collectionner, dont la Tarte aux pommes et les Cerises rubis. Reviens chercher ton cadeau quotidien, ouvrir un trésor ou remplir tes missions du jour.

Le jeu est gratuit et contient des publicités. Il n’y a aucun achat intégré.
```

### Español · `es`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Ordena frutas |
| Subtitle | Cosecha cesta a cesta |
| Keywords | puzle,colores,cuerdas,ingenio,lógica,combos,cartas,colección,desafío |
| Promotional Text | ¿Qué fruta esconde la bolsa de papel? Llévala hasta la punta de la cuerda y sal de dudas. Si preparas la siguiente cesta, podrás encadenar dos cosechas. |

**Description**

```
Una bolsa de papel cuelga entre la fruta. ¿Te conviene despejar esa cuerda para ver qué hay dentro o recoger primero la cesta que ya tienes casi lista?

Cómo se juega
• Arrastra una fruta y te llevarás también todas las que cuelgan debajo. Busca una cuerda que termine en una fruta del mismo color que la que has elegido, o deja el grupo en una cuerda vacía.
• Llena la cuerda con fruta del color de su cesta para recogerla. Alcanza el número de cestas que pide el nivel para pasarlo. Si solo te queda un movimiento para acabar, el juego lo hace por ti.
• Si te atascas, tienes cuatro ayudas a mano. Prueba Deshacer, Pista, Cuerda o Recoge.

Por el huerto
• Los 160 niveles se complican poco a poco. Los normales no tienen límite de tiempo.
• En la punta de la cuerda se abre la bolsa de papel y aparece la fruta. Si las ramas bloquean una cuerda, recoge suficientes cestas de la fruta que indica el cartel de madera.
• Llena la cesta de sol para descongelar la fruta. Calcula el espacio en cuerdas de distintas longitudes y mueve la fruta entre dos filas.
• Recoge varias cestas seguidas para hacer un combo y ganar monedas extra. Juega al Reto diario, prueba un reto especial o mide tu rapidez en el modo Infinito contrarreloj.
• Cada uno de los ocho capítulos tiene su propio álbum. Entre las 48 cartas encontrarás la Tarta de manzana y las Cerezas rubí. También puedes recoger tu regalo diario, abrir un tesoro y completar las misiones del día.

Jugar es gratis. El juego contiene anuncios y no tiene compras integradas.
```

### Português (Brasil) · `pt`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Separe frutas |
| Subtitle | Uma cesta de cada vez |
| Keywords | quebra-cabeça,cores,lógica,cordas,colheita,cartas,coleção,combo,desafio |
| Promotional Text | O que será que tem no saco de papel? Leve o saco até a ponta da corda para descobrir. Já deixe a próxima cesta encaminhada e emende um combo. |

**Description**

```
Só falta um morango para completar a cesta. O detalhe é que tem mais fruta pendurada nele. Em qual corda cabe tudo?

Como jogar
• Arraste uma fruta para levar junto todas as que estão penduradas abaixo dela. Use uma corda vazia ou uma que tenha na ponta uma fruta da mesma cor que a escolhida. O grupo todo precisa caber.
• Encha a corda com frutas da cor da cesta para colher uma cesta cheia. Colha o número de cestas pedido para passar de fase. Quando só falta uma jogada para terminar, o jogo faz essa última por você.
• Bateu a dúvida? Use Desfazer, Dica, Corda ou Colher.

No pomar
• As 160 fases ficam mais difíceis aos poucos. Nas fases normais, dá para pensar com calma, sem cronômetro.
• O saco de papel se abre na ponta da corda e revela a fruta. Se os galhos prenderem uma corda, colha cestas suficientes da fruta que aparece na placa de madeira para soltá-la.
• Complete a cesta de sol para descongelar as frutas. Há cordas curtas e compridas e até duas fileiras para passar as frutas de uma para a outra.
• Colha cestas em sequência para fazer combos e ganhar moedas extras. Experimente o Desafio diário, encare um desafio especial ou jogue o modo Infinito contra o relógio.
• Cada um dos oito capítulos tem um álbum. São 48 cartas para colecionar, entre elas a Torta de maçã e a Torta arco-íris. Passe também para pegar seu presente diário, abrir um tesouro e fazer as missões do dia.

O jogo é gratuito, tem anúncios e não oferece compras no app.
```

### Italiano · `it`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Smista frutta |
| Subtitle | Un cesto alla volta |
| Keywords | rompicapo,colori,corde,logica,raccolto,carte,collezione,combo,relax |
| Promotional Text | Cosa ci sarà nel sacchetto di carta? Portalo in fondo alla corda per scoprirlo. Se prepari anche il cesto successivo, puoi fare una combo di raccolti. |

**Description**

```
Tenere da parte una corda vuota fa comodo quando le altre sono quasi piene. Sposta un po’ di frutta e prepara il prossimo cesto da raccogliere.

Come si gioca
• Trascina un frutto insieme a tutti quelli appesi sotto. Scegli una corda che abbia in fondo un frutto dello stesso colore di quello che hai preso, oppure una corda vuota.
• Riempi la corda con frutti del colore del suo cesto per raccoglierlo. Per superare il livello, raccogli il numero di cesti richiesto. Quando manca una sola mossa per finire, ci pensa il gioco.
• Se serve una mano, prova Annulla, Aiuto, Corda o Cogli.

Nel frutteto
• I 160 livelli diventano via via più impegnativi. Nei livelli normali puoi prenderti tutto il tempo che vuoi.
• Il sacchetto di carta rivela il suo frutto in fondo alla corda. Se i rami bloccano una corda, guarda il frutto sul cartello di legno e raccogline abbastanza cesti per liberarla.
• Riempi il cesto del sole per scongelare i frutti. Calcola lo spazio sulle corde di lunghezze diverse e sposta la frutta anche tra due file sovrapposte.
• Raccogli più cesti di seguito per fare una combo e guadagnare monete extra. Affronta la Sfida del giorno, partecipa a un Evento speciale o gioca contro il tempo in modalità Infinito.
• Ogni capitolo ha il suo album. Tra le 48 carte degli otto album ci sono la Torta di mele e la Crostata arcobaleno. Torna a ritirare il regalo giornaliero, aprire un tesoro e completare le missioni del giorno.

Il gioco è gratuito e contiene pubblicità. Non ci sono acquisti in-app.
```

### Русский · `ru`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Разложи фрукты |
| Subtitle | Собирай корзины по цвету |
| Keywords | головоломка,логика,урожай,верёвки,комбо,карточки |
| Promotional Text | Что прячется в бумажном пакете? Передвинь его на конец верёвки и загляни внутрь. Продумай ход так, чтобы собрать две корзины подряд и получить комбо. |

**Description**

```
Бумажный пакет на верёвке вот-вот раскроется. Хочешь узнать, что внутри, или сначала соберёшь корзину клубники?

Как играть
• Потяни за фрукт, и все фрукты под ним переместятся вместе с ним. Выбери пустую верёвку или ту, на конце которой висит фрукт того же цвета, что и выбранный. Для связки должно хватить места.
• Когда вся верёвка увешана фруктами под цвет корзины, ты получаешь полную корзину. Набери нужное число корзин и пройди уровень. Когда до победы останется один ход, игра сделает его за тебя.
• Если нужна помощь, пригодятся «Назад», «Совет», «Верёвка» и «Собрать».

За урожаем
• Впереди 160 уровней, и задачи постепенно усложняются. В обычных уровнях таймера нет.
• На конце верёвки бумажный пакет раскроется и покажет фрукт. Если верёвку опутали ветки, собери нужное число корзин с фруктами, нарисованными на деревянной табличке.
• Наполни солнечную корзину, чтобы лёд на фруктах растаял. У верёвок бывает разная длина, а когда они висят в два ряда, фрукты можно переносить и между рядами.
• Собирай корзины подряд для комбо и дополнительных монет. Попробуй «Задачу дня», особые испытания или режим «Бесконечно» на время.
• В каждой из восьми глав есть свой альбом. Среди 48 карточек найдутся «Яблочный пирог» и «Радужный тарт». Заглядывай за ежедневным подарком, открывай клады и выполняй задания дня.

Игра бесплатная, с рекламой. Встроенных покупок нет.
```

### Türkçe · `tr`

| 字段 | 内容 |
|---|---|
| Name | Orchard Bazaar: Meyveleri Ayır |
| Subtitle | Sepet sepet renk bulmacası |
| Keywords | hasat,ip,mantık,kart,koleksiyon,kombo,eşleştirme,oyun |
| Promotional Text | Kâğıt torbada hangi meyve var? Torbayı ipin ucuna getir, içinden ne çıkacağını gör. Sonraki sepeti de hazır tutarsan peş peşe hasatla kombo yapabilirsin. |

**Description**

```
Bir sepeti doldurmaya az kaldı. Boş ipi şimdi mi kullansan, yoksa sıradaki sepet için mi saklasan?

Nasıl oynanır?
• Bir meyveyi tutup altındakilerle birlikte sürükle. Ucunda tuttuğun meyveyle aynı renkte bir meyve olan ipi seç ya da boş bir ip kullan. İpte hepsine yetecek kadar yer olmalı.
• İpi sepetin rengindeki meyvelerle doldurunca bir sepet hasat edersin. İstenen sayıda sepet toplayınca seviyeyi geçersin. Bitirmene tek hamle kaldığında oyun o hamleyi senin için yapar.
• Takılırsan Geri al, İpucu, İp veya Topla seçeneklerini kullanabilirsin.

Hasat zamanı
• 160 seviyede bulmacalar giderek zorlaşır. Normal seviyelerde süre sınırı yok, hamleni rahatça düşünebilirsin.
• Kâğıt torba ipin ucunda açılır ve içindeki meyve ortaya çıkar. Dallar bir ipi sardıysa tahta levhadaki meyveden yeterince sepet toplayıp ipi aç.
• Parlayan güneş sepetini doldur, donmuş meyvelerin buzu çözülsün. İplerin kimi uzun, kimi kısa. İki sıra ip olduğunda meyveleri sıralar arasında da taşıyabilirsin.
• Peş peşe sepet toplayarak kombo yap ve fazladan altın kazan. Günün bulmacasını çöz, özel bir etkinliğe katıl ya da Sonsuz modda zamana karşı oyna.
• Sekiz bölümün her birinde bir albüm seni bekliyor. Elmalı Turta ve Gökkuşağı Tart dâhil 48 kartı biriktir. Günlük hediyeni almayı, hazine açmayı ve günlük görevleri tamamlamayı da unutma.

Oyun ücretsizdir ve reklam içerir. Uygulama içi satın alma yoktur.
```

---

## Google Play

应用名称（30）与 App Store 的 Name 一致，完整说明（4000）用上面同语言的 Description。

| 语言 | 应用名称 |
|---|---|
| en | Orchard Bazaar: Fruit Sort |
| zh_CN | 果园集市：水果排序 |
| zh_TW | 果園集市：水果排序 |
| ja | 果樹園マルシェ：フルーツ仕分け |
| ko | 과수원 장터: 과일 분류 퍼즐 |
| de | Orchard Bazaar: Obst sortieren |
| fr | Orchard Bazaar: Tri de fruits |
| es | Orchard Bazaar: Ordena frutas |
| pt | Orchard Bazaar: Separe frutas |
| it | Orchard Bazaar: Smista frutta |
| ru | Orchard Bazaar: Разложи фрукты |
| tr | Orchard Bazaar: Meyveleri Ayır |

简短说明（80）：

| 语言 | 简短说明 |
|---|---|
| en | Sort fruit by color on hanging ropes. Harvest baskets across 160 puzzle levels. |
| zh_CN | 把同色水果接到绳尾，挂满就收一篮。160 关慢慢解，连续收篮还能多拿金币。 |
| zh_TW | 把同色水果接在繩尾，一串掛滿就收成一籃。挑戰 160 關，集滿 8 冊果園收藏卡。 |
| ja | 果物を色ごとにロープへ。かごと同じ色でそろえて収穫！全160ステージ。 |
| ko | 같은 색 과일을 줄에 이어 바구니를 채워 보세요. 160개 레벨에 도전! |
| de | Sortiere Obst an Seilen nach Farben und ernte Korb für Korb in 160 Leveln. |
| fr | Trie les fruits par couleur et récolte tes paniers au fil de 160 niveaux. |
| es | Agrupa la fruta por colores y recoge cestas a lo largo de 160 niveles. |
| pt | Separe as frutas por cor nas cordas e complete as cestas em 160 fases. |
| it | Raggruppa la frutta per colore e raccogli i cesti lungo 160 livelli. |
| ru | Разложи фрукты по цвету на верёвках и собери урожай в 160 головоломках. |
| tr | İplerdeki meyveleri renklerine göre ayır, 160 seviyede sepet sepet hasat yap. |

---

## 已退出的平台

微信小游戏已退出本项目的开发、打包和提审范围（2026-11-29 用户定）。底座留下的微信相关代码和配置（`client/assets/scripts/platform/platformWechat.ts`、`tools/wechat/`、`client/build-config/wechatgame.json`、`game.json` 的 `wechat` 段和 `languages.wechat`）先不删，不维护、不构建、不验收。
