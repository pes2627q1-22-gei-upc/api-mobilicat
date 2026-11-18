import { validateQuery } from '../validation/validate-query.testing';
import { SEARCH_DEFAULT_LIMIT, SearchQueryDto } from './search-query.dto';

describe('SearchQueryDto', () => {
  it('cleans q and applies the default limit', async () => {
    const { value } = await validateQuery(SearchQueryDto, {
      q: '  Sagrada\tFamília \n',
    });
    expect(value).toEqual({
      q: 'Sagrada Família',
      limit: SEARCH_DEFAULT_LIMIT,
    });
  });

  it('keeps % and quotes as text: escaping is done when querying', async () => {
    const { value } = await validateQuery(SearchQueryDto, { q: "100% d'or" });
    expect(value?.q).toBe("100% d'or");
  });

  it('requires q', async () => {
    const { errors } = await validateQuery(SearchQueryDto, {});
    expect(errors).toContain('q must be longer than or equal to 3 characters');
  });

  it('checks the length after trimming', async () => {
    const { errors } = await validateQuery(SearchQueryDto, { q: '  ab  ' });
    expect(errors).toEqual(['q must be longer than or equal to 3 characters']);
  });

  it('rejects a q longer than 100 characters', async () => {
    const { errors } = await validateQuery(SearchQueryDto, {
      q: 'a'.repeat(101),
    });
    expect(errors).toEqual([
      'q must be shorter than or equal to 100 characters',
    ]);
  });

  it.each(['0', '21', '2.5', 'abc'])('rejects limit=%s', async (limit) => {
    const { errors } = await validateQuery(SearchQueryDto, {
      q: 'Sants',
      limit,
    });
    expect(errors?.every((message) => message.startsWith('limit'))).toBe(true);
  });

  it('accepts limit between 1 and 20', async () => {
    const { value } = await validateQuery(SearchQueryDto, {
      q: 'Sants',
      limit: '20',
    });
    expect(value?.limit).toBe(20);
  });
});
