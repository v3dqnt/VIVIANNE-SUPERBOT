import { Redirect } from 'expo-router';
import { useApp } from '../ui/state';

export default function SsoCallback() {
  const { person } = useApp();
  return <Redirect href={person ? '/' : '/sign-in'} />;
}
