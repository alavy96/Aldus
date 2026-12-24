#import "AldusDuoHinge.h"
#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>
#import <objc/runtime.h>

#if __has_include(<UIKit/UIHingeInteraction.h>)
#import <UIKit/UIHingeInteraction.h>
#endif

#if __has_include(<UIKit/UIViewReservedRegion.h>)
#import <UIKit/UIViewReservedRegion.h>
#endif

#if __has_include(<UIKit/UIVerticalBarEdge.h>)
#import <UIKit/UIVerticalBarEdge.h>
#endif

#if __has_include(<UIKit/UIGlassEffect.h>)
#import <UIKit/UIGlassEffect.h>
#endif

static char kAldusDuoHingeInteractionKey;
static char kAldusDuoObserverViewKey;

static NSString *AldusHingeStatusString(NSInteger rawStatus) {
  switch (rawStatus) {
    case 1:
      return @"closed";
    case 2:
      return @"partiallyOpen";
    case 3:
      return @"fullyOpen";
    default:
      return @"unknown";
  }
}

static NSString *AldusVerticalBarEdgeString(NSInteger rawEdge) {
  switch (rawEdge) {
    case 1:
      return @"leading";
    case 2:
      return @"trailing";
    default:
      return @"unspecified";
  }
}

static NSDictionary *AldusRectDictionary(CGRect rect) {
  return @{
    @"x": @(rect.origin.x),
    @"y": @(rect.origin.y),
    @"width": @(rect.size.width),
    @"height": @(rect.size.height),
  };
}

typedef void (^AldusObserverUpdateBlock)(UIView *observerView);

/**
 * Passthrough view added to active UIWindows so UIKit automatically tracks
 * UIViewReservedRegion changes (division + occlusion) via -layoutSubviews
 * and verticalBarEdge changes via trait change registration.
 */
@interface AldusDuoObserverView : UIView
@property (nonatomic, copy) AldusObserverUpdateBlock onUpdate;
- (instancetype)initWithFrame:(CGRect)frame onUpdate:(AldusObserverUpdateBlock)onUpdate;
@end

@implementation AldusDuoObserverView

- (instancetype)initWithFrame:(CGRect)frame onUpdate:(AldusObserverUpdateBlock)onUpdate {
  if (self = [super initWithFrame:frame]) {
    _onUpdate = [onUpdate copy];
    self.userInteractionEnabled = NO;
    self.backgroundColor = [UIColor clearColor];
    self.opaque = NO;
    self.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
#if __has_include(<UIKit/UIVerticalBarEdge.h>)
    if (@available(iOS 27.1, *)) {
      __weak typeof(self) weakSelf = self;
      [self registerForTraitChanges:UITraitCollection.systemTraitsAffectingVerticalBarEdge
                        withHandler:^(__kindof id<UITraitEnvironment> traitEnvironment,
                                      UITraitCollection *previousCollection) {
                          __strong typeof(weakSelf) strongSelf = weakSelf;
                          if (strongSelf && strongSelf.onUpdate) {
                            strongSelf.onUpdate(strongSelf);
                          }
                        }];
    }
#endif
  }
  return self;
}

- (void)layoutSubviews {
  [super layoutSubviews];
  if (self.onUpdate) {
    self.onUpdate(self);
  }
}

@end

@implementation AldusDuoHinge {
  BOOL _hasListeners;
  BOOL _started;
  BOOL _isFoldableIPhone;
  NSInteger _hingeStatus;
  CGFloat _angle;
  CGRect _creaseRect;
  BOOL _hasCreaseRect;
  NSInteger _verticalBarEdge;
  NSArray<NSDictionary *> *_occlusionRegions;
}

RCT_EXPORT_MODULE(AldusDuoHinge);

+ (BOOL)requiresMainQueueSetup {
  return YES;
}

- (NSArray<NSString *> *)supportedEvents {
  return @[@"onHingeChange"];
}

- (instancetype)init {
  if (self = [super init]) {
    _hingeStatus = 0;
    _angle = 0;
    _creaseRect = CGRectZero;
    _hasCreaseRect = NO;
    _verticalBarEdge = 0;
    _occlusionRegions = @[];
    dispatch_async(dispatch_get_main_queue(), ^{
      [self attachToActiveWindows];
    });
  }
  return self;
}

- (void)dealloc {
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

- (void)startObserving {
  _hasListeners = YES;
  dispatch_async(dispatch_get_main_queue(), ^{
    [self attachToActiveWindows];
    [self emitState];
  });
}

- (void)stopObserving {
  _hasListeners = NO;
}

- (NSDictionary *)currentStatePayload {
  id crease = [NSNull null];
  if (_hasCreaseRect && !CGRectIsEmpty(_creaseRect)) {
    crease = AldusRectDictionary(_creaseRect);
  }
  return @{
    @"isFoldableIPhone": @(_isFoldableIPhone),
    @"hingeStatus": AldusHingeStatusString(_hingeStatus),
    @"angle": @(_angle),
    @"creaseRect": crease,
    @"verticalBarEdge": AldusVerticalBarEdgeString(_verticalBarEdge),
    @"occlusionRegions": _occlusionRegions ?: @[],
  };
}

- (void)emitState {
  if (!_hasListeners) return;
  [self sendEventWithName:@"onHingeChange" body:[self currentStatePayload]];
}

RCT_EXPORT_METHOD(getState:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [self attachToActiveWindows];
    resolve([self currentStatePayload]);
  });
}

RCT_EXPORT_METHOD(triggerHaptic:(NSString *)style) {
  dispatch_async(dispatch_get_main_queue(), ^{
    UIImpactFeedbackStyle impactStyle = UIImpactFeedbackStyleLight;
    if ([style isEqualToString:@"medium"]) {
      impactStyle = UIImpactFeedbackStyleMedium;
    } else if ([style isEqualToString:@"heavy"]) {
      impactStyle = UIImpactFeedbackStyleHeavy;
    }
    UIImpactFeedbackGenerator *generator =
        [[UIImpactFeedbackGenerator alloc] initWithStyle:impactStyle];
    [generator prepare];
    [generator impactOccurred];
  });
}

- (void)handleWindowOrSceneChange:(NSNotification *)notification {
  [self attachToActiveWindows];
}

- (void)enforceHiddenNavigationBarsInController:(UIViewController *)vc {
  if (!vc) return;
  if ([vc isKindOfClass:[UINavigationController class]]) {
    UINavigationController *nav = (UINavigationController *)vc;
    if (!nav.navigationBarHidden) {
      [nav setNavigationBarHidden:YES animated:NO];
    }
    if (!nav.navigationBar.hidden) {
      nav.navigationBar.hidden = YES;
    }
    nav.navigationBar.alpha = 0.0;
    nav.navigationBar.userInteractionEnabled = NO;
  }
  if (!vc.navigationItem.hidesBackButton) {
    vc.navigationItem.hidesBackButton = YES;
  }
  if (vc.navigationItem.title.length > 0) {
    vc.navigationItem.title = @"";
  }
  if (vc.title.length > 0) {
    vc.title = @"";
  }
  for (UIViewController *child in vc.childViewControllers) {
    [self enforceHiddenNavigationBarsInController:child];
  }
  if (vc.presentedViewController && vc.presentedViewController != vc) {
    [self enforceHiddenNavigationBarsInController:vc.presentedViewController];
  }
}

- (void)scheduleNavigationBarSuppressionForWindow:(UIWindow *)window {
  if (!window.rootViewController) return;
  [self enforceHiddenNavigationBarsInController:window.rootViewController];
  __weak UIWindow *weakWindow = window;
  __weak typeof(self) weakSelf = self;
  dispatch_async(dispatch_get_main_queue(), ^{
    UIWindow *strongWindow = weakWindow;
    __strong typeof(weakSelf) strongSelf = weakSelf;
    if (strongWindow && strongSelf && strongWindow.rootViewController) {
      [strongSelf enforceHiddenNavigationBarsInController:strongWindow.rootViewController];
    }
  });
}

- (BOOL)updateRegionsAndTraitsFromView:(UIView *)view {
  if (view.window) {
    [self scheduleNavigationBarSuppressionForWindow:view.window];
  }
  BOOL changed = NO;

#if __has_include(<UIKit/UIViewReservedRegion.h>)
  if (@available(iOS 27.1, *)) {
    // Querying reservedRegionsOfKind: from -layoutSubviews opts into UIKit automatic tracking.
    CGRect nextCrease = CGRectZero;
    BOOL nextHasCrease = NO;
    NSArray<UIViewReservedRegion *> *divisionRegions =
        [view reservedRegionsOfKind:[UIViewReservedRegionKind divisionRegionKind]];
    for (UIViewReservedRegion *region in divisionRegions) {
      if (region.isActive && !CGRectIsEmpty(region.frame)) {
        nextCrease = region.frame;
        nextHasCrease = YES;
        break;
      }
    }
    if (nextHasCrease != _hasCreaseRect || !CGRectEqualToRect(nextCrease, _creaseRect)) {
      _creaseRect = nextCrease;
      _hasCreaseRect = nextHasCrease;
      changed = YES;
    }

    NSMutableArray<NSDictionary *> *nextOcclusions = [NSMutableArray array];
    NSArray<UIViewReservedRegion *> *occlusionRegions =
        [view reservedRegionsOfKind:[UIViewReservedRegionKind occlusionRegionKind]];
    for (UIViewReservedRegion *region in occlusionRegions) {
      if (region.isActive && !CGRectIsEmpty(region.frame)) {
        [nextOcclusions addObject:AldusRectDictionary(region.frame)];
      }
    }
    if (![_occlusionRegions isEqualToArray:nextOcclusions]) {
      _occlusionRegions = [nextOcclusions copy];
      changed = YES;
    }
  }
#endif

#if __has_include(<UIKit/UIVerticalBarEdge.h>)
  if (@available(iOS 27.1, *)) {
    NSInteger nextEdge = (NSInteger)view.traitCollection.verticalBarEdge;
    if (nextEdge != _verticalBarEdge) {
      _verticalBarEdge = nextEdge;
      changed = YES;
    }
    if (nextEdge != 0 && !_isFoldableIPhone) {
      _isFoldableIPhone = YES;
      changed = YES;
    }
  }
#endif

  return changed;
}

- (void)attachToActiveWindows {
  if (UIDevice.currentDevice.userInterfaceIdiom != UIUserInterfaceIdiomPhone) {
    return;
  }
  if (!_started) {
    _started = YES;
    NSNotificationCenter *nc = [NSNotificationCenter defaultCenter];
    [nc addObserver:self
           selector:@selector(handleWindowOrSceneChange:)
               name:UIWindowDidBecomeKeyNotification
             object:nil];
    [nc addObserver:self
           selector:@selector(handleWindowOrSceneChange:)
               name:UISceneDidActivateNotification
             object:nil];
    [nc addObserver:self
           selector:@selector(handleWindowOrSceneChange:)
               name:UIDeviceOrientationDidChangeNotification
             object:nil];
  }
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) continue;
    UIWindowScene *windowScene = (UIWindowScene *)scene;
    if (![windowScene.session.role isEqualToString:UIWindowSceneSessionRoleApplication]) continue;
    for (UIWindow *window in windowScene.windows) {
      [self installObserverIfNeededInWindow:window];
#if __has_include(<UIKit/UIHingeInteraction.h>)
      if (@available(iOS 27.1, *)) {
        [self installHingeIfNeededInWindow:window];
      }
#endif
      if (!window.isHidden) {
        UIView *observer = objc_getAssociatedObject(window, &kAldusDuoObserverViewKey);
        UIView *targetView = observer ?: window;
        if ([self updateRegionsAndTraitsFromView:targetView]) {
          [self emitState];
        }
      }
    }
  }
}

- (void)installObserverIfNeededInWindow:(UIWindow *)window {
  if (objc_getAssociatedObject(window, &kAldusDuoObserverViewKey) != nil) {
    return;
  }
  __weak typeof(self) weakSelf = self;
  AldusDuoObserverView *observer =
      [[AldusDuoObserverView alloc] initWithFrame:window.bounds
                                         onUpdate:^(UIView *observerView) {
                                           __strong typeof(weakSelf) strongSelf = weakSelf;
                                           if (!strongSelf) return;
                                           UIWindow *hostWindow = observerView.window;
                                           if (!hostWindow || hostWindow.isHidden) return;
                                           if ([strongSelf updateRegionsAndTraitsFromView:observerView]) {
                                             [strongSelf emitState];
                                           }
                                         }];
  objc_setAssociatedObject(window,
                           &kAldusDuoObserverViewKey,
                           observer,
                           OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  [window addSubview:observer];
  [observer setNeedsLayout];
}

#if __has_include(<UIKit/UIHingeInteraction.h>)
- (void)installHingeIfNeededInWindow:(UIWindow *)window API_AVAILABLE(ios(27.1)) {
  if (objc_getAssociatedObject(window, &kAldusDuoHingeInteractionKey) != nil) {
    return;
  }
  __weak typeof(self) weakSelf = self;
  UIHingeInteraction *interaction =
      [[UIHingeInteraction alloc] initWithUpdateHandler:^(UIHingeInteraction *inter,
                                                          UIHingeInteractionUpdate *update) {
        __strong typeof(weakSelf) strongSelf = weakSelf;
        if (!strongSelf) return;
        UIWindow *attachedWindow =
            [inter.view isKindOfClass:[UIWindow class]] ? (UIWindow *)inter.view : nil;
        if (!attachedWindow || attachedWindow.windowScene == nil || attachedWindow.isHidden) {
          return;
        }
        UIHinge *hinge = update.hinge;
        BOOL changed = NO;

        if (!hinge) {
          if (strongSelf->_hingeStatus != 0 || strongSelf->_angle != 0) {
            strongSelf->_hingeStatus = 0;
            strongSelf->_angle = 0;
            changed = YES;
          }
        } else {
          if (!strongSelf->_isFoldableIPhone) {
            strongSelf->_isFoldableIPhone = YES;
            changed = YES;
          }
          NSInteger nextStatus = (NSInteger)hinge.status;
          if (strongSelf->_hingeStatus != nextStatus) {
            strongSelf->_hingeStatus = nextStatus;
            changed = YES;
          }
          CGFloat nextAngle = hinge.angle;
          if (fabs(strongSelf->_angle - nextAngle) > 0.05) {
            strongSelf->_angle = nextAngle;
            changed = YES;
          }
        }

        UIView *observer = objc_getAssociatedObject(attachedWindow, &kAldusDuoObserverViewKey);
        if ([strongSelf updateRegionsAndTraitsFromView:(observer ?: attachedWindow)]) {
          changed = YES;
        }
        if (changed) {
          [strongSelf emitState];
        }
      }];
  objc_setAssociatedObject(window,
                           &kAldusDuoHingeInteractionKey,
                           interaction,
                           OBJC_ASSOCIATION_RETAIN_NONATOMIC);
  [window addInteraction:interaction];
}
#endif

@end

/**
 * Native iOS 26/27 Liquid Glass container view for the iPhone Duo vertical sidebar dock.
 * Uses UIGlassEffect (regular, interactive) on iOS 26+ with graceful fallback to
 * UIBlurEffectStyleSystemChromeMaterial on earlier iOS versions.
 */
@interface AldusLiquidGlassContainerView : UIView
@property (nonatomic, assign) CGFloat cornerRadius;
@property (nonatomic, strong, nullable) UIColor *glassTintColor;
@end

@implementation AldusLiquidGlassContainerView {
  UIVisualEffectView *_effectView;
}

- (instancetype)initWithFrame:(CGRect)frame {
  if (self = [super initWithFrame:frame]) {
    _cornerRadius = 28.0;
    self.backgroundColor = [UIColor clearColor];
    self.clipsToBounds = YES;
    self.layer.cornerRadius = _cornerRadius;
    self.layer.cornerCurve = kCACornerCurveContinuous;

    _effectView = [[UIVisualEffectView alloc] initWithEffect:[self buildGlassEffect]];
    _effectView.frame = self.bounds;
    _effectView.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    _effectView.userInteractionEnabled = NO;
    _effectView.layer.zPosition = -1;
    [self insertSubview:_effectView atIndex:0];
  }
  return self;
}

- (UIVisualEffect *)buildGlassEffect {
#if __has_include(<UIKit/UIGlassEffect.h>)
  if (@available(iOS 26.0, *)) {
    UIGlassEffect *glass = [UIGlassEffect effectWithStyle:UIGlassEffectStyleRegular];
    glass.interactive = YES;
    if (_glassTintColor != nil) {
      glass.tintColor = _glassTintColor;
    }
    return glass;
  }
#endif
  return [UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemChromeMaterial];
}

- (void)setCornerRadius:(CGFloat)cornerRadius {
  _cornerRadius = cornerRadius;
  self.layer.cornerRadius = cornerRadius;
}

- (void)setGlassTintColor:(UIColor *)glassTintColor {
  _glassTintColor = glassTintColor;
  _effectView.effect = [self buildGlassEffect];
}

- (void)layoutSubviews {
  [super layoutSubviews];
  _effectView.frame = self.bounds;
}

@end

@interface AldusLiquidGlassViewManager : RCTViewManager
@end

@implementation AldusLiquidGlassViewManager

RCT_EXPORT_MODULE(AldusLiquidGlassView)

- (UIView *)view {
  return [[AldusLiquidGlassContainerView alloc] initWithFrame:CGRectZero];
}

RCT_EXPORT_VIEW_PROPERTY(cornerRadius, CGFloat)
RCT_EXPORT_VIEW_PROPERTY(glassTintColor, UIColor)

@end
