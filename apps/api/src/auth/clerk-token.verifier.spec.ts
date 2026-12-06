import { verifyToken } from '@clerk/backend';
import type { ApiConfig } from '../config/api-config';
import { ClerkSessionTokenVerifier } from './clerk-token.verifier';

jest.mock('@clerk/backend', () => ({ verifyToken: jest.fn() }));
const verifyTokenMock = verifyToken as jest.MockedFunction<typeof verifyToken>;

const verifier = new ClerkSessionTokenVerifier({
  clerkSecretKey: 'sk_test', authorizedParties: ['http://localhost:3000'],
} as ApiConfig);

describe('ClerkSessionTokenVerifier', () => {
  afterEach(() => verifyTokenMock.mockReset());

  it('lee la organización de tokens v2 (o.id) y v1 (org_id)', async () => {
    verifyTokenMock.mockResolvedValueOnce({ data: { sub: 'user_1', v: 2, o: { id: 'org_a' } } } as never);
    await expect(verifier.verify('t')).resolves.toEqual({ clerkUserId: 'user_1', orgId: 'org_a' });

    verifyTokenMock.mockResolvedValueOnce({ data: { sub: 'user_1', org_id: 'org_b' } } as never);
    await expect(verifier.verify('t')).resolves.toEqual({ clerkUserId: 'user_1', orgId: 'org_b' });
  });

  it('devuelve null si Clerk reporta error o lanza (JWT malformado)', async () => {
    verifyTokenMock.mockResolvedValueOnce({ errors: [new Error('expired')] } as never);
    await expect(verifier.verify('t')).resolves.toBeNull();

    verifyTokenMock.mockRejectedValueOnce(new Error('Invalid JWT form'));
    await expect(verifier.verify('not-a-jwt')).resolves.toBeNull();
  });
});
