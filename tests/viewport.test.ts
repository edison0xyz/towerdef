import assert from 'node:assert/strict';
import test from 'node:test';
import { computeViewportLayout } from '../src/ui/viewport.ts';

test('iPhone SE, 15/16 Pro, and 16 Pro Max landscape viewports compute compact mobile HUD & Home Indicator clearance', () => {
  // iPhone SE (3rd gen) landscape
  const se = computeViewportLayout({
    visualWidth: 667,
    visualHeight: 375,
    safeTop: 0,
    safeRight: 0,
    safeBottom: 0,
    safeLeft: 0,
    coarsePointer: true,
    horizontalSegments: 1,
    verticalSegments: 1,
    devicePixelRatio: 2,
  });
  assert.equal(se.isTouch, true);
  assert.equal(se.isCompactMobile, true);
  assert.equal(se.isSmallPhone, true);
  assert.equal(se.shouldPromptRotate, false);
  assert.equal(se.recommendedDpr, 1.75);

  // iPhone 15 / 16 Pro landscape with Dynamic Island (59px) & Home Indicator (21px)
  const ip15Pro = computeViewportLayout({
    visualWidth: 852,
    visualHeight: 393,
    safeTop: 0,
    safeRight: 59,
    safeBottom: 21,
    safeLeft: 59,
    coarsePointer: true,
    horizontalSegments: 1,
    verticalSegments: 1,
    devicePixelRatio: 3,
  });
  assert.equal(ip15Pro.isCompactMobile, true);
  assert.equal(ip15Pro.shouldPromptRotate, false);
  assert.ok(ip15Pro.safeBottomGame >= 38 && ip15Pro.safeBottomGame <= 56, `Expected bottom safe lift >=38, got ${ip15Pro.safeBottomGame}`);
  assert.equal(ip15Pro.recommendedDpr, 1.75);

  // iPhone 16 Pro Max landscape
  const ip16Max = computeViewportLayout({
    visualWidth: 956,
    visualHeight: 440,
    safeTop: 0,
    safeRight: 62,
    safeBottom: 21,
    safeLeft: 62,
    coarsePointer: true,
    horizontalSegments: 1,
    verticalSegments: 1,
    devicePixelRatio: 3,
  });
  assert.equal(ip16Max.isCompactMobile, true);
  assert.equal(ip16Max.shouldPromptRotate, false);
  assert.ok(ip16Max.safeBottomGame >= 34 && ip16Max.safeBottomGame <= 56);
});

test('iPhone portrait triggers rotate-to-landscape prompt while Duo / foldable dual-screen layouts adapt without false prompts', () => {
  // iPhone 15 Pro portrait
  const portrait = computeViewportLayout({
    visualWidth: 393,
    visualHeight: 852,
    safeTop: 59,
    safeRight: 0,
    safeBottom: 34,
    safeLeft: 0,
    coarsePointer: true,
    horizontalSegments: 1,
    verticalSegments: 1,
    devicePixelRatio: 3,
  });
  assert.equal(portrait.isPortrait, true);
  assert.equal(portrait.shouldPromptRotate, true);

  // Surface Duo / Foldable spanned book mode (vertical hinge: 540 + 34 + 540 x 720)
  const duoVertical = computeViewportLayout({
    visualWidth: 1114,
    visualHeight: 720,
    safeTop: 0,
    safeRight: 0,
    safeBottom: 0,
    safeLeft: 0,
    coarsePointer: true,
    horizontalSegments: 2,
    verticalSegments: 1,
    devicePixelRatio: 2.5,
  });
  assert.equal(duoVertical.isDualScreen, true);
  assert.equal(duoVertical.hingeOrientation, 'vertical');
  assert.equal(duoVertical.shouldPromptRotate, false);

  // Surface Duo / Foldable double-landscape (horizontal hinge: top 720x540 + bottom 720x540)
  const duoHorizontal = computeViewportLayout({
    visualWidth: 720,
    visualHeight: 1114,
    safeTop: 0,
    safeRight: 0,
    safeBottom: 0,
    safeLeft: 0,
    coarsePointer: true,
    horizontalSegments: 1,
    verticalSegments: 2,
    devicePixelRatio: 2.5,
  });
  assert.equal(duoHorizontal.isDualScreen, true);
  assert.equal(duoHorizontal.hingeOrientation, 'horizontal');
  assert.equal(duoHorizontal.shouldPromptRotate, false, 'Horizontal-hinge dual-screen should NOT block top landscape pane');
  assert.equal(duoHorizontal.safeBottomGame, 0);

  // Surface Duo single-screen landscape (4:3 720x540)
  const duoSingle = computeViewportLayout({
    visualWidth: 720,
    visualHeight: 540,
    safeTop: 0,
    safeRight: 0,
    safeBottom: 0,
    safeLeft: 0,
    coarsePointer: true,
    horizontalSegments: 1,
    verticalSegments: 1,
    devicePixelRatio: 2.5,
  });
  assert.equal(duoSingle.isCompactMobile, true);
  assert.equal(duoSingle.shouldPromptRotate, false);
});

test('Desktop viewport keeps standard non-compact HUD and up to 2x Retina DPR', () => {
  const desktop = computeViewportLayout({
    visualWidth: 1440,
    visualHeight: 900,
    safeTop: 0,
    safeRight: 0,
    safeBottom: 0,
    safeLeft: 0,
    coarsePointer: false,
    horizontalSegments: 1,
    verticalSegments: 1,
    devicePixelRatio: 2,
  });
  assert.equal(desktop.isTouch, false);
  assert.equal(desktop.isCompactMobile, false);
  assert.equal(desktop.shouldPromptRotate, false);
  assert.equal(desktop.safeBottomGame, 0);
  assert.equal(desktop.recommendedDpr, 2);
});
