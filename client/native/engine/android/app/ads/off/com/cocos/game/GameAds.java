// 没有广告的版本（game.json 的 ads.enabled 为 false，app/build.gradle 的 GAME_ADS）：不依赖广告 SDK，
// 告诉脚本「这一版没有广告」（off），看广告的入口隐藏；万一还是收到请求，按不可用回复。
package com.cocos.game;

import android.app.Activity;

import org.json.JSONObject;

final class GameAds {
    private GameAds() {}

    private static String age = "";

    static void start(Activity act, JSONObject ads, String ageBand) {
        GameBridge.send("game.ads", "{\"ready\":false,\"off\":true}");
        setAge(ageBand);
    }

    /** 没有广告也照年龄和地区决定开不开统计（docs/06 第 4 节） */
    static void setAge(String ageBand) {
        age = ageBand == null ? "" : ageBand;
        GameBridge.setAnalytics(!"off".equals(GameBridge.audience(age)));
    }

    static void recheck() {
        if (!age.isEmpty()) setAge(age);
    }

    static void showRewarded() {
        GameBridge.send("game.rewarded", "{\"result\":\"unavailable\"}");
    }

    static void showInterstitial() {
        GameBridge.send("game.interstitial", "{}");
    }

    static void setBannerVisible(boolean show) {}

    static void openPrivacyOptions() {
        GameBridge.send("game.privacy", "{\"ok\":false}");
    }
}
