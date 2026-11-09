import { decodeJourneyId, encodeJourneyId } from './journey-id.helper';

describe('journey-id helper', () => {
  it('decodes what it encodes', () => {
    const journeyId = encodeJourneyId('2.47.55.3387271.3083', '2026-10-23');
    expect(decodeJourneyId(journeyId)).toEqual({
      tripSourceId: '2.47.55.3387271.3083',
      serviceDate: '2026-10-23',
    });
  });

  it('keeps a | inside the trip_id', () => {
    const journeyId = encodeJourneyId('6c4bdae3|622dc5e2', '2026-10-23');
    expect(decodeJourneyId(journeyId)).toEqual({
      tripSourceId: '6c4bdae3|622dc5e2',
      serviceDate: '2026-10-23',
    });
  });

  it('returns null for a malformed id', () => {
    expect(decodeJourneyId('not-a-journey')).toBeNull();
    const withoutTrip = Buffer.from('|2026-10-23').toString('base64url');
    expect(decodeJourneyId(withoutTrip)).toBeNull();
    const withoutDate = Buffer.from('2.47.55|').toString('base64url');
    expect(decodeJourneyId(withoutDate)).toBeNull();
  });
});
