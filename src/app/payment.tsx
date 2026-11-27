import { useEffect } from 'react';
import { router } from 'expo-router';

/**
 * flipmyfile://payment?ref=… ends the in-app payment session (account/api.ts payInApp reads it).
 * The router also receives the link: step straight back to the screen that opened the payment.
 */
export default function PaymentReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/account');
  }, []);
  return null;
}
