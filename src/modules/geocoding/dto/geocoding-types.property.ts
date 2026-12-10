import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayUnique, IsEnum, IsOptional } from 'class-validator';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { toList } from '../../../common/validation/to-list';
import {
  GEOCODING_RESULT_TYPE_DESCRIPTIONS,
  GeocodingResultType,
} from '../enums/geocoding-result-type.enum';

/** Optional `types` filter, shared by every /geocoding query. */
export const GeocodingTypesProperty = (): PropertyDecorator =>
  applyDecorators(
    ApiPropertyOptional({
      enum: GeocodingResultType,
      enumName: 'GeocodingResultType',
      isArray: true,
      example: 'ADDRESS,STREET',
      description: describeEnum(
        'Only results of these types, as a comma separated list ' +
          '(`types=ADDRESS,STREET`) or repeating the parameter. Every type ' +
          'when it is missing or empty. 400 for an unknown or repeated value.',
        GEOCODING_RESULT_TYPE_DESCRIPTIONS,
      ),
    }),
    Transform(toList),
    IsOptional(),
    ArrayUnique({ message: 'types must not repeat a value' }),
    IsEnum(GeocodingResultType, { each: true }),
  );
