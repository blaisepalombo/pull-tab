import { size, space, stroke } from '../theme';
import { FRAME_APP_ON_THIS_PAGE, shouldFrameApp } from './frameApp';

const wide = size.webPreview.minWindowWidth;

describe('shouldFrameApp', () => {
  it('frames the app on a computer-sized window with a mouse', () => {
    expect(shouldFrameApp({ isTopWindow: true, width: wide, finePointer: true })).toBe(true);
  });

  it('runs the app itself inside the frame, so the frame never nests', () => {
    expect(shouldFrameApp({ isTopWindow: false, width: wide, finePointer: true })).toBe(false);
  });

  it('runs the app itself on phones and narrow windows', () => {
    expect(shouldFrameApp({ isTopWindow: true, width: wide, finePointer: false })).toBe(false);
    expect(shouldFrameApp({ isTopWindow: true, width: wide - 1, finePointer: true })).toBe(false);
  });

  it('fits the whole framed page, padding included, in the smallest framed window', () => {
    const { phone, sideWidth } = size.webPreview;
    const page = phone.width + 2 * stroke.rule + space.xxl + sideWidth + 2 * space.xl;
    expect(page).toBeLessThanOrEqual(wide);
  });
});

describe('native builds', () => {
  it('never frame the app (tests run as iOS)', () => {
    expect(FRAME_APP_ON_THIS_PAGE).toBe(false);
  });
});
