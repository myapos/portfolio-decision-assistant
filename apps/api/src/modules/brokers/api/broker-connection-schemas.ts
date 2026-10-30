import { Type } from '@sinclair/typebox';

export const brokerConnectionStatusResponseSchema = Type.Object(
  {
    provider: Type.Literal('ibkr'),
    state: Type.Union([
      Type.Literal('ready'),
      Type.Literal('authentication-required'),
      Type.Literal('reauthentication-required'),
      Type.Literal('session-disconnected'),
      Type.Literal('session-conflict'),
      Type.Literal('unavailable'),
    ]),
    checkedAt: Type.String({ format: 'date-time' }),
  },
  { $id: 'BrokerConnectionStatusResponse', additionalProperties: false },
);

export const ibkrFlexCredentialStatusResponseSchema = Type.Object(
  { registered: Type.Boolean() },
  { $id: 'IbkrFlexCredentialStatusResponse', additionalProperties: false },
);

export const disconnectIbkrFlexCredentialResponseSchema = Type.Object(
  {
    disconnected: Type.Boolean(),
    providerRevocationRequired: Type.Literal(true),
  },
  { $id: 'DisconnectIbkrFlexCredentialResponse', additionalProperties: false },
);
