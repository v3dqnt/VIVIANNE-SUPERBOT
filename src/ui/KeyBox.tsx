import { useState } from 'react';
import { View } from 'react-native';

import { feel } from './feel';
import { Button, Field, Row, T } from './kit';

type Props = { name: string; where: string; has: boolean; /** Said once there is a key. */ saved?: string; /** What removing it does. */ removal: string; save(key: string): Promise<unknown>; forget(): Promise<void> };

/** A key goes into the phone's secure store, and from there only where `where` says. It is never shown again. Saved, it is one row that opens. */
export function KeyBox({ name, where, has, saved = 'Saved on this phone', removal, save, forget }: Props) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');
  /** Remove was pressed once: the words say what goes, and the next press does it. */
  const [sure, setSure] = useState(false);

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
    <View>
      <Row icon="key" title={name} detail={has ? saved : 'Needed to think, listen and speak.'} end="down" label={has ? `${name}. ${saved}. ${open ? 'Close' : 'Change it'}` : undefined} onPress={has ? () => (setOpen(!open), setSure(false)) : undefined} />
      {(!has || open) && (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}>
          <Field
            accessibilityLabel={`${name}, new`}
            placeholder={has ? 'Paste a new key' : 'Paste key'}
            value={typed}
            onChangeText={(to) => {
              setTyped(to);
              setProblem('');
              setSure(false);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
          />
          <T type="small" tone={problem || sure ? 'warning' : 'subtle'} accessibilityLiveRegion="polite">
            {problem || (sure ? removal : where)}
          </T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {has && (
              <Button
                label={sure ? 'Yes, remove' : 'Remove'}
                kind="danger"
                style={{ flex: 1 }}
                onPress={() => {
                  if (!sure) return setSure(true);
                  setSure(false);
                  void forget().then(
                    () => setOpen(false),
                    () => setProblem('It could not be removed. Try again.'),
                  );
                }}
              />
            )}
            <Button label={busy ? 'Checking…' : 'Save key'} kind="primary" style={{ flex: 1 }} disabled={busy || !typed.trim()} onPress={() => void submit()} />
          </View>
        </View>
      )}
    </View>
  );
}
