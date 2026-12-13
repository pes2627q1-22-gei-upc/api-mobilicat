import { validateQuery } from '../../../common/validation/validate-query.testing';
import { CreateArrivalReportDto } from './create-arrival-report.dto';

// validateQuery runs the global ValidationPipe; a JSON body goes through the
// same pipe, with booleans already parsed
const validate = (body: Record<string, unknown>) =>
  validateQuery(CreateArrivalReportDto, body as Record<string, string>);

describe('CreateArrivalReportDto', () => {
  const body = {
    stopId: '5f0c6f4e-8a51-4a5e-9c34-0b8f2e6f7a11',
    routeId: '8d2b1c3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  };

  it.each([undefined, null, true, false])(
    'accepts directionId %p',
    async (directionId) => {
      const { errors } = await validate({ ...body, directionId });
      expect(errors).toBeUndefined();
    },
  );

  it('rejects a directionId that is not a boolean', async () => {
    const { errors } = await validate({ ...body, directionId: 'yes' });
    expect(errors).toEqual(
      expect.arrayContaining([expect.stringContaining('directionId')]),
    );
  });
});
