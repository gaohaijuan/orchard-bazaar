// 脚本和 iOS 原生之间的桥，事件表见 assets/scripts/platform/platformNative.ts 的文件头。
//
// 广告：Google Mobile Ads（AdMob）+ 用户同意（UMP，欧洲等地要先问）+ 跟踪授权（ATT）。
// SDK 由 ./package.sh 选择 iOS 时 下载到 native/engine/ios/sdk/（不进仓库）；game.json 关了广告（CMakeLists 的 GAME_ADS）
// 或没下载时不链 SDK，照样能编译，只是没有广告（__has_include 判断）：告诉脚本这一版没有广告（off），
// 看广告的入口隐藏，也不弹广告同意和跟踪授权。
//
// 统计：Firebase Analytics（game.track）。SDK 同样由 ./package.sh 下载到 sdk/firebase/，没下载时不链，统计事件丢掉（__has_include 判断）。
// 配置是 ios/GoogleService-Info.plist（本项目自己的 Firebase 项目，还没建；没有这个文件 CMakeLists 就不链 Firebase），CMakeLists 拷进 .app
//
// 云存档：iCloud 键值存储（game.cloudLoad / game.cloudSave / game.cloudChange，docs/01 4.13）。要 iCloud 权限（ios/game.entitlements，
// game.json 的 ios.cloudSave 开着时 CMakeLists 签进去）；脚本只在 platform.json 说开着时才发这两个事件
#import "GameBridge.h"

#import <UIKit/UIKit.h>
#include "platform/apple/JsbBridgeWrapper.h"

#if __has_include(<GoogleMobileAds/GoogleMobileAds.h>)
#import <AppTrackingTransparency/AppTrackingTransparency.h>
#import <GoogleMobileAds/GoogleMobileAds.h>
#import <UserMessagingPlatform/UserMessagingPlatform.h>
#define GAME_ADMOB 1
#else
#define GAME_ADMOB 0
#endif

#if __has_include(<FirebaseCore/FirebaseCore.h>) && __has_include(<FirebaseAnalytics/FirebaseAnalytics.h>)
#import <FirebaseCore/FirebaseCore.h>
#import <FirebaseAnalytics/FirebaseAnalytics.h>
#define GAME_FIREBASE 1
#else
#define GAME_FIREBASE 0
#endif

static NSDictionary *GameParse(NSString *arg) {
    NSData *data = [(arg ?: @"{}") dataUsingEncoding:NSUTF8StringEncoding];
    id obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    return [obj isKindOfClass:[NSDictionary class]] ? obj : @{};
}

static void GameSend(NSString *event, NSDictionary *payload) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:(payload ?: @{}) options:0 error:nil];
    NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    [[JsbBridgeWrapper sharedInstance] dispatchEventToScript:event arg:json];
}

static UIViewController *GameRootViewController(void) {
    UIWindow *window = nil;
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if ([scene isKindOfClass:[UIWindowScene class]]) {
            for (UIWindow *w in ((UIWindowScene *)scene).windows) {
                if (w.isKeyWindow) { window = w; break; }
            }
        }
    }
    if (!window) window = UIApplication.sharedApplication.delegate.window;
    UIViewController *vc = window.rootViewController;
    while (vc.presentedViewController) vc = vc.presentedViewController;
    return vc;
}

#if GAME_ADMOB
@interface GameAds : NSObject <GADFullScreenContentDelegate>
@property(nonatomic, copy) NSString *rewardedUnit;
@property(nonatomic, copy) NSString *interstitialUnit;
@property(nonatomic, copy) NSString *bannerUnit;
@property(nonatomic, strong) GADRewardedAd *rewarded;
@property(nonatomic, strong) GADInterstitialAd *interstitial;
@property(nonatomic, strong) GADBannerView *banner;
@property(nonatomic, assign) BOOL earned;
// 这一次激励视频请求的编号（脚本发来，结果原样带回去；脚本按编号认，旧请求迟到的回调不会算到下一次头上）
@property(nonatomic, copy) NSString *rewardedReq;
// 加载失败后隔多久再试（秒）：15 秒起逐次加倍，最长 5 分钟；加载成功就重置。
// 上架前和刚上架时填充很低、断网时也会失败，不重试的话这一局入口一直是灰的
@property(nonatomic, assign) NSTimeInterval rewardedRetry;
@property(nonatomic, assign) NSTimeInterval interstitialRetry;
@property(nonatomic, assign) NSTimeInterval consentRetry;
@property(nonatomic, assign) BOOL rewardedLoading;
@property(nonatomic, assign) BOOL interstitialLoading;
@end

static const NSTimeInterval GAME_RETRY_FIRST = 15;
static const NSTimeInterval GAME_RETRY_MAX = 300;

@implementation GameAds

+ (instancetype)shared {
    static GameAds *ads;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ ads = [[GameAds alloc] init]; });
    return ads;
}

/** 先问同意（UMP），再问跟踪授权（ATT），然后启动 SDK、预加载 */
- (void)startWithUnits:(NSDictionary *)units {
    self.rewardedUnit = units[@"rewarded"] ?: @"";
    self.interstitialUnit = units[@"interstitial"] ?: @"";
    self.bannerUnit = units[@"banner"] ?: @"";
    // 没配激励视频广告位就当这一版没有广告：不问同意、不问跟踪授权，看广告的入口隐藏
    if (self.rewardedUnit.length == 0) {
        GameSend(@"game.ads", @{@"ready" : @NO, @"off" : @YES});
        return;
    }
    [self askConsent];
}

- (void)askConsent {
    UMPRequestParameters *params = [[UMPRequestParameters alloc] init];
    [UMPConsentInformation.sharedInstance
        requestConsentInfoUpdateWithParameters:params
                             completionHandler:^(NSError *_Nullable error) {
                                 if (error) [self reportFail:@"consent" error:error];
                                 // 问同意本身失败了（第一次打开时连不上 Google 等）：同意状态停在「未知」、请求不了广告。
                                 // 不再问的话这一局广告入口一直是灰的，要杀掉重开；隔一会儿再问，间隔和拉广告失败的重试一样
                                 if (error && !UMPConsentInformation.sharedInstance.canRequestAds) {
                                     NSTimeInterval wait = MAX(self.consentRetry, GAME_RETRY_FIRST);
                                     self.consentRetry = MIN(GAME_RETRY_MAX, wait * 2);
                                     dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(wait * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [self askConsent]; });
                                 } else if (!error) {
                                     self.consentRetry = GAME_RETRY_FIRST;
                                 }
                                 [UMPConsentForm loadAndPresentIfRequiredFromViewController:GameRootViewController()
                                                                          completionHandler:^(NSError *_Nullable formError) {
                                                                              if (formError) [self reportFail:@"consent_form" error:formError];
                                                                              [self sendConsent];
                                                                              [self askTrackingThenStart];
                                                                          }];
                             }];
}

- (void)askTrackingThenStart {
    if (@available(iOS 14, *)) {
        [ATTrackingManager requestTrackingAuthorizationWithCompletionHandler:^(ATTrackingManagerAuthorizationStatus status) {
            dispatch_async(dispatch_get_main_queue(), ^{ [self startSdk]; });
        }];
    } else {
        [self startSdk];
    }
}

- (void)startSdk {
    if (!UMPConsentInformation.sharedInstance.canRequestAds) {
        // consent:false 让脚本那头插屏、横幅也停，之前发出的加载请求晚到的 ready 也不算（fishsort #215）
        GameSend(@"game.ads", @{@"ready" : @NO, @"consent" : @NO});
        return;
    }
    [GADMobileAds.sharedInstance startWithCompletionHandler:^(GADInitializationStatus *status) {
        // SDK 起来了：插屏、横幅从这时起就能请求，不用等激励视频加载好（激励一直拉不到时插屏、横幅原来也被挡着）
        GameSend(@"game.ads", @{@"ready" : @NO, @"started" : @YES});
        [self loadRewarded];
        [self loadInterstitial];
    }];
}

/** 拉广告失败：告诉脚本是哪种广告、错误码，脚本记一条埋点（ad_load_fail）；format 还有 consent、consent_form */
- (void)reportFail:(NSString *)format error:(NSError *)error {
    GameSend(@"game.adfail", @{@"format" : format, @"code" : @(error.code), @"msg" : error.localizedDescription ?: @""});
}

- (void)loadRewarded {
    // 已经有一条或正在加载就不重复请求（点了入口、到点重试可能同时触发）
    if (self.rewardedUnit.length == 0 || self.rewarded || self.rewardedLoading) return;
    // 同意被收回后，排队的重试不再发请求（fishsort #215）
    if (!UMPConsentInformation.sharedInstance.canRequestAds) return;
    self.rewardedLoading = YES;
    [GADRewardedAd loadWithAdUnitID:self.rewardedUnit
                            request:[GADRequest request]
                  completionHandler:^(GADRewardedAd *ad, NSError *error) {
                      self.rewardedLoading = NO;
                      self.rewarded = error ? nil : ad;
                      self.rewarded.fullScreenContentDelegate = self;
                      GameSend(@"game.ads", @{@"ready" : @(self.rewarded != nil)});
                      if (self.rewarded) {
                          self.rewardedRetry = GAME_RETRY_FIRST;
                      } else {
                          if (error) [self reportFail:@"rewarded" error:error];
                          NSTimeInterval wait = MAX(self.rewardedRetry, GAME_RETRY_FIRST);
                          self.rewardedRetry = MIN(GAME_RETRY_MAX, wait * 2);
                          dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(wait * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [self loadRewarded]; });
                      }
                  }];
}

- (void)loadInterstitial {
    if (self.interstitialUnit.length == 0 || self.interstitial || self.interstitialLoading) return;
    if (!UMPConsentInformation.sharedInstance.canRequestAds) return;
    self.interstitialLoading = YES;
    [GADInterstitialAd loadWithAdUnitID:self.interstitialUnit
                                request:[GADRequest request]
                      completionHandler:^(GADInterstitialAd *ad, NSError *error) {
                          self.interstitialLoading = NO;
                          self.interstitial = error ? nil : ad;
                          self.interstitial.fullScreenContentDelegate = self;
                          if (self.interstitial) {
                              self.interstitialRetry = GAME_RETRY_FIRST;
                          } else {
                              if (error) [self reportFail:@"interstitial" error:error];
                              NSTimeInterval wait = MAX(self.interstitialRetry, GAME_RETRY_FIRST);
                              self.interstitialRetry = MIN(GAME_RETRY_MAX, wait * 2);
                              dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(wait * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [self loadInterstitial]; });
                          }
                      }];
}

- (void)showRewarded:(NSString *)reqId {
    self.rewardedReq = reqId ?: @"";
    if (!self.rewarded) {
        GameSend(@"game.rewarded", @{@"result" : @"unavailable", @"id" : self.rewardedReq});
        [self loadRewarded];
        return;
    }
    self.earned = NO;
    [self.rewarded presentFromRootViewController:GameRootViewController()
                        userDidEarnRewardHandler:^{ self.earned = YES; }];
}

- (void)showInterstitial {
    if (!self.interstitial) {
        GameSend(@"game.interstitial", @{@"shown" : @NO});
        [self loadInterstitial];
        return;
    }
    [self.interstitial presentFromRootViewController:GameRootViewController()];
}

- (void)setBannerVisible:(BOOL)show {
    if (self.bannerUnit.length == 0) return;
    UIViewController *vc = GameRootViewController();
    if (show && !self.banner) {
        CGFloat width = vc.view.bounds.size.width;
        self.banner = [[GADBannerView alloc] initWithAdSize:GADCurrentOrientationAnchoredAdaptiveBannerAdSizeWithWidth(width)];
        self.banner.adUnitID = self.bannerUnit;
        self.banner.rootViewController = vc;
        self.banner.translatesAutoresizingMaskIntoConstraints = NO;
        [vc.view addSubview:self.banner];
        [NSLayoutConstraint activateConstraints:@[
            [self.banner.bottomAnchor constraintEqualToAnchor:vc.view.safeAreaLayoutGuide.bottomAnchor],
            [self.banner.centerXAnchor constraintEqualToAnchor:vc.view.centerXAnchor],
        ]];
        [self.banner loadRequest:[GADRequest request]];
    }
    self.banner.hidden = !show;
}

- (void)openPrivacyOptions {
    [UMPConsentForm presentPrivacyOptionsFormFromViewController:GameRootViewController()
                                              completionHandler:^(NSError *_Nullable error) {
                                                  // 表单打不开（没网、这个地区不需要）回给脚本提示；改完同意重新判断：原来不同意、现在同意了就初始化并拉广告
                                                  GameSend(@"game.privacy", @{@"ok" : @(error == nil)});
                                                  [self sendConsent];
                                                  [self startSdk];
                                              }];
}

/** game.consent：这个用户要不要「隐私选项」入口（UMP 说需要才给，欧洲等地） */
- (void)sendConsent {
    BOOL required = UMPConsentInformation.sharedInstance.privacyOptionsRequirementStatus == UMPPrivacyOptionsRequirementStatusRequired;
    GameSend(@"game.consent", @{@"privacy" : @(required)});
}

#pragma mark GADFullScreenContentDelegate

- (void)adWillPresentFullScreenContent:(id<GADFullScreenPresentingAd>)ad {
    // 激励视频真的播出来了：脚本从这一刻起不再按超时算，一直等到关掉时的结果（长广告、玩家迟迟不关也不丢奖励）
    if (ad == self.rewarded) GameSend(@"game.rewardedShown", @{@"id" : self.rewardedReq ?: @""});
}

- (void)adDidDismissFullScreenContent:(id<GADFullScreenPresentingAd>)ad {
    if (ad == self.rewarded) {
        GameSend(@"game.rewarded", @{@"result" : self.earned ? @"done" : @"skipped", @"id" : self.rewardedReq ?: @""});
        self.rewarded = nil;
        GameSend(@"game.ads", @{@"ready" : @NO});
        [self loadRewarded];
    } else if (ad == self.interstitial) {
        GameSend(@"game.interstitial", @{@"shown" : @YES});
        self.interstitial = nil;
        [self loadInterstitial];
    }
}

- (void)ad:(id<GADFullScreenPresentingAd>)ad didFailToPresentFullScreenContentWithError:(NSError *)error {
    if (ad == self.rewarded) {
        GameSend(@"game.rewarded", @{@"result" : @"unavailable", @"id" : self.rewardedReq ?: @""});
        self.rewarded = nil;
        GameSend(@"game.ads", @{@"ready" : @NO});
        [self loadRewarded];
    } else if (ad == self.interstitial) {
        GameSend(@"game.interstitial", @{@"shown" : @NO});
        self.interstitial = nil;
        [self loadInterstitial];
    }
}

@end
#endif

// ---------------------------------------------------------------- 云存档（iCloud 键值存储）
// 整份存档放一个键。没登录 iCloud 时只存在本机，登录以后系统自己传上去、拉下来。
// 新装后第一次读：键值存储可能还没从 iCloud 下下来，读到空时等系统的「第一次同步」通知，最多 GAME_CLOUD_FIRST_WAIT 秒，到了还没有就回空
static NSString *const GAME_CLOUD_KEY = @"save";
static const NSTimeInterval GAME_CLOUD_FIRST_WAIT = 8;
/** 键值存储一个键最多 1 MB、整个 App 最多 1 MB：留点余量，超了不写（存档实际几十 KB） */
static const NSUInteger GAME_CLOUD_MAX_BYTES = 900 * 1024;

@interface GameCloud : NSObject
/** 收到过 iCloud 推来的变化（包括第一次同步）：之后读到空就真是空 */
@property(nonatomic, assign) BOOL arrived;
/** 有一次读在等第一次同步 */
@property(nonatomic, assign) BOOL waiting;
@end

@implementation GameCloud

+ (instancetype)shared {
    static GameCloud *cloud;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ cloud = [[GameCloud alloc] init]; });
    return cloud;
}

- (instancetype)init {
    if ((self = [super init])) {
        NSUbiquitousKeyValueStore *store = NSUbiquitousKeyValueStore.defaultStore;
        [[NSNotificationCenter defaultCenter] addObserverForName:NSUbiquitousKeyValueStoreDidChangeExternallyNotification
                                                          object:store
                                                           queue:[NSOperationQueue mainQueue]
                                                      usingBlock:^(NSNotification *n) { [self changed:n]; }];
        [store synchronize];
    }
    return self;
}

- (void)changed:(NSNotification *)n {
    NSInteger reason = [n.userInfo[NSUbiquitousKeyValueStoreChangeReasonKey] integerValue];
    NSArray *keys = n.userInfo[NSUbiquitousKeyValueStoreChangedKeysKey];
    self.arrived = YES;
    if (self.waiting) {
        self.waiting = NO;
        [self reply];
        return;
    }
    // 别的设备改了（或者第一次同步下来了）：让脚本再比一次
    if (reason != NSUbiquitousKeyValueStoreQuotaViolationChange && [keys containsObject:GAME_CLOUD_KEY]) GameSend(@"game.cloudChange", @{});
}

- (void)load {
    NSUbiquitousKeyValueStore *store = NSUbiquitousKeyValueStore.defaultStore;
    [store synchronize];
    if ([store stringForKey:GAME_CLOUD_KEY].length > 0 || self.arrived) {
        [self reply];
        return;
    }
    if (self.waiting) return;
    self.waiting = YES;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(GAME_CLOUD_FIRST_WAIT * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        if (!self.waiting) return;
        self.waiting = NO;
        [self reply];
    });
}

- (void)reply {
    NSString *data = [NSUbiquitousKeyValueStore.defaultStore stringForKey:GAME_CLOUD_KEY] ?: @"";
    GameSend(@"game.cloudLoad", @{@"ok" : @YES, @"data" : data});
}

- (void)save:(NSString *)data {
    if (data.length == 0 || [data lengthOfBytesUsingEncoding:NSUTF8StringEncoding] > GAME_CLOUD_MAX_BYTES) {
        GameSend(@"game.cloudSave", @{@"ok" : @NO});
        return;
    }
    NSUbiquitousKeyValueStore *store = NSUbiquitousKeyValueStore.defaultStore;
    [store setString:data forKey:GAME_CLOUD_KEY];
    GameSend(@"game.cloudSave", @{@"ok" : @([store synchronize])});
}

@end

@implementation GameBridge

+ (void)launch {
#if GAME_FIREBASE
    // 包里没有 GoogleService-Info.plist 时 configure 会直接崩：没有就不开统计
    if ([FIRApp defaultApp] == nil && [[NSBundle mainBundle] pathForResource:@"GoogleService-Info" ofType:@"plist"] != nil) {
        [FIRApp configure];
    }
#endif
}

/** game.track {name, params}：参数只留字符串和数字（Analytics 只认这两种），true / false 记成 1 / 0 */
static void GameTrack(NSDictionary *ev) {
#if GAME_FIREBASE
    NSString *name = ev[@"name"];
    if (![name isKindOfClass:[NSString class]] || name.length == 0 || [FIRApp defaultApp] == nil) return;
    NSDictionary *raw = [ev[@"params"] isKindOfClass:[NSDictionary class]] ? ev[@"params"] : @{};
    NSMutableDictionary *params = [NSMutableDictionary dictionary];
    [raw enumerateKeysAndObjectsUsingBlock:^(id key, id value, BOOL *stop) {
        if (![key isKindOfClass:[NSString class]]) return;
        if ([value isKindOfClass:[NSNumber class]]) {
            BOOL isBool = CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID();
            params[key] = isBool ? @([value boolValue] ? 1 : 0) : value;
        } else if ([value isKindOfClass:[NSString class]]) {
            params[key] = value;
        }
    }];
    [FIRAnalytics logEventWithName:name parameters:params];
#endif
}

+ (void)setup {
    JsbBridgeWrapper *bridge = [JsbBridgeWrapper sharedInstance];

    [bridge addScriptEventListener:@"game.init"
                          listener:^(NSString *arg) {
#if GAME_ADMOB
                              NSDictionary *units = GameParse(arg)[@"ads"];
                              [[GameAds shared] startWithUnits:[units isKindOfClass:[NSDictionary class]] ? units : @{}];
#else
                              GameSend(@"game.ads", @{@"ready" : @NO, @"off" : @YES});
#endif
                          }];

    [bridge addScriptEventListener:@"game.rewarded"
                          listener:^(NSString *arg) {
                              id reqId = GameParse(arg)[@"id"];
                              NSString *req = [reqId isKindOfClass:[NSString class]] ? reqId : @"";
#if GAME_ADMOB
                              [[GameAds shared] showRewarded:req];
#else
                              GameSend(@"game.rewarded", @{@"result" : @"unavailable", @"id" : req});
#endif
                          }];

    [bridge addScriptEventListener:@"game.interstitial"
                          listener:^(NSString *arg) {
#if GAME_ADMOB
                              [[GameAds shared] showInterstitial];
#else
                              GameSend(@"game.interstitial", @{});
#endif
                          }];

    [bridge addScriptEventListener:@"game.banner"
                          listener:^(NSString *arg) {
#if GAME_ADMOB
                              [[GameAds shared] setBannerVisible:[GameParse(arg)[@"show"] boolValue]];
#endif
                          }];

    [bridge addScriptEventListener:@"game.privacy"
                          listener:^(NSString *arg) {
#if GAME_ADMOB
                              [[GameAds shared] openPrivacyOptions];
#else
                              GameSend(@"game.privacy", @{@"ok" : @NO});
#endif
                          }];

    [bridge addScriptEventListener:@"game.vibrate"
                          listener:^(NSString *arg) {
                              NSString *kind = GameParse(arg)[@"kind"];
                              UIImpactFeedbackStyle style = UIImpactFeedbackStyleMedium;
                              if ([kind isEqualToString:@"light"]) style = UIImpactFeedbackStyleLight;
                              if ([kind isEqualToString:@"heavy"]) style = UIImpactFeedbackStyleHeavy;
                              UIImpactFeedbackGenerator *gen = [[UIImpactFeedbackGenerator alloc] initWithStyle:style];
                              [gen impactOccurred];
                          }];

    [bridge addScriptEventListener:@"game.share"
                          listener:^(NSString *arg) {
                              NSString *text = GameParse(arg)[@"text"] ?: @"";
                              UIViewController *vc = GameRootViewController();
                              UIActivityViewController *share = [[UIActivityViewController alloc] initWithActivityItems:@[ text ]
                                                                                                  applicationActivities:nil];
                              share.popoverPresentationController.sourceView = vc.view;
                              share.completionWithItemsHandler = ^(UIActivityType type, BOOL completed, NSArray *items, NSError *error) {
                                  GameSend(@"game.share", @{@"ok" : @(completed)});
                              };
                              [vc presentViewController:share animated:YES completion:nil];
                          }];

    [bridge addScriptEventListener:@"game.track"
                          listener:^(NSString *arg) {
                              GameTrack(GameParse(arg));
                          }];

    [bridge addScriptEventListener:@"game.cloudLoad"
                          listener:^(NSString *arg) {
                              [[GameCloud shared] load];
                          }];

    [bridge addScriptEventListener:@"game.cloudSave"
                          listener:^(NSString *arg) {
                              id data = GameParse(arg)[@"data"];
                              [[GameCloud shared] save:[data isKindOfClass:[NSString class]] ? data : @""];
                          }];
}

@end
