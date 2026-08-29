import {
  AuthenticateUser,
  AuthenticationError,
} from '#modules/identity/public';

export function createTestAuthenticateUser(userId = 'test-user') {
  return new AuthenticateUser(
    {
      verify: (authorizationHeader) => {
        if (authorizationHeader !== 'Bearer test-token') {
          return Promise.reject(new AuthenticationError());
        }
        return Promise.resolve({
          provider: 'test',
          providerSubject: 'test-subject',
        });
      },
    },
    { resolve: () => Promise.resolve({ id: userId }) },
  );
}
