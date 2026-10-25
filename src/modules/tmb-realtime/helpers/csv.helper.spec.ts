import { forEachCsvRow, splitCsvLine } from './csv.helper';

describe('csv helper', () => {
  it('splits plain and quoted fields', () => {
    expect(splitCsvLine('1.111,111,"Hospital de Bellvitge",41.3')).toEqual([
      '1.111',
      '111',
      'Hospital de Bellvitge',
      '41.3',
    ]);
    expect(splitCsvLine('a,"b, ""c""",')).toEqual(['a', 'b, "c"', '']);
  });

  it('reads rows by column name, skipping the BOM and empty lines', () => {
    const rows: string[][] = [];
    forEachCsvRow('﻿stop_id,stop_code\r\n1.137,137\r\n\r\n', (get) =>
      rows.push([get('stop_id'), get('stop_code'), get('missing')]),
    );
    expect(rows).toEqual([['1.137', '137', '']]);
  });
});
