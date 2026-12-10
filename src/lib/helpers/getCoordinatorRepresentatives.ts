import * as Sentry from '@sentry/nextjs';
import axios from 'axios';

import { CoordinatorUser } from '@/types';

type RepsWithEmail = CoordinatorUser[];

/**
 * Fetches all delegates and alternates, including email, for a signed-in convention organizer
 * @returns users: CoordinatorUser[] - The delegates & alternates, including email
 */
export async function getCoordinatorRepresentatives(): Promise<RepsWithEmail> {
  try {
    const response = await axios.get('/api/getCoordinatorRepresentatives', {
      headers: { 'X-Custom-Header': 'intersect' },
    });

    if (response.status === 200) {
      const data = await response.data;
      return data;
    } else {
      return [];
    }
  } catch (error) {
    Sentry.captureException(error);
    if (axios.isAxiosError(error) && error.response) {
      return [];
    } else {
      return [];
    }
  }
}
