import { decodeJourneyId, encodeJourneyId } from './journey-id.helper';

describe('journey-id helper', () => {
  it('decodes what it encodes', () => {
    const journeyId = encodeJourneyId('7c1e0f2a', '2026-10-23');
    expect(decodeJourneyId(journeyId)).toEqual({
      tripId: '7c1e0f2a',
      serviceDate: '2026-10-23',
    });
  });

  it('returns null for a malformed id', () => {
    expect(decodeJourneyId('not-a-journey')).toBeNull();
  });
});
