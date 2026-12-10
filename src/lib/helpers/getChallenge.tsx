import * as Sentry from '@sentry/nextjs';
import axios from 'axios';

/**
 * Generates a challenge to be sent with the user's signature
 * @returns Challenge if successful, false otherwise
 */
export async function getChallenge(): Promise<{
  succeeded: boolean;
  challenge: string | null;
  message?: string;
}> {
  try {
    const response = await axios.post(
      '/api/newChallenge',
      {},
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Custom-Header': 'intersect',
        },
      },
    );
    const data = await response.data;
    if (response.status === 200) {
      return { succeeded: true, challenge: data.challenge };
    } else {
      return { succeeded: false, challenge: null };
    }
  } catch (error) {
    Sentry.captureException(error);
    if (axios.isAxiosError(error) && error.response) {
      const data = error.response.data as { message?: unknown } | undefined;
      const message =
        typeof data?.message === 'string' ? data.message : undefined;
      return { succeeded: false, challenge: null, message };
    } else {
      return {
        succeeded: false,
        challenge: null,
      };
    }
  }
}
