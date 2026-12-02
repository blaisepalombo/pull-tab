import { size } from '../theme';
import { shouldFrameApp } from './frameApp';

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

  it('fits the phone frame and the side column in the smallest framed window', () => {
    const { phone, sideWidth } = size.webPreview;
    expect(phone.width + sideWidth).toBeLessThan(wide);
  });
});
