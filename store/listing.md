# 上架文案（Google Play 和 App Store）

规矩见 `docs/06` 第 7 节。只写游戏里真有的东西，不提任何别的游戏；数字跟着配置改（关卡数 `levels.json` 的 `total` = 160、收藏卡 `cards.json` = 48 张 8 册）。
字数上限按各商店当时的规定，提交前在后台再核一次（`python3 tools/store/check_listing.py` 按下面写的上限数一遍）。App 的每种语言一份（`game.json` 的 `languages.app`），按当地休闲游戏的说法写，不直译；道具、模式的叫法和游戏里一致（`i18n/strings.csv`）。

> **下面的文案还是 Flower Sort 的**（这套代码从它换皮而来）。主题换成果园集市，名字定下来以后整份重写。

- 包名：待定（`game.json` 现在是 `com.example.starringcharge` 占位；不用 Flower Sort 的 `dabudian.top.flowersort`）
- 名称：果园集市 / 果園集市 / Orchard Bazaar（日「果樹園マルシェ」、韩「과수원 장터」）；商店标题拟用「Orchard Bazaar: Fruit Sort」（26 字符，Play 上限 30）；拟用包名 `com.tengdagames.orchardbazaar`（测试阶段建 Play 应用时写进 `game.json`）
- 类别：App Store「游戏 → 解谜」，副类别「休闲」；Google Play「解谜」
- 内购：没有；广告：有（AdMob）
- 上架图：`store/images/`（`./store/gen.sh` 出图 → `python3 tools/store/export.py` 导出），每种语言 5 张，Google Play 置顶大图各语言共用一张

`store/app-ads.txt`：把 `pub-0000000000000000` 换成自己的 AdMob 发布商 ID，放到开发者网站根目录；两个商店后台的「开发者网站」填同一个网站。

---

## App Store（只上海外，不选中国大陆）

每种语言：Name（30）、Subtitle（30）、Keywords（100，逗号分隔不加空格，不重复名称和副标题里的词）、Promotional Text（170）、Description（4000）。Google Play 的完整说明用同一份 Description。

### English (U.S.) — 主语言 · `en`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Relaxing color sorting puzzle |
| Keywords | organize,match,garden,bloom,brain,logic,relax,calm,casual,offline,pot,rope,colour,game |
| Promotional Text | Drag, sort and bloom! Fill every pot with matching flowers in 160 cozy levels, then race the clock in Endless mode. |

**Description**

```
Drag flowers onto matching colors, fill every pot and watch your garden bloom! Flower Sort is a cozy, satisfying color sorting puzzle you can play at your own pace.

HOW TO PLAY
• Drag a flower, together with every flower below it, onto a rope that ends in the same color, or onto an empty rope.
• When a rope is full of its pot's color, the pot is collected.
• Collect all the pots to clear the level.
• Stuck? Use Undo, Hint, Rope or Fill.

FEATURES
• 160 levels that slowly get trickier
• Mystery flowers that reveal their color, and vine locks to open
• New worlds bring frozen flowers, sunny pots, ropes of different lengths and double-row boards
• Chain pot after pot for combos and bonus coins
• Daily challenges, special challenges and a timed Endless mode
• Collect 48 cute flower cards across 8 garden albums
• Daily check-in, treasure draws and daily tasks full of rewards
• Relaxing music, no timer in normal levels, play anytime

Flower Sort is free to play with ads. There are no in-app purchases.
```

### 简体中文 · `zh_CN`

（App Store 不上中国大陆，这份给新加坡、马来西亚等地区的简体中文用户）

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | 解压花朵分色小游戏 |
| Keywords | 分类,排序,三消,休闲,益智,花园,花盆,绳子,烧脑,放松,单机,颜色,整理,治愈 |
| Promotional Text | 拖一拖、分一分、开满一盆！160 关治愈分色谜题，还有限时无尽模式等你来挑战。 |

**Description**

```
把花拖到同色的花下面，挂满一根绳就收成一盆，让花园开满鲜花！Flower Sort 是一款轻松解压的分色益智游戏，想玩多久就玩多久。

怎么玩
• 拿起一朵花（连同它下面的花一起），拖到绳尾同色的绳上，或者空绳上。
• 一根绳挂满它花盆的颜色，就收成一盆。
• 收够目标盆数就过关。
• 卡住了？用撤销、提示、加绳、收盆。

游戏特色
• 160 关，难度一点点往上走
• 问号花露到绳尾才翻开，藤蔓锁要收对花盆才解开
• 新世界解锁冰冻花、阳光盆、长短不一的绳子和双排大棋盘
• 连着收盆打出连击，多拿金币
• 每日挑战、特殊挑战，还有限时的无尽模式
• 收集 48 张可爱的花朵卡片，集齐 8 本收藏册
• 每天签到、抽奖、任务，奖励拿不停
• 轻松的音乐，普通关卡不限时，随时随地玩

Flower Sort 免费游玩，含广告，没有内购。
```

### 繁體中文 · `zh_TW`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | 紓壓花朵分色小遊戲 |
| Keywords | 分類,排序,休閒,益智,花園,花盆,繩子,燒腦,放鬆,單機,顏色,整理,療癒,消除 |
| Promotional Text | 拖一拖、分一分、開滿一盆！160 關療癒分色謎題，還有限時無盡模式等你來挑戰。 |

**Description**

```
把花拖到同色的花下面，掛滿一根繩就收成一盆，讓花園開滿鮮花！Flower Sort 是一款輕鬆紓壓的分色益智遊戲，想玩多久就玩多久。

怎麼玩
• 拿起一朵花（連同它下面的花一起），拖到繩尾同色的繩上，或是空繩上。
• 一根繩掛滿它花盆的顏色，就收成一盆。
• 收夠目標盆數就過關。
• 卡住了？用復原、提示、加繩、收盆。

遊戲特色
• 160 關，難度一點一點往上
• 問號花露到繩尾才翻開，藤蔓鎖要收對花盆才解開
• 新世界解鎖冰凍花、陽光盆、長短不一的繩子和雙排大棋盤
• 連續收盆打出連擊，多拿金幣
• 每日挑戰、特殊挑戰，還有限時的無盡模式
• 收集 48 張可愛的花朵卡片，集滿 8 本收藏冊
• 每天簽到、抽獎、任務，獎勵領不完
• 輕鬆的音樂，一般關卡不限時，隨時隨地都能玩

Flower Sort 免費遊玩，含廣告，沒有內購。
```

### 日本語 · `ja`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | 癒しの花いろ仕分けパズル |
| Keywords | 仕分け,色合わせ,パズル,脳トレ,暇つぶし,癒し,ガーデン,花,鉢,ロープ,オフライン,カジュアル,無料 |
| Promotional Text | ドラッグして、仕分けて、満開に！癒しの160ステージと、時間と勝負するエンドレスモードで遊ぼう。 |

**Description**

```
同じ色の花の下へドラッグして、ロープを鉢の色でいっぱいにすれば収穫！お庭を花でいっぱいにしよう。Flower Sort は、自分のペースで遊べる癒しの色仕分けパズルです。

遊び方
• 花をつかむと、その下の花もいっしょに動きます。先の色が同じロープか、空のロープに置こう。
• ロープが鉢の色でいっぱいになると、鉢を収穫。
• 目標の数だけ鉢を収穫したらクリア！
• 困ったら「もどす」「ヒント」「ロープ」「満タン」を使おう。

特長
• 少しずつ手ごたえが増す全160ステージ
• 先に出ると色がわかる「？」の花、鉢を収穫すると外れるツタのロック
• 新しいワールドでは凍った花、太陽の鉢、長さの違うロープ、2段の大きな盤面が登場
• 続けて収穫してコンボ、コインがもっともらえる
• デイリーチャレンジ、チャレンジ、時間と勝負するエンドレスモード
• かわいいお花カード48枚、図鑑8冊をコンプリートしよう
• ログボ、宝箱、デイリーミッションでごほうびたっぷり
• 癒しのBGM、通常ステージは時間制限なし。いつでも遊べる

Flower Sort は基本無料（広告あり）。アプリ内課金はありません。
```

### 한국어 · `ko`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | 힐링 꽃 색깔 분류 퍼즐 |
| Keywords | 정렬,두뇌,정원,화분,오프라인,캐주얼,무료,게임,맞추기,컬러,플라워,두뇌게임,힐링게임 |
| Promotional Text | 끌어서 분류하고 활짝 피우세요! 힐링 레벨 160개와 시간과 승부하는 무한 모드가 기다려요. |

**Description**

```
같은 색 꽃 아래로 끌어서 줄을 화분 색으로 가득 채우면 수확! 정원을 꽃으로 가득 채워 보세요. Flower Sort는 내 속도대로 즐기는 힐링 색깔 분류 퍼즐이에요.

플레이 방법
• 꽃을 잡으면 그 아래 꽃도 함께 움직여요. 끝 색이 같은 줄이나 빈 줄에 놓으세요.
• 줄이 화분 색으로 가득 차면 화분을 수확해요.
• 목표 개수만큼 수확하면 클리어!
• 막히면 되돌리기, 힌트, 줄 추가, 채우기를 써 보세요.

특징
• 조금씩 어려워지는 160개 레벨
• 줄 끝에 나와야 색이 보이는 물음표 꽃, 화분을 모으면 풀리는 덩굴 잠금
• 새 월드에서는 얼어붙은 꽃, 햇살 화분, 길이가 다른 줄, 2단 보드가 등장해요
• 연속 수확으로 콤보, 코인 보너스까지
• 데일리 챌린지, 챌린지, 시간과 승부하는 무한 모드
• 귀여운 꽃 카드 48장, 도감 8권 완성하기
• 출석 보상, 보물상자, 일일 미션으로 보상 가득
• 편안한 음악, 일반 레벨은 시간 제한 없이 언제든지

Flower Sort는 무료 게임이며 광고가 포함되어 있어요. 인앱 구매는 없어요.
```

### Deutsch · `de`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Entspanntes Farben-Puzzle |
| Keywords | sortieren,blumen,garten,farbe,rätsel,denkspiel,logik,entspannen,offline,topf,seil,kostenlos |
| Promotional Text | Ziehen, sortieren, erblühen lassen! 160 gemütliche Level und ein Endlos-Modus gegen die Uhr warten auf dich. |

**Description**

```
Zieh Blumen an die gleiche Farbe, füll jeden Topf und lass deinen Garten erblühen! Flower Sort ist ein gemütliches Farbsortier-Puzzle, das du in deinem eigenen Tempo spielst.

SO WIRD GESPIELT
• Pack eine Blume – alle Blumen darunter kommen mit – und leg sie an ein Seil, das mit derselben Farbe endet, oder an ein leeres Seil.
• Ist ein Seil voll mit der Farbe seines Topfes, wird der Topf geerntet.
• Ernte alle Töpfe, um das Level zu schaffen.
• Feststecken? Nutze Zurück, Tipp, Seil oder Auffüllen.

HIGHLIGHTS
• 160 Level, die nach und nach kniffliger werden
• Rätselblumen, die ihre Farbe erst zeigen, und Rankenschlösser zum Öffnen
• Neue Welten mit gefrorenen Blumen, Sonnentöpfen, unterschiedlich langen Seilen und Doppelreihen
• Ernte Topf um Topf für Combos und Bonusmünzen
• Tägliche Aufgaben, Challenges und ein Endlos-Modus gegen die Uhr
• Sammle 48 süße Blumenkarten in 8 Alben
• Täglicher Bonus, Schatzziehungen und Tagesaufgaben voller Belohnungen
• Entspannte Musik, kein Zeitlimit in normalen Leveln

Flower Sort ist kostenlos spielbar und enthält Werbung. Es gibt keine In-App-Käufe.
```

### Français · `fr`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Puzzle de tri de couleurs zen |
| Keywords | trier,fleurs,jardin,couleur,casse-tête,logique,réflexion,détente,hors ligne,pot,corde,gratuit |
| Promotional Text | Glisse, trie et fais fleurir ! 160 niveaux tout doux et un mode Sans fin contre la montre t’attendent. |

**Description**

```
Glisse les fleurs sur la même couleur, remplis chaque pot et fais fleurir ton jardin ! Flower Sort est un puzzle de tri de couleurs relaxant, à ton rythme.

COMMENT JOUER
• Prends une fleur : toutes les fleurs en dessous suivent. Pose-les sur une corde qui finit par la même couleur, ou sur une corde vide.
• Quand une corde est pleine de la couleur de son pot, le pot est récolté.
• Récolte tous les pots pour finir le niveau.
• Bloqué ? Utilise Annuler, Indice, Corde ou Remplir.

POINTS FORTS
• 160 niveaux de plus en plus malins
• Des fleurs mystère qui révèlent leur couleur et des verrous de lianes à ouvrir
• De nouveaux mondes avec fleurs gelées, pots soleil, cordes de tailles variées et doubles rangées
• Enchaîne les pots pour des combos et des pièces bonus
• Défis du jour, épreuves spéciales et un mode Sans fin chronométré
• Collectionne 48 jolies cartes fleurs dans 8 albums
• Cadeau quotidien, trésors et missions du jour pleins de récompenses
• Musique douce, pas de chrono dans les niveaux normaux

Flower Sort est gratuit et contient des publicités. Il n’y a aucun achat intégré.
```

### Español · `es`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Puzle relajante de colores |
| Keywords | ordenar,flores,jardín,rompecabezas,lógica,mente,relax,sin conexión,maceta,cuerda,gratis,casual |
| Promotional Text | ¡Arrastra, ordena y florece! 160 niveles relajantes y un modo Infinito contra reloj te esperan. |

**Description**

```
¡Arrastra las flores al mismo color, llena cada maceta y haz florecer tu jardín! Flower Sort es un puzle de ordenar colores relajante para jugar a tu ritmo.

CÓMO JUGAR
• Toma una flor y las de abajo se mueven con ella. Suéltalas en una cuerda que termine en el mismo color o en una cuerda vacía.
• Cuando una cuerda se llena del color de su maceta, la maceta se completa.
• Completa todas las macetas para superar el nivel.
• ¿Atascado? Usa Deshacer, Pista, Cuerda o Llenar.

CARACTERÍSTICAS
• 160 niveles que se vuelven más ingeniosos poco a poco
• Flores misterio que revelan su color y candados de enredadera
• Nuevos mundos con flores congeladas, macetas de sol, cuerdas de distinto largo y tableros dobles
• Completa macetas seguidas para hacer combos y ganar monedas extra
• Desafíos diarios, retos especiales y un modo Infinito contra reloj
• Colecciona 48 cartas de flores en 8 álbumes
• Regalo diario, tesoros y misiones diarias llenas de premios
• Música relajante y sin límite de tiempo en los niveles normales

Flower Sort es gratis y tiene anuncios. No tiene compras dentro de la app.
```

### Português (Brasil) · `pt`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Quebra-cabeça de cores |
| Keywords | ordenar,flores,jardim,cor,puzzle,lógica,mente,relaxante,offline,vaso,corda,grátis,casual |
| Promotional Text | Arraste, organize e floresça! 160 fases relaxantes e um modo Infinito contra o tempo esperam por você. |

**Description**

```
Arraste as flores para a mesma cor, complete cada vaso e faça seu jardim florescer! Flower Sort é um quebra-cabeça relaxante de organizar cores, no seu ritmo.

COMO JOGAR
• Pegue uma flor e as de baixo vêm junto. Solte numa corda que termina na mesma cor ou numa corda vazia.
• Quando a corda fica cheia da cor do vaso, o vaso é colhido.
• Colha todos os vasos para passar de fase.
• Travou? Use Desfazer, Dica, Corda ou Encher.

DESTAQUES
• 160 fases que ficam mais desafiadoras aos poucos
• Flores-mistério que revelam a cor e cadeados de trepadeira para abrir
• Novos mundos com flores congeladas, vasos de sol, cordas de tamanhos diferentes e tabuleiros duplos
• Colha vasos em sequência para fazer combos e ganhar moedas extras
• Desafios diários, desafios especiais e um modo Infinito contra o tempo
• Colecione 48 cartas de flores em 8 álbuns
• Presente diário, tesouros e missões diárias cheias de prêmios
• Música relaxante e sem limite de tempo nas fases normais

Flower Sort é grátis e tem anúncios. Não há compras no app.
```

### Italiano · `it`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Puzzle rilassante di colori |
| Keywords | ordinare,fiori,giardino,colore,rompicapo,logica,mente,relax,offline,vaso,corda,gratis,casual |
| Promotional Text | Trascina, ordina e fai fiorire! Ti aspettano 160 livelli rilassanti e la modalità Infinito contro il tempo. |

**Description**

```
Trascina i fiori sullo stesso colore, riempi ogni vaso e fai fiorire il tuo giardino! Flower Sort è un rompicapo rilassante in cui ordinare i colori con calma.

COME SI GIOCA
• Prendi un fiore: quelli sotto lo seguono. Lasciali su una corda che finisce con lo stesso colore o su una corda vuota.
• Quando una corda è piena del colore del suo vaso, il vaso è completato.
• Completa tutti i vasi per superare il livello.
• Bloccato? Usa Annulla, Aiuto, Corda o Riempi.

CARATTERISTICHE
• 160 livelli sempre un po' più ingegnosi
• Fiori mistero che svelano il colore e lucchetti di rampicanti da aprire
• Nuovi mondi con fiori ghiacciati, vasi del sole, corde di lunghezze diverse e doppie file
• Completa vasi di fila per combo e monete bonus
• Sfide giornaliere, eventi speciali e la modalità Infinito a tempo
• Colleziona 48 carte fiorite in 8 album
• Regalo giornaliero, tesori e missioni giornaliere ricche di premi
• Musica rilassante e nessun limite di tempo nei livelli normali

Flower Sort è gratuito e contiene pubblicità. Non ci sono acquisti in-app.
```

### Русский · `ru`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Спокойная сортировка цветов |
| Keywords | сортер,головоломка,логика,сад,горшок,верёвка,релакс,офлайн,бесплатно,игра,ум,цветок |
| Promotional Text | Перетаскивай, сортируй и собирай букеты! 160 уютных уровней и Бесконечный режим на время. |

**Description**

```
Перетаскивай цветы к цветам того же цвета, заполняй горшки и укрась свой сад! Flower Sort — уютная головоломка-сортировка, в которую можно играть в своём темпе.

КАК ИГРАТЬ
• Возьми цветок — цветы под ним поедут вместе. Положи их на верёвку, которая кончается тем же цветом, или на пустую.
• Когда верёвка заполнена цветом своего горшка, горшок собран.
• Собери все горшки, чтобы пройти уровень.
• Застрял? Используй «Назад», «Совет», «Верёвку» или «Заполнить».

ОСОБЕННОСТИ
• 160 уровней, которые постепенно становятся хитрее
• Цветы-загадки, которые открывают свой цвет, и замки из лиан
• Новые миры: замёрзшие цветы, солнечные горшки, верёвки разной длины и двойные ряды
• Собирай горшки подряд — получай комбо и бонусные монеты
• Ежедневные задачи, испытания и Бесконечный режим на время
• Собери 48 милых цветочных карточек в 8 альбомах
• Ежедневный подарок, клады и задания с наградами
• Спокойная музыка и никакого таймера в обычных уровнях

Flower Sort — бесплатная игра с рекламой. Встроенных покупок нет.
```

### Türkçe · `tr`

| 字段 | 内容 |
|---|---|
| Name | Flower Sort |
| Subtitle | Rahatlatıcı renk bulmacası |
| Keywords | sıralama,çiçek,bahçe,zeka,mantık,rahatla,çevrimdışı,saksı,ip,ücretsiz,oyun,eşleştir |
| Promotional Text | Sürükle, sırala, çiçek açtır! 160 keyifli seviye ve zamana karşı Sonsuz mod seni bekliyor. |

**Description**

```
Çiçekleri aynı renge sürükle, her saksıyı doldur ve bahçeni çiçeklerle donat! Flower Sort, kendi hızında oynayacağın rahatlatıcı bir renk sıralama bulmacası.

NASIL OYNANIR
• Bir çiçeği tut, altındaki çiçekler de onunla gelir. Ucu aynı renkte olan bir ipe ya da boş bir ipe bırak.
• Bir ip saksısının rengiyle dolunca saksı toplanır.
• Bölümü geçmek için tüm saksıları topla.
• Takıldın mı? Geri al, İpucu, İp ya da Doldur'u kullan.

ÖZELLİKLER
• Yavaş yavaş zorlaşan 160 seviye
• Rengini sonradan gösteren gizemli çiçekler ve açılacak sarmaşık kilitleri
• Yeni dünyalarda donmuş çiçekler, güneş saksıları, farklı uzunlukta ipler ve çift sıralı tahtalar
• Art arda saksı toplayıp kombo yap, ekstra altın kazan
• Günlük görevler, etkinlikler ve zamana karşı Sonsuz mod
• 8 albümde 48 sevimli çiçek kartı topla
• Günlük hediye, hazine çekilişi ve ödül dolu günlük görevler
• Rahatlatıcı müzik, normal seviyelerde süre sınırı yok

Flower Sort ücretsizdir ve reklam içerir. Uygulama içi satın alma yoktur.
```

---

## Google Play

应用名称（30）各语言都是 **Flower Sort**；完整说明（4000）用上面同语言的 Description。简短说明（80）：

| 语言 | 简短说明 |
|---|---|
| en | Drag flowers to matching colors, fill every pot and let your garden bloom! |
| zh_CN | 把花拖到同色的花下面，挂满一盆就收走，轻松解压的分色谜题！ |
| zh_TW | 把花拖到同色的花下面，掛滿一盆就收走，輕鬆紓壓的分色謎題！ |
| ja | 同じ色の花へドラッグして鉢をいっぱいに！癒しの色仕分けパズル |
| ko | 같은 색 꽃끼리 모아 화분을 채우세요! 힐링 색깔 분류 퍼즐 |
| de | Zieh Blumen zur gleichen Farbe, füll jeden Topf und lass den Garten blühen! |
| fr | Trie les fleurs par couleur, remplis les pots et fais fleurir ton jardin ! |
| es | ¡Ordena flores por color, llena cada maceta y haz florecer tu jardín! |
| pt | Organize as flores por cor, complete os vasos e faça o jardim florescer! |
| it | Ordina i fiori per colore, riempi i vasi e fai fiorire il giardino! |
| ru | Сортируй цветы по цвету, собирай горшки и укрась свой сад! |
| tr | Çiçekleri renge göre sırala, saksıları doldur, bahçeni çiçeklendir! |

---

## 已退出的平台

微信小游戏已退出本项目的开发、打包和提审范围（2026-11-29 用户定）。底座留下的微信相关代码和配置（`client/assets/scripts/platform/platformWechat.ts`、`tools/wechat/`、`client/build-config/wechatgame.json`、`game.json` 的 `wechat` 段和 `languages.wechat`）先不删，不维护、不构建、不验收。
