#import "AldusDuoHinge.h"
#import <UIKit/UIKit.h>
#import <objc/runtime.h>

#if __has_include(<UIKit/UIHingeInteraction.h>)
#import <UIKit/UIHingeInteraction.h>
#endif

#if __has_include(<UIKit/UIViewReservedRegion.h>)
#import <UIKit/UIViewReservedRegion.h>
#endif

static char kAldusDuoHingeInteractionKey;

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

@implementation AldusDuoHinge {
  BOOL _hasListeners;
  BOOL _started;
  BOOL _isFoldableIPhone;
  NSInteger _hingeStatus;
  CGFloat _angle;
  CGRect _creaseRect;
  BOOL _hasCreaseRect;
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
    crease = @{
      @"x": @(_creaseRect.origin.x),
      @"y": @(_creaseRect.origin.y),
      @"width": @(_creaseRect.size.width),
      @"height": @(_creaseRect.size.height),
    };
  }
  return @{
    @"isFoldableIPhone": @(_isFoldableIPhone),
    @"hingeStatus": AldusHingeStatusString(_hingeStatus),
    @"angle": @(_angle),
    @"creaseRect": crease,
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

- (void)handleWindowOrSceneChange:(NSNotification *)notification {
  [self attachToActiveWindows];
}

- (void)updateCreaseRectFromWindow:(UIWindow *)window {
#if __has_include(<UIKit/UIViewReservedRegion.h>)
  if (@available(iOS 27.1, *)) {
    NSArray<UIViewReservedRegion *> *regions =
        [window reservedRegionsOfKind:[UIViewReservedRegionKind divisionRegionKind]];
    for (UIViewReservedRegion *region in regions) {
      if (region.isActive && !CGRectIsEmpty(region.frame)) {
        _creaseRect = region.frame;
        _hasCreaseRect = YES;
        return;
      }
    }
    _creaseRect = CGRectZero;
    _hasCreaseRect = NO;
  }
#endif
}

- (void)attachToActiveWindows {
#if __has_include(<UIKit/UIHingeInteraction.h>)
  if (@available(iOS 27.1, *)) {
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
        [self installIfNeededInWindow:window];
        if (!window.isHidden) {
          CGRect prevCrease = _creaseRect;
          BOOL prevHasCrease = _hasCreaseRect;
          [self updateCreaseRectFromWindow:window];
          if (prevHasCrease != _hasCreaseRect || !CGRectEqualToRect(prevCrease, _creaseRect)) {
            [self emitState];
          }
        }
      }
    }
  }
#endif
}

#if __has_include(<UIKit/UIHingeInteraction.h>)
- (void)installIfNeededInWindow:(UIWindow *)window API_AVAILABLE(ios(27.1)) {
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
        if (!hinge) return;

        BOOL changed = NO;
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
        CGRect prevCrease = strongSelf->_creaseRect;
        BOOL prevHasCrease = strongSelf->_hasCreaseRect;
        [strongSelf updateCreaseRectFromWindow:attachedWindow];
        if (prevHasCrease != strongSelf->_hasCreaseRect ||
            !CGRectEqualToRect(prevCrease, strongSelf->_creaseRect)) {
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
