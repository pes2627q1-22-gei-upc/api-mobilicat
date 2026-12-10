import { Test } from '@nestjs/testing';
import { GeocodingResultType } from './enums/geocoding-result-type.enum';
import { GeocodingService } from './geocoding.service';
import {
  GEOCODING_PROVIDER,
  type GeocodingResult,
} from './interfaces/geocoding-provider.interface';

const RESULT: GeocodingResult = {
  id: 'fake:1',
  type: GeocodingResultType.PLACE,
  name: 'la Sagrada Família',
  label: 'la Sagrada Família, Barcelona',
  municipality: 'Barcelona',
  postalCode: null,
  lon: 2.1743,
  lat: 41.4036,
};

describe('GeocodingService', () => {
  let service: GeocodingService;
  const provider = {
    attribution: '© Fake',
    autocomplete: jest.fn(),
    search: jest.fn(),
    reverse: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        GeocodingService,
        { provide: GEOCODING_PROVIDER, useValue: provider },
      ],
    }).compile();
    service = moduleRef.get(GeocodingService);
  });

  it('passes the text query to the provider and answers GeoJSON points', async () => {
    provider.autocomplete.mockResolvedValue([{ ...RESULT, distance: 120 }]);

    const response = await service.autocomplete({
      q: 'sagrada',
      lat: 41.39,
      lon: 2.17,
      limit: 5,
      types: [GeocodingResultType.PLACE],
    });

    expect(provider.autocomplete).toHaveBeenCalledWith({
      text: 'sagrada',
      focus: { lat: 41.39, lon: 2.17 },
      limit: 5,
      types: [GeocodingResultType.PLACE],
    });
    expect(response).toEqual({
      results: [
        {
          id: 'fake:1',
          type: GeocodingResultType.PLACE,
          name: 'la Sagrada Família',
          label: 'la Sagrada Família, Barcelona',
          municipality: 'Barcelona',
          postalCode: null,
          geom: { type: 'Point', coordinates: [2.1743, 41.4036] },
          distance: 120,
        },
      ],
      attribution: '© Fake',
    });
  });

  it('sends no focus without lat and lon, and no distance comes back', async () => {
    provider.search.mockResolvedValue([RESULT]);

    const response = await service.search({ q: 'sagrada', limit: 10 });

    expect(provider.search).toHaveBeenCalledWith({
      text: 'sagrada',
      limit: 10,
      types: undefined,
    });
    expect(response.results[0]).not.toHaveProperty('distance');
  });

  it('passes the point of a reverse query', async () => {
    provider.reverse.mockResolvedValue([]);

    await expect(
      service.reverse({ lat: 41.4036, lon: 2.1744, radius: 300, limit: 2 }),
    ).resolves.toEqual({ results: [], attribution: '© Fake' });
    expect(provider.reverse).toHaveBeenCalledWith({
      point: { lat: 41.4036, lon: 2.1744 },
      radius: 300,
      limit: 2,
      types: undefined,
    });
  });
});
