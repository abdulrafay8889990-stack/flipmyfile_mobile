import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useLicence } from '@/licence/LicenceContext';
import { ApiError } from '@/licence/api';
import { account, type Me } from './api';

/**
 * The signed-in account (GET /account/me), reloaded whenever the screen comes into view.
 * A 401/403 means the session ended elsewhere (password changed, account blocked): sign out.
 */
export function useMe() {
  const { token, signOut, refresh } = useLicence();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setMe(await account.me(token));
      setError('');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) await signOut();
      setError(err instanceof Error ? err.message : 'Couldn’t load your account.');
    } finally {
      setLoading(false);
    }
  }, [token, signOut]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  /** Run an account action: errors become an alert, success reloads the account and the plan. */
  const act = useCallback(
    async <T,>(fn: (tok: string) => Promise<T>, done?: string): Promise<T | undefined> => {
      if (!token) return undefined;
      try {
        const out = await fn(token);
        await reload();
        void refresh();
        if (done) Alert.alert(done);
        return out;
      } catch (err) {
        Alert.alert('That didn’t work', err instanceof Error ? err.message : 'Please try again.');
        return undefined;
      }
    },
    [token, reload, refresh],
  );

  return { me, loading, error, reload, act, token };
}

/** Ask before a destructive action. */
export const confirmAction = (title: string, message: string, action: string, run: () => void, destructive = true) =>
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: destructive ? 'destructive' : 'default', onPress: run },
  ]);
