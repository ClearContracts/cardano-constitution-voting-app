import { expect, test } from 'vitest';

import {
  buildSignedVotePayload,
  buildVoteMessage,
  SIGNED_CHALLENGE_SEPARATOR,
  signedVoteMismatchMessage,
  signedVotePayloadMatches,
  type VoteMessageIdentity,
} from '@/lib/voteMessage';

const identity: VoteMessageIdentity = {
  stakeAddress: 'stake1u9exampleaddress',
  pollName: 'Article 1, section 2',
  pollId: '7',
  hashedText:
    '1dda86a28da3715e618a1605f81c7a3121ce767cdc9bd0d46beec0bef40e8125',
  link: 'https://www.intersectmbo.org/constitution/constitution.html?x=1,2',
  vote: 'yes',
};

const timestamp = '12/10/2026, 8:46:00 AM';
const challenge = 'ab10cd34ef567890';

function signedPayload(
  overrides: Partial<VoteMessageIdentity> = {},
  signedTimestamp = timestamp,
  signedChallenge = challenge,
): string {
  return buildSignedVotePayload(
    { ...identity, ...overrides },
    signedTimestamp,
    signedChallenge,
  );
}

test('builds the vote message the wallet signs, including poll id', () => {
  expect(buildVoteMessage(identity, timestamp)).toBe(
    `Wallet: ${identity.stakeAddress}, Poll: ${identity.pollName}, Poll ID: ${identity.pollId}, Hashed Constitution Text: ${identity.hashedText}, Link to Constitution Text: ${identity.link}, Vote: ${identity.vote}, Timestamp: ${timestamp}`,
  );
  expect(buildSignedVotePayload(identity, timestamp, challenge)).toBe(
    `${buildVoteMessage(identity, timestamp)}${SIGNED_CHALLENGE_SEPARATOR}${challenge}`,
  );
});

test('accepts a payload that matches the voter, poll, and vote', () => {
  expect(
    signedVotePayloadMatches(signedPayload(), identity, challenge),
  ).toEqual({ ok: true });
});

test('accepts yes, no, and abstain when each is the submitted vote', () => {
  for (const vote of ['yes', 'no', 'abstain']) {
    const expected = { ...identity, vote };
    expect(
      signedVotePayloadMatches(signedPayload({ vote }), expected, challenge),
    ).toEqual({ ok: true });
  }
});

test('rejects a signed vote that differs from the submitted vote', () => {
  expect(
    signedVotePayloadMatches(
      signedPayload({ vote: 'no' }),
      identity,
      challenge,
    ),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.vote });
});

test('rejects a signed poll id that differs from the submitted poll', () => {
  expect(
    signedVotePayloadMatches(
      signedPayload({ pollId: '8' }),
      identity,
      challenge,
    ),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.poll });
});

test('rejects a signed poll name, hash, or link that differs from the poll record', () => {
  expect(
    signedVotePayloadMatches(
      signedPayload({ pollName: 'Article 2' }),
      identity,
      challenge,
    ).ok,
  ).toBe(false);
  expect(
    signedVotePayloadMatches(
      signedPayload({ hashedText: 'different-hash' }),
      identity,
      challenge,
    ),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.poll });
  expect(
    signedVotePayloadMatches(
      signedPayload({ link: 'https://example.com/other' }),
      identity,
      challenge,
    ),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.poll });
});

test('rejects a signed wallet that differs from the signed-in voter', () => {
  expect(
    signedVotePayloadMatches(
      signedPayload({ stakeAddress: 'stake1u9someoneelse' }),
      identity,
      challenge,
    ),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.voter });
});

test('rejects a stake address that is only a prefix of the signed wallet', () => {
  const signed = signedPayload({
    stakeAddress: `${identity.stakeAddress}extra`,
  });
  expect(signedVotePayloadMatches(signed, identity, challenge)).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.voter,
  });
});

test('rejects a vote value that is only a prefix of the signed vote', () => {
  const signed = signedPayload({ vote: 'yes-please' });
  expect(signedVotePayloadMatches(signed, identity, challenge)).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.vote,
  });
});

test('rejects the previous message format that omitted poll id', () => {
  const legacy = `Wallet: ${identity.stakeAddress}, Poll: ${identity.pollName}, Hashed Constitution Text: ${identity.hashedText}, Link to Constitution Text: ${identity.link}, Vote: ${identity.vote}, Timestamp: ${timestamp}${SIGNED_CHALLENGE_SEPARATOR}${challenge}`;
  expect(signedVotePayloadMatches(legacy, identity, challenge)).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.malformed,
  });
});

test('rejects a challenge that differs from the signed payload', () => {
  expect(
    signedVotePayloadMatches(signedPayload(), identity, 'ff00aa11'),
  ).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.challenge,
  });
});

test('rejects a missing timestamp or challenge suffix', () => {
  const withoutTimestamp = `Wallet: ${identity.stakeAddress}, Poll: ${identity.pollName}, Poll ID: ${identity.pollId}, Hashed Constitution Text: ${identity.hashedText}, Link to Constitution Text: ${identity.link}, Vote: ${identity.vote}${SIGNED_CHALLENGE_SEPARATOR}${challenge}`;
  expect(
    signedVotePayloadMatches(withoutTimestamp, identity, challenge),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.malformed });

  const emptyTimestamp = buildSignedVotePayload(identity, '', challenge);
  expect(signedVotePayloadMatches(emptyTimestamp, identity, challenge)).toEqual(
    { ok: false, message: signedVoteMismatchMessage.malformed },
  );

  expect(
    signedVotePayloadMatches(
      buildVoteMessage(identity, timestamp),
      identity,
      challenge,
    ),
  ).toEqual({ ok: false, message: signedVoteMismatchMessage.malformed });
});

test('rejects a payload that mentions the vote but is not the signed format', () => {
  const noisy = `Please record Vote: ${identity.vote} for Poll ID: ${identity.pollId}`;
  expect(signedVotePayloadMatches(noisy, identity, challenge)).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.malformed,
  });
});

test('rejects an empty or non-hex challenge', () => {
  expect(signedVotePayloadMatches(signedPayload(), identity, '')).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.malformed,
  });
  expect(
    signedVotePayloadMatches(signedPayload(), identity, 'not hex'),
  ).toEqual({
    ok: false,
    message: signedVoteMismatchMessage.malformed,
  });
});

test('accepts a poll name that itself contains the poll id label', () => {
  const trickyName = 'Hello, Poll ID: 1';
  const expected = { ...identity, pollName: trickyName, pollId: '9' };
  expect(
    signedVotePayloadMatches(
      signedPayload({ pollName: trickyName, pollId: '9' }),
      expected,
      challenge,
    ),
  ).toEqual({ ok: true });
});
