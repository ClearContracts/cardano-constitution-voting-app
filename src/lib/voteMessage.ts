/**
 * Wallet-signed vote payload shared by the client and the vote API.
 *
 * castVote builds the message with buildVoteMessage. signMessage appends
 * SIGNED_CHALLENGE_SEPARATOR plus the server challenge before the wallet
 * signs. newPollVote checks that verified payload against the vote it is
 * about to store.
 *
 * Fields are matched from trusted values (session, poll row, submitted
 * vote, issued challenge) rather than by splitting on commas, because poll
 * names, links, and toLocaleString timestamps can contain commas.
 */

export const SIGNED_CHALLENGE_SEPARATOR = ', Challenge: ';

export const signedVoteMismatchMessage = {
  voter: 'Signed message voter does not match the signed-in wallet.',
  poll: 'Signed message does not match the submitted poll.',
  vote: 'Signed message vote does not match the submitted vote.',
  challenge: 'Signed message challenge does not match.',
  malformed: 'Signed message is not a valid vote payload.',
} as const;

export type SignedVoteMismatch = keyof typeof signedVoteMismatchMessage;

export type VoteMessageIdentity = {
  stakeAddress: string;
  pollName: string;
  pollId: string;
  hashedText: string;
  link: string;
  vote: string;
};

type IdentityField = {
  label: string;
  key: keyof VoteMessageIdentity;
  mismatch: Exclude<SignedVoteMismatch, 'challenge' | 'malformed'>;
};

const IDENTITY_FIELDS: IdentityField[] = [
  { label: 'Wallet', key: 'stakeAddress', mismatch: 'voter' },
  { label: 'Poll', key: 'pollName', mismatch: 'poll' },
  { label: 'Poll ID', key: 'pollId', mismatch: 'poll' },
  {
    label: 'Hashed Constitution Text',
    key: 'hashedText',
    mismatch: 'poll',
  },
  { label: 'Link to Constitution Text', key: 'link', mismatch: 'poll' },
  { label: 'Vote', key: 'vote', mismatch: 'vote' },
];

export type SignedVoteCheck =
  | { ok: true }
  | {
      ok: false;
      message: (typeof signedVoteMismatchMessage)[SignedVoteMismatch];
    };

/**
 * Message passed to signMessage, before the challenge suffix.
 */
export function buildVoteMessage(
  identity: VoteMessageIdentity,
  timestamp: string,
): string {
  const fields = IDENTITY_FIELDS.map(
    (field) => `${field.label}: ${identity[field.key]}`,
  );
  return [...fields, `Timestamp: ${timestamp}`].join(', ');
}

/**
 * Full string the wallet signs: vote message plus the challenge signMessage appends.
 */
export function buildSignedVotePayload(
  identity: VoteMessageIdentity,
  timestamp: string,
  challenge: string,
): string {
  return `${buildVoteMessage(identity, timestamp)}${SIGNED_CHALLENGE_SEPARATOR}${challenge}`;
}

/**
 * Confirm a signature-verified payload encodes this voter, poll, and vote.
 * The timestamp is not an identity field; it only has to be present.
 */
export function signedVotePayloadMatches(
  payload: unknown,
  identity: VoteMessageIdentity,
  challenge: unknown,
): SignedVoteCheck {
  if (typeof payload !== 'string' || typeof challenge !== 'string') {
    return mismatch('malformed');
  }
  // Challenges are hex from secureRandom. Reject anything else so a comma
  // inside the challenge cannot shift the timestamp/challenge boundary.
  if (!/^[0-9a-f]+$/i.test(challenge)) {
    return mismatch('malformed');
  }

  for (const field of IDENTITY_FIELDS) {
    const value = identity[field.key];
    if (typeof value !== 'string' || value.length === 0) {
      return mismatch('malformed');
    }
  }

  let rest = payload;
  for (let index = 0; index < IDENTITY_FIELDS.length; index++) {
    const field = IDENTITY_FIELDS[index];
    const nextLabel =
      index + 1 < IDENTITY_FIELDS.length
        ? IDENTITY_FIELDS[index + 1].label
        : 'Timestamp';
    const consumed = consumeField(
      rest,
      field.label,
      identity[field.key],
      nextLabel,
    );
    if (!consumed.ok) {
      return mismatch(
        consumed.kind === 'malformed' ? 'malformed' : field.mismatch,
      );
    }
    rest = consumed.rest;
  }

  const timestampHeader = 'Timestamp: ';
  if (!rest.startsWith(timestampHeader)) {
    return mismatch('malformed');
  }

  const afterTimestamp = rest.slice(timestampHeader.length);
  const markerAt = afterTimestamp.lastIndexOf(SIGNED_CHALLENGE_SEPARATOR);
  if (markerAt <= 0) {
    return mismatch('malformed');
  }

  const timestamp = afterTimestamp.slice(0, markerAt);
  const signedChallenge = afterTimestamp.slice(
    markerAt + SIGNED_CHALLENGE_SEPARATOR.length,
  );
  if (timestamp.length === 0) {
    return mismatch('malformed');
  }
  if (signedChallenge !== challenge) {
    return mismatch('challenge');
  }

  return { ok: true };
}

function mismatch(kind: SignedVoteMismatch): SignedVoteCheck {
  return { ok: false, message: signedVoteMismatchMessage[kind] };
}

/**
 * Read one "Label: value" field. The value must be followed immediately by
 * the next field label, so a shorter value cannot prefix-match a longer one.
 */
function consumeField(
  rest: string,
  label: string,
  value: string,
  nextLabel: string,
): { ok: true; rest: string } | { ok: false; kind: 'malformed' | 'mismatch' } {
  const header = `${label}: `;
  if (!rest.startsWith(header)) {
    return { ok: false, kind: 'malformed' };
  }

  const afterHeader = rest.slice(header.length);
  const boundary = `, ${nextLabel}: `;
  if (!afterHeader.startsWith(value)) {
    return { ok: false, kind: 'mismatch' };
  }

  const afterValue = afterHeader.slice(value.length);
  if (afterValue.startsWith(boundary)) {
    return { ok: true, rest: afterValue.slice(2) };
  }
  // The value itself continues (for example "yes" vs "yes-please").
  // A comma means the value ended and the following field is not the one
  // this message format requires.
  if (afterValue.startsWith(', ')) {
    return { ok: false, kind: 'malformed' };
  }
  return { ok: false, kind: 'mismatch' };
}
