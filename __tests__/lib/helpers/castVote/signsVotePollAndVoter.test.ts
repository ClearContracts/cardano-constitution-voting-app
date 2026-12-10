import axios from 'axios';
import { beforeEach, expect, test, vi } from 'vitest';

import { castVote } from '@/lib/helpers/castVote';
import { signMessage } from '@/lib/signMessage';
import {
  buildVoteMessage,
  SIGNED_CHALLENGE_SEPARATOR,
  signedVotePayloadMatches,
} from '@/lib/voteMessage';

vi.mock('@/lib/signMessage', () => ({
  signMessage: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    isAxiosError: (): boolean => false,
  },
}));

const identity = {
  stakeAddress: 'stake1u9exampleaddress',
  pollName: 'Article 1, section 2',
  pollId: '7',
  hashedText: 'abc123',
  link: 'https://example.com/constitution?x=1,2',
  vote: 'no',
};

const timestamp = '12/10/2026, 8:46:00 AM';
const challenge = 'aa11bb22cc33dd44';

beforeEach(() => {
  vi.spyOn(Date.prototype, 'toLocaleString').mockReturnValue(timestamp);
  vi.mocked(signMessage).mockImplementation(async (_walletName, message) => ({
    signature: {
      signedMessage: { signature: 'sig', key: 'key' },
      payload: `${message}${SIGNED_CHALLENGE_SEPARATOR}${challenge}`,
    },
    challenge: { succeeded: true, challenge },
  }));
  vi.mocked(axios.post).mockResolvedValue({
    status: 200,
    data: { message: 'Vote cast' },
  });
});

test('castVote signs the same voter, poll id, and vote the server checks', async () => {
  const result = await castVote(
    identity.pollName,
    identity.pollId,
    identity.hashedText,
    identity.link,
    identity.vote,
    identity.stakeAddress,
    'eternl',
  );

  expect(result).toEqual({ succeeded: true, message: 'Vote cast' });

  const message = buildVoteMessage(identity, timestamp);
  expect(signMessage).toHaveBeenCalledWith('eternl', message);

  const signature = await vi.mocked(signMessage).mock.results[0]?.value;
  expect(
    signedVotePayloadMatches(signature.signature.payload, identity, challenge),
  ).toEqual({ ok: true });

  expect(axios.post).toHaveBeenCalledWith(
    '/api/newPollVote',
    {
      pollId: identity.pollId,
      vote: identity.vote,
      signature: signature,
    },
    {
      headers: {
        'X-Custom-Header': 'intersect',
      },
    },
  );
});
