import { fromOtpId, toOtpId } from './otp-id.helper';

describe('otp-id helper', () => {
  it('joins the feedId and the GTFS id', () => {
    expect(toOtpId('fgc', 'PR1')).toBe('fgc:PR1');
  });

  it('splits at the first colon only', () => {
    expect(fromOtpId('fgc:6c4b|6f2d:1')).toEqual({
      feedId: 'fgc',
      sourceId: '6c4b|6f2d:1',
    });
  });

  it('returns null without a feedId', () => {
    expect(fromOtpId('PR1')).toBeNull();
    expect(fromOtpId(':PR1')).toBeNull();
  });
});
