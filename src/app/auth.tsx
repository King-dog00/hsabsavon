import { Redirect } from 'expo-router';

/** Landing route for the sign-in redirect (hanouti://auth); the account screen shows the result. */
export default function AuthRedirect() {
  return <Redirect href="/account" />;
}
