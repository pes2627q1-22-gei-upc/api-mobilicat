import { parseServiceAccount } from './firebase-service-account';

const encode = (value: string) => Buffer.from(value).toString('base64');

describe('parseServiceAccount', () => {
  it('reads the key file', () => {
    expect(
      parseServiceAccount(
        encode(
          JSON.stringify({
            type: 'service_account',
            project_id: 'demo',
            client_email: 'push@demo.iam.gserviceaccount.com',
            private_key: 'the key',
          }),
        ),
      ),
    ).toEqual({
      projectId: 'demo',
      clientEmail: 'push@demo.iam.gserviceaccount.com',
      privateKey: 'the key',
    });
  });

  it.each([
    ['not base64 of JSON', 'hello'],
    ['JSON null', encode('null')],
    ['another JSON file', encode('{"project_id":"demo"}')],
  ])('rejects %s', (_, value) => {
    expect(() => parseServiceAccount(value)).toThrow(
      'Not a Firebase service account key in base64',
    );
  });
});
