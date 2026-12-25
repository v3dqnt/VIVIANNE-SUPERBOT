import { useState } from 'react';
import { View } from 'react-native';

import { feel } from './feel';
import { Button, Field, T } from './kit';

type Props = { name: string; why: string; where: string; has: boolean; /** Said once there is a key. */ saved?: string; save(key: string): Promise<unknown>; forget(): Promise<void> };

/** A key goes into the phone's secure store, and from there only where `where` says. It is never shown again. */
export function KeyBox({ name, why, where, has, saved = 'Key saved on this phone', save, forget }: Props) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');

  async function submit() {
    setBusy(true);
    setProblem('');
    try {
      await save(typed.trim());
      setTyped('');
      setOpen(false);
      feel('done');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'This key could not be checked. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ padding: 20, gap: 12 }}>
      <View style={{ gap: 2 }}>
        <T type="strong">{name}</T>
        <T type="small" tone={has ? 'success' : 'muted'}>
          {has ? saved : why}
        </T>
      </View>
      {(!has || open) && (
        <>
          <Field
            accessibilityLabel={`${name} key`}
            placeholder={`Paste your ${name} key`}
            value={typed}
            onChangeText={(to) => {
              setTyped(to);
              setProblem('');
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
          />
          <T type="small" tone={problem ? 'warning' : 'subtle'} accessibilityLiveRegion="polite">
            {problem || where}
          </T>
          <Button label={busy ? 'Checking…' : 'Save key'} kind="primary" disabled={busy || !typed.trim()} onPress={() => void submit()} />
        </>
      )}
      {has && !open && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Replace" style={{ flex: 1 }} onPress={() => setOpen(true)} />
          <Button label="Remove" style={{ flex: 1 }} onPress={() => void forget().catch(() => setProblem('It could not be removed.'))} />
        </View>
      )}
    </View>
  );
}
