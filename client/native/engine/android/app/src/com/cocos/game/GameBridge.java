// 脚本和 Android 原生之间的桥，事件表见 assets/scripts/platform/platformNative.ts 的文件头（和 iOS 的 GameBridge.mm 同一组）。
// 广告在 GameAds：开着广告时是 app/ads/on 里的 AdMob 实现，关掉时是 app/ads/off 里的空实现（app/build.gradle 的 GAME_ADS）。
// 统计（game.track）交给 Firebase Analytics（app/google-services.json 的项目）。
// 年龄与资格（docs/06 第 4 节）：答了年龄题才判断；12 岁及以下、不回答、13–17 岁在没开放的地区 → 不放广告、不开统计（audience）。
// 云存档（game.cloudLoad / game.cloudSave）在 GameCloud：配了 Play 游戏服务时是 app/cloud/on 里的实现，没配时是 app/cloud/off 里的空实现（app/build.gradle 的 GAME_CLOUD）。
package com.cocos.game;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.telephony.TelephonyManager;
import android.util.Log;

import com.cocos.lib.CocosHelper;
import com.cocos.lib.JsbBridgeWrapper;
import com.google.firebase.FirebaseApp;
import com.google.firebase.analytics.FirebaseAnalytics;
import com.google.firebase.crashlytics.FirebaseCrashlytics;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.EnumMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;

public final class GameBridge {
    private static Activity activity;
    private static FirebaseAnalytics analytics;
    /** 统计开着没有：默认关（清单里 firebase_analytics_collection_enabled=false），按年龄和地区有资格才开 */
    private static volatile boolean analyticsOn = false;
    /** 按年龄、地区、同意有资格统计（GameAds 判定后经 setAnalytics 给过来） */
    private static volatile boolean analyticsEligible = false;
    /** 玩家在设置 → 隐私与条款里关了统计（脚本存在本机，game.init / game.analytics 带过来）：关了就算有资格也不统计 */
    private static volatile boolean analyticsOff = false;
    /** GDPR 地区（UMP 的 IABTCF_gdprApplies=1：欧洲经济区、英国、瑞士）：同意模式由 UMP 写给 Firebase，我们不授予 analytics_storage */
    private static volatile boolean analyticsGdpr = false;
    /** GDPR 地区玩家同意了 TCF 第 1 项（在设备上存取信息）；拒绝了 analytics_storage 也拒绝、不开 Crashlytics */
    private static volatile boolean analyticsStorageOk = true;
    /** 13–17 岁路线：广告类三项一律拒绝 */
    private static volatile boolean analyticsTeen = false;
    /** Crashlytics 开着没有（脚本错误上报看它） */
    private static volatile boolean crashOn = false;
    /** 13–17 岁放广告、开统计的地区（ISO 国家码，小写）。公司规矩只开英国（数字同意年龄 13 岁），其余关闭 */
    private static final String[] TEEN_REGIONS = {"gb"};
    private static final String TAG = "GameBridge";

    private GameBridge() {}

    /** AppActivity.onCreate 里调一次：注册事件 */
    public static void setup(Activity act) {
        activity = act;
        analytics = FirebaseAnalytics.getInstance(act.getApplicationContext());
        JsbBridgeWrapper bridge = JsbBridgeWrapper.getInstance();
        bridge.addScriptEventListener("game.init", arg -> {
            JSONObject init = parse(arg);
            analyticsOff = init.optBoolean("analyticsOff", false);
            ui(() -> GameAds.start(activity, init.optJSONObject("ads"), init.optString("age", "")));
        });
        bridge.addScriptEventListener("game.age", arg -> {
            String age = parse(arg).optString("age", "");
            ui(() -> GameAds.setAge(age));
        });
        bridge.addScriptEventListener("game.rewarded", arg -> ui(GameAds::showRewarded));
        bridge.addScriptEventListener("game.interstitial", arg -> ui(GameAds::showInterstitial));
        bridge.addScriptEventListener("game.banner", arg -> ui(() -> GameAds.setBannerVisible(parse(arg).optBoolean("show", false))));
        bridge.addScriptEventListener("game.privacy", arg -> ui(GameAds::openPrivacyOptions));
        bridge.addScriptEventListener("game.vibrate", arg -> ui(() -> vibrate(parse(arg).optString("kind", "medium"))));
        bridge.addScriptEventListener("game.share", arg -> ui(() -> share(parse(arg).optString("text", ""))));
        bridge.addScriptEventListener("game.track", arg -> track(parse(arg)));
        bridge.addScriptEventListener("game.analytics", arg -> {
            boolean off = parse(arg).optBoolean("off", false);
            ui(() -> {
                analyticsOff = off;
                applyAnalytics();
                // GDPR 地区重新打开：关的时候我们把同意全拒了，请 UMP 重新把玩家原来的选择写给 Firebase
                if (!off && analyticsGdpr) GameAds.refreshConsent();
            });
        });
        bridge.addScriptEventListener("game.error", arg -> {
            JSONObject e = parse(arg);
            recordScriptError(e.optString("msg", ""), e.optString("stack", ""));
        });
        GameCloud.start(act);
        bridge.addScriptEventListener("game.cloudLoad", arg -> ui(GameCloud::load));
        bridge.addScriptEventListener("game.cloudSave", arg -> {
            String data = parse(arg).optString("data", "");
            ui(() -> GameCloud.save(data));
        });
    }

    // ---------------------------------------------------------------- 统计

    /**
     * 按年龄题答案和地区定这个玩家走哪条路：adult（18 岁及以上）、teen（13–17 岁，而且在开放的地区）、off（其余：
     * 12 岁及以下、不回答、没答、13–17 岁在没开放或认不出的地区）。off 不放广告、不开统计
     */
    static String audience(String age) {
        if ("18".equals(age)) return "adult";
        if ("13_15".equals(age) || "16_17".equals(age)) {
            String region = region();
            for (String r : TEEN_REGIONS) if (r.equals(region)) return "teen";
        }
        return "off";
    }

    /** 地区：SIM 卡的国家和当前移动网络的国家一致才算认得出（不用语言、时区、结算国家）；缺一个、对不上、CDMA 网络都算认不出（空串） */
    static String region() {
        try {
            TelephonyManager tm = (TelephonyManager) activity.getSystemService(Activity.TELEPHONY_SERVICE);
            if (tm == null || tm.getPhoneType() == TelephonyManager.PHONE_TYPE_CDMA) return "";
            String sim = tm.getSimCountryIso();
            String net = tm.getNetworkCountryIso();
            if (sim == null || net == null || sim.isEmpty() || !sim.equalsIgnoreCase(net)) return "";
            return sim.toLowerCase(Locale.ROOT);
        } catch (RuntimeException e) {
            return "";
        }
    }

    /** GameAds 判定的统计资格（年龄、地区、同意）；真开不开还要看玩家在设置里关没关 */
    /**
     * GameAds 判定的统计资格（用户层技能 game-studio-pipeline 08 第 2 节，2026-11-29 定）：eligible = 年龄路线不是 off 且 UMP 问过；
     * gdpr = 欧洲经济区 / 英国 / 瑞士（UMP 说 GDPR 适用）；storageOk = 那里的玩家同意了 TCF 第 1 项；teen = 13–17 岁路线
     */
    static void setAnalytics(boolean eligible, boolean gdpr, boolean storageOk, boolean teen) {
        analyticsEligible = eligible;
        analyticsGdpr = gdpr;
        analyticsStorageOk = storageOk;
        analyticsTeen = teen;
        applyAnalytics();
    }

    /**
     * 统计开关：有资格、玩家没在设置里关才开；关掉立即停（撤回 = setAnalyticsCollectionEnabled(false) + 同意全拒）。
     * 同意模式：GDPR 地区以外我们自己给 analytics_storage、广告类三项一律拒绝；GDPR 地区由 UMP（AdMob 开了同意模式）把玩家的选择写给 Firebase，
     * 我们不授予 analytics_storage，只在拒绝了 TCF 第 1 项时全拒、13–17 岁时拒绝广告类三项。Crashlytics 同一资格（GDPR 地区还要第 1 项同意）
     */
    private static void applyAnalytics() {
        boolean on = analyticsEligible && !analyticsOff;
        analyticsOn = on;
        if (!on) {
            analytics.setConsent(consent(false, false));
        } else if (!analyticsGdpr) {
            analytics.setConsent(consent(true, false));
        } else if (!analyticsStorageOk) {
            analytics.setConsent(consent(false, false));
        } else if (analyticsTeen) {
            analytics.setConsent(consent(null, false));
        }
        analytics.setAnalyticsCollectionEnabled(on);
        setCrashlytics(on && (!analyticsGdpr || analyticsStorageOk));
        Log.i(TAG, "AGE analytics=" + (on ? "on" : "off") + " eligible=" + analyticsEligible + " optOut=" + analyticsOff + " gdpr=" + analyticsGdpr + " storage=" + analyticsStorageOk + " crash=" + crashOn);
        reportAnalytics(on);
    }

    /** analytics：true 授予 / false 拒绝 / null 不动（GDPR 地区交给 UMP）；ads：广告类三项（我们只会拒绝） */
    private static Map<FirebaseAnalytics.ConsentType, FirebaseAnalytics.ConsentStatus> consent(Boolean analyticsStorage, boolean ads) {
        Map<FirebaseAnalytics.ConsentType, FirebaseAnalytics.ConsentStatus> c = new EnumMap<>(FirebaseAnalytics.ConsentType.class);
        if (analyticsStorage != null) c.put(FirebaseAnalytics.ConsentType.ANALYTICS_STORAGE, analyticsStorage ? FirebaseAnalytics.ConsentStatus.GRANTED : FirebaseAnalytics.ConsentStatus.DENIED);
        FirebaseAnalytics.ConsentStatus ad = ads ? FirebaseAnalytics.ConsentStatus.GRANTED : FirebaseAnalytics.ConsentStatus.DENIED;
        c.put(FirebaseAnalytics.ConsentType.AD_STORAGE, ad);
        c.put(FirebaseAnalytics.ConsentType.AD_USER_DATA, ad);
        c.put(FirebaseAnalytics.ConsentType.AD_PERSONALIZATION, ad);
        return c;
    }

    /** Crashlytics 开关（清单默认关）。没有 FirebaseApp（包里没有 google-services.json）时什么都不做 */
    private static void setCrashlytics(boolean on) {
        try {
            if (FirebaseApp.getApps(activity).isEmpty()) return;
            FirebaseCrashlytics.getInstance().setCrashlyticsCollectionEnabled(on);
            crashOn = on;
        } catch (RuntimeException e) {
            Log.w(TAG, "crashlytics toggle failed");
        }
    }

    /** 脚本错误按 Crashlytics 非致命问题上报（脚本那头每次启动同一错误只报一次、最多 20 个）；JS 调用栈写成 Java 栈，按它归类 */
    private static void recordScriptError(String msg, String stack) {
        if (!crashOn || msg.isEmpty()) return;
        try {
            RuntimeException e = new RuntimeException("JS: " + msg);
            java.util.List<StackTraceElement> frames = new java.util.ArrayList<>();
            for (String line : stack.split("\n")) {
                String t = line.trim();
                if (t.isEmpty() || frames.size() >= 30) continue;
                java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?:at\\s+)?([^\\s(@]*)\\s*[(@]?([^()\\s]*?):(\\d+)(?::\\d+)?\\)?$").matcher(t);
                if (m.find()) frames.add(new StackTraceElement("JS", m.group(1).isEmpty() ? "<anonymous>" : m.group(1), m.group(2), Integer.parseInt(m.group(3))));
                else frames.add(new StackTraceElement("JS", t.length() > 80 ? t.substring(0, 80) : t, "", -1));
            }
            if (!frames.isEmpty()) e.setStackTrace(frames.toArray(new StackTraceElement[0]));
            FirebaseCrashlytics.getInstance().recordException(e);
        } catch (RuntimeException ignored) {
            // 上报失败不影响游戏
        }
    }

    /** 告诉脚本统计的状态（设置里的开关、统计 ID）。统计 ID = Firebase 应用实例 ID，玩家要删除数据时报给我们；关着时不取 */
    private static void reportAnalytics(boolean on) {
        String head = "{\"eligible\":" + analyticsEligible + ",\"on\":" + on + ",\"id\":";
        if (!on) {
            send("game.analytics", head + "\"\"}");
            return;
        }
        analytics.getAppInstanceId().addOnCompleteListener(t -> {
            String id = t.isSuccessful() && t.getResult() != null ? t.getResult() : "";
            send("game.analytics", head + JSONObject.quote(id) + "}");
        });
    }

    /** {name, params}：参数只留字符串和数字（Analytics 只认这两种），true / false 记成 1 / 0 */
    private static void track(JSONObject ev) {
        String name = ev.optString("name", "");
        // 没资格（没答年龄题、12 岁及以下、不回答……）不记
        if (name.isEmpty() || !analyticsOn) return;
        JSONObject p = ev.optJSONObject("params");
        Bundle b = new Bundle();
        if (p != null) {
            for (Iterator<String> it = p.keys(); it.hasNext(); ) {
                String k = it.next();
                Object v = p.opt(k);
                if (v instanceof Boolean) b.putLong(k, (Boolean) v ? 1L : 0L);
                else if (v instanceof Integer || v instanceof Long) b.putLong(k, ((Number) v).longValue());
                else if (v instanceof Number) b.putDouble(k, ((Number) v).doubleValue());
                else if (v instanceof String) b.putString(k, (String) v);
            }
        }
        analytics.logEvent(name, b);
    }

    // ---------------------------------------------------------------- 震动、分享

    private static void vibrate(String kind) {
        Vibrator v = (Vibrator) activity.getSystemService(Activity.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        int ms = "light".equals(kind) ? 12 : "heavy".equals(kind) ? 45 : 25;
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        else v.vibrate(ms);
    }

    private static void share(String text) {
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text);
        activity.startActivity(Intent.createChooser(send, null));
        // 打开系统选择器不代表用户完成分享。
        send("game.share", "{\"ok\":false}");
    }

    // ---------------------------------------------------------------- 工具

    private static void ui(Runnable r) {
        activity.runOnUiThread(r);
    }

    /** 回给脚本：脚本跑在游戏线程上，从那里发 */
    static void send(String event, String json) {
        CocosHelper.runOnGameThread(() -> JsbBridgeWrapper.getInstance().dispatchEventToScript(event, json));
    }

    private static JSONObject parse(String arg) {
        try {
            return new JSONObject(arg == null || arg.isEmpty() ? "{}" : arg);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }
}
