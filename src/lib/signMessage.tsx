import { connectWallet as connectWalletClarity } from '@claritydao/clarity-backend';

import { getChallenge } from '@/lib/helpers/getChallenge';
import { SIGNED_CHALLENGE_SEPARATOR } from '@/lib/voteMessage';

/**
 * Signs a message with a wallet.
 * Connects to the wallet via Clarity Backend, generates a challenge,
 * and signs the message with the wallet. Verified later with verifyWallet.
 * @param walletName - Name of the wallet to connect (ex: eternl, nami, etc)
 * @param message - Message to sign
 * @returns signature - Signature & key returned, initial payload
 * @returns challenge - Boolean Succeeded, challenge returned
 * @returns ok false with a message when signing cannot start or the wallet does not return a signature
 */
export async function signMessage(
  walletName: string,
  message: string,
): Promise<
  | {
      ok: true;
      signature: {
        signedMessage: {
          signature: string;
          key: string;
        };
        payload: string;
      };
      challenge: {
        succeeded: boolean;
        challenge: string | null;
      };
    }
  | { ok: false; message: string }
> {
  const wallet = await connectWalletClarity(walletName);
  // @ts-expect-error getRewardAddresses is actually a proper function
  const stakeAddressHex = (await wallet.getRewardAddresses())[0];

  const challenge = await getChallenge();
  if (!challenge.succeeded || !challenge.challenge) {
    return {
      ok: false,
      message:
        challenge.message ??
        'Could not prepare the vote. Please wait a moment and try again.',
    };
  }

  const messageWithChallenge = `${message}${SIGNED_CHALLENGE_SEPARATOR}${challenge.challenge}`;

  const messageHex = Buffer.from(messageWithChallenge).toString('hex');
  // @ts-expect-error signData is actually a proper function
  const signature = await wallet.signData(stakeAddressHex, messageHex);
  if (!signature.signature) {
    return {
      ok: false,
      message: 'Failed to sign message. Please refresh the app and try again.',
    };
  }
  return {
    ok: true,
    signature: { signedMessage: signature, payload: messageWithChallenge },
    challenge: challenge,
  };
}
