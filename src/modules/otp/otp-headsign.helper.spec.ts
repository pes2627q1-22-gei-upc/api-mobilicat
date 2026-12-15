import { headsignOf } from './otp-headsign.helper';

function call(headsign: string | null, tripHeadsign: string | null) {
  return { headsign, trip: { tripHeadsign } };
}

const toPuigcerda = {
  stops: [{ name: "L'Hospitalet de Llobregat" }, { name: 'Puigcerdà' }],
};

describe('headsignOf', () => {
  it('prefers the stop headsign, then the trip headsign', () => {
    expect(headsignOf(call('Vic', 'Ripoll'), toPuigcerda)).toBe('Vic');
    expect(headsignOf(call(null, 'Ripoll'), toPuigcerda)).toBe('Ripoll');
  });

  it('falls back to the last stop of the pattern', () => {
    expect(headsignOf(call(null, null), toPuigcerda)).toBe('Puigcerdà');
    expect(headsignOf(call(' ', ''), toPuigcerda)).toBe('Puigcerdà');
  });

  it('is null without any of them', () => {
    expect(headsignOf(call(null, null), {})).toBeNull();
    expect(headsignOf(call(null, null), { stops: [] })).toBeNull();
  });
});
