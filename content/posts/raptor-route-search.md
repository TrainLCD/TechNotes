---
title: "時刻表なしで全国の鉄道経路を探索 TrainLCDにRAPTORを導入した話"
date: 2026-12-29
description: 三鷹から中目黒まで、どこで乗り換えますか？ StationAPIが乗車本数ごとに経路を探し、アプリが車内案内用の駅一覧を組み立てるまでを追います。
tags: [StationAPI, Rust, 経路検索, RAPTOR]
art: route
speakerDeckId: "9a7b3a0beb5144c58d12ce04eb619b42"
---

きったんです。三鷹駅で電車を待っていて、これから中目黒まで行きたいとします。東横線に乗るために渋谷まで出るなら、新宿から埼京線に乗るか、吉祥寺から井の頭線に乗るか。いくつか思いつきますよね。

ところが、以前の[TrainLCD](https://trainlcd.app/)では、三鷹からの行き先に中目黒を選べませんでした。

[Gunma.web #61の発表](https://speakerdeck.com/tinykitten/gunma-dot-web-61)でもお話ししたとおり、選べるのは同じ路線の駅や、あらかじめ登録してある直通先の駅に限られていました。でも、初めて使う人からすれば、行き先を検索して何も出てこなかったら「この路線には対応してないんだな」と思いますよね。

そこで、駅や路線の情報を返すStationAPIに、乗り換えを含む経路を探す仕組みを入れました。使ったのは公共交通向けの経路探索アルゴリズム、**RAPTOR**です。ちょっと変わっているのは、鉄道の経路を探すのに時刻表を引かないところです。

## 三鷹から「どっちの中目黒」に行く？

中目黒には東急東横線と東京メトロ日比谷線が乗り入れています。TrainLCDは電車のドアの上にある液晶をスマホで再現するアプリなので、最後にどの路線に乗っているかで、画面に出したい駅の並びが変わります。

そこで、行き先を入力したときと、検索結果をタップしたときで、StationAPIに聞くことを分けています。

「中目黒」と入力したときは、`stationsByName` で三鷹から乗り換えて行ける駅を調べます。この段階では[所要時間を持たない路線網](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/src/repository.rs#L173-L203)を使います。東横線の中目黒にも日比谷線の中目黒にも行けるので、両方が候補になります。

東横線の中目黒をタップすると、今度は `connectedRoutes` で具体的な経路を探します。[アプリのクエリ](https://github.com/TrainLCD/MobileApp/blob/ea30c13820e1e291cabddb0a4a49d3805de61dff/src/lib/graphql/queries.ts#L508-L540)から今回見たい項目を抜き出すと、こうなります。

```graphql
{
  connectedRoutes(
    fromStationGroupId: 1131105
    toStationGroupId: 2600103
    viaLineId: 26001
  ) {
    totalSeconds
    legs {
      fromStation { name id groupId }
      toStation { name id groupId }
      recommendedGroupId
      trainTypes { groupId name }
      stationGroupIds
    }
  }
}
```

`viaLineId` の `26001` が東横線です。名前からは経由する路線の指定に見えますが、[この条件が効くのは目的地で降りるとき](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/stationapi/src/domain/route_search.rs#L1038-L1058)です。

[StationAPIの794afd8](https://github.com/TrainLCD/StationAPI/tree/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f)で鉄道データを生成し、手元でこのクエリを実行したところ、6件返ってきました。おすすめの先頭は **三鷹 → 新宿 → 渋谷 → 中目黒**。吉祥寺で乗り換える経路も入っています。

## 電車にもう1本乗れると、どこまで行けるか

実はStationAPIには以前から乗り換えを探す処理がありました。列車の種別と降りる駅の組み合わせを順番に試す幅優先探索です。三鷹から中目黒は、[目的地にたどり着く前に探索の上限に達して0件になる例](https://github.com/TrainLCD/StationAPI/pull/1686)でした。

[RAPTORの原論文](https://www.microsoft.com/en-us/research/publication/round-based-public-transit-routing/)では、列車やバスに乗る本数を1本ずつ増やして、各停留所にどれだけ早く着けるかを調べます。この1本分の処理をラウンドと呼びます。「乗り換えずに行きたい」と「乗り換えても早く着きたい」を、ラウンドごとの結果で比べられるのが、TrainLCDにとってうれしいところです。先ほどの経路をラウンドごとにたどってみます。

| ラウンド | 乗る区間 | 乗り換え |
| --- | --- | --- |
| 1 | 三鷹 → 新宿 | なし |
| 2 | 新宿 → 渋谷 | 新宿で1回目 |
| 3 | 渋谷 → 中目黒 | 渋谷で2回目 |

StationAPIは、列車がどの駅をどんな順番で通り、どこに停まるかを「系統」ごとに持っています。RAPTORはこの駅の並びを順にたどります。途中で何駅通っても、同じ電車に乗っている間はひとつのラウンドです。

例えば三鷹から中央特快に乗れば、中野も新宿も第1ラウンドで調べられます。吉祥寺も駅の並びには入っていますが、中央特快は通過するので降りられません。吉祥寺で井の頭線に乗り換えるなら、同じ第1ラウンドで調べた別の列車を使います。

ここで、中央線を降りた新宿の駅IDは `1131211`、次に埼京線に乗る新宿の駅IDは `1132104` です。違うIDの駅でどうやって乗り換えるんでしょうか。

先ほどのクエリで両方の `groupId` を見ると、どちらも `1130208` です。探索中はこの**駅グループ**に「ここまで何秒で来られたか」を記録します。中央線で新宿に着けば、次のラウンドでは同じグループの埼京線にも乗れます。

[実装の `raptor` 関数](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/stationapi/src/domain/route_search.rs#L654-L763)では、新たに到達できた駅グループや、前回より早く着けるようになった駅グループを `marked` に入れます。次に調べるのは、そこに停まる系統だけです。各駅の前回の値を引き継いで、もう1本乗ると短くなるところだけを更新します。更新がなくなるか、6本目まで調べたら終了です。

## 時刻表がないので、次の電車を何分待つか決めておく

普通なら新宿に着く時刻が分かれば、そこから乗れる埼京線を時刻表で探せます。ところが、先ほどのクエリには三鷹を何時に出るかすら指定していません。

TrainLCDにはもともと、次の駅まであと何分かを見積もる仕組みがあります。そこで[到着時間の推定に使っている線路の長さや速度の設定](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/src/repository.rs#L155-L172)を経路検索でも使っています。途中の駅に停まるか、通過するかも乗車時間に反映します。

ただ、乗っている時間だけで比べると、例えば東京から渋谷に行くのに山手線より成田エクスプレスをすすめてしまいます。ホームに着いて、すぐ来るとは限りませんよね。

そこで、乗車駅での種別に応じて[運転間隔の半分を想定した待ち時間](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/stationapi/src/domain/route_search.rs#L59-L78)を足します。特急・新幹線なら15分、急行・新快速なら5分、各停や快速などは3分が基本です。乗り換えるときは、ホームを移動する時間も一律3分足します。

先ほどの経路を[探索の計算式](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/docs/route-search.md)に当てはめて、区間ごとに秒数を足してみます。各列はその駅に着くまでの1区間分です。最下段に、三鷹で最初の電車を待ち始めてからの累計を載せました。

| 秒数 | 新宿着 | 渋谷着 | 中目黒着 |
| --- | ---: | ---: | ---: |
| 徒歩 | 0 | 180 | 180 |
| 待ち | 180 | 180 | 180 |
| 乗車 | 844 | 213 | 174 |
| 累計 | 1,024 | 1,597 | 2,131 |

ところが、返ってきた `totalSeconds` は **1,951秒**。ちょうど3分短いです。

最初の列車を選ぶときには、三鷹でどれくらい待ちそうかも比べたいです。一方、三鷹を発車してから中目黒に着くまでに、三鷹で待っていた時間は入りません。そこで、[経路を返すときに最初の待ち時間だけを引いています](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/stationapi/src/domain/route_search.rs#L893-L929)。新宿と渋谷で歩いたり待ったりする時間は残ります。

## 1分早く着くなら、もう1回乗り換えますか？

せっかく座れたのに、1分縮めるためにわざわざ乗り換えるのも面倒ですよね。

StationAPIでは、おすすめ順を決めるときに、乗り換え1回につきさらに5分の重みを付けています。先ほどの経路なら2,131秒に2回分の600秒を足して、2,731秒相当の値でほかの経路と比べます。この10分は順位付け専用で、`totalSeconds` には入りません。

では、乗り換えが同じ2回で、新宿経由よりも時間がかかる吉祥寺経由は、どうして候補に残ったんでしょうか。各駅で一番いい値だけを覚えていたら、渋谷の時点で負けてしまいます。実は、[見つかった経路の一部を使えなくして、もう一度探索しています](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/stationapi/src/domain/route_search.rs#L549-L641)。最初の探索を含めて最大8回。大きな遠回りや重複を除き、最大6件を返します。

[発表の12枚目](https://speakerdeck.com/tinykitten/gunma-dot-web-61?slide=12)で触れた、都会では候補が多くて選びづらいという話は、この6件という数字だけでは伝わりづらいかもしれません。ひとつの経路でも、区間ごとに複数の種別を選べることがあります。例えば先頭の経路の三鷹から新宿までを見ると、快速、通勤快速、中央特快の3種類が `trainTypes` に入っています。

## 中央線の新宿と埼京線の新宿を両方残す

ここでアプリが毎回各駅停車を選ぶと、せっかく快速で計算した所要時間と、画面で案内する停車駅が食い違います。[実際にこの問題があった](https://github.com/TrainLCD/MobileApp/pull/7201)ので、StationAPIは各区間の `recommendedGroupId` に、探索で使った系統のIDを入れて返します。三鷹から新宿なら `22`、中央特快です。

アプリは[区間ごとにその系統の駅一覧を取得](https://github.com/TrainLCD/MobileApp/blob/ea30c13820e1e291cabddb0a4a49d3805de61dff/src/hooks/useDestinationSelection.ts#L150-L194)し、`stationGroupIds` の順に駅を拾ってつなぎます。このとき、さっきの新宿の駅IDが違うことに意味が出てきます。

探索中はひとつの新宿として扱いましたが、案内には中央線の新宿も埼京線の新宿も必要です。そこで[区間の境目で駅IDまで同じときだけ、重複する駅をひとつにまとめます](https://github.com/TrainLCD/MobileApp/blob/ea30c13820e1e291cabddb0a4a49d3805de61dff/src/utils/routeSearch.ts#L254-L271)。これで乗り換えを含む経路も、直通運転のときと同じように、ひと続きの駅一覧として車内案内に渡せます。

もちろん、実際に新宿で3分で乗り換えられるか、終電に間に合うかまでは分かりません。別の駅グループまで歩いて乗り換える経路も対象外です。曜日や時間帯が限られるS-TRAINなどは、[運行条件を確認したうえで自動探索から外しています](https://github.com/TrainLCD/StationAPI/blob/794afd80b1a8f9d9f3592bb74ac5f32ed4ad577f/docs/route-service-audit.md)。

それでも三鷹で「中目黒」と入力すれば、新宿経由も吉祥寺経由も選べます。どこで乗り換えて、どの駅に停まる電車に乗るのか。そこまで決まれば、TrainLCDはいつもの案内を始められます。三鷹で中央特快に乗ったら「次は 中野」です。
