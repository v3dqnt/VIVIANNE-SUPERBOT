import { useMemo, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';

import { BRAIN } from '../core/sarvam';
import type { KeptBot } from '../core/world';
import { codeOf, nameOf } from '../logic/language';
import { diffDna, dnaText, parseDna } from '../logic/dna';
import { feel } from '../ui/feel';
import { ago, Back, Button, Field, Round, Row, Screen, Section, T, usePalette } from '../ui/kit';
import { useApp, useWorld } from '../ui/state';

const modelName = (model: string) => (!model || model === BRAIN ? 'Sarvam 105B' : model);
const languageName = (code: string) => nameOf(code) || 'Automatic';
const send = (name: string, dna: string) => void Share.share({ message: dna, title: `${name} bot` }).catch(() => {});

/** The words a bot describes itself with, shown whole: they go beside every turn while it is used. */
function Words({ children }: { children: string }) {
  const palette = usePalette();
  return (
    <View style={{ borderRadius: 16, backgroundColor: palette.recess, padding: 12 }}>
      <T type="small" selectable>
        {children || 'It says nothing about itself.'}
      </T>
    </View>
  );
}

/** One kept bot: closed, its name and what it is; open, its words whole and what can be done with it. */
function Kept({ kept, open, onOpen, onDone }: { kept: KeptBot; open: boolean; onOpen: () => void; onDone: (said: string) => void }) {
  const { bot, models, settings } = useApp();
  const wearing = useWorld((w) => w.wearing);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const dna = useMemo(() => bot.keptBot(kept.name), [bot, kept]);
  const used = wearing?.name === kept.name ? wearing : null;
  const language = dna?.language ? codeOf(dna.language) : '';
  const detail = !dna ? 'It could not be read again. Forget it, and import it again.' : used ? 'In use now' : `${modelName(dna.model)} · ${dna.language || 'Automatic'} · kept ${ago(kept.at)}`;

  function rename() {
    if (renaming === null) return;
    const to = renaming.trim();
    if (to === kept.name) return setRenaming(null);
    if (!bot.renameBot(kept.name, to)) return onDone(`It cannot be called "${to}": a name is one short line that no other kept bot has.`);
    setRenaming(null);
    onDone(`Renamed to ${to}.`);
  }

  return (
    <View>
      <Row icon={used ? 'check' : 'user'} title={kept.name} detail={detail} tone={!dna ? 'danger' : used ? 'success' : 'muted'} end={open ? 'down' : 'next'} label={`${kept.name}, ${open ? 'close' : 'open'}`} onPress={onOpen} />
      {open && (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 12 }}>
          {dna && (
            <>
              <T type="label" tone="subtle">
                How it describes itself
              </T>
              <Words>{dna.persona}</Words>
              <T type="small" tone="muted">
                {used
                  ? `In use since ${ago(used.at)}. Back to Superbot brings back ${modelName(used.before.model)} and ${languageName(used.before.language)}.`
                  : `Using it brings its name and these words, ${modelName(dna.model)}${dna.model === models.brain ? ' (as now)' : ''} and ${language ? languageName(language) : 'your language'}${language && language === settings.language ? ' (as now)' : ''}. Your apps, tools, limits and watches stay yours.`}
              </T>
              {used ? (
                <Button label="Back to Superbot" icon="back" kind="primary" onPress={() => {
                  feel('tap');
                  bot.unwearBot();
                  onDone('Back to Superbot, with the model and language from before.');
                }} />
              ) : (
                <Button label={`Use ${kept.name}`} icon="check" kind="primary" onPress={() => {
                  feel('tap');
                  const worn = bot.wearBot(kept.name);
                  onDone(worn.ok ? `Now speaking as ${worn.name}.${worn.kept.length ? ` Kept yours, since ${worn.kept.join(', and ')}.` : ''}` : worn.why);
                }} />
              )}
            </>
          )}
          {renaming !== null ? (
            <View style={{ gap: 10 }}>
              <Field accessibilityLabel="New name" value={renaming} onChangeText={setRenaming} autoFocus autoCorrect={false} onSubmitEditing={rename} returnKeyType="done" />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Cancel" style={{ flex: 1 }} onPress={() => setRenaming(null)} />
                <Button label="Save" kind="primary" style={{ flex: 1 }} disabled={!renaming.trim()} onPress={rename} />
              </View>
            </View>
          ) : sure ? (
            <View style={{ gap: 10 }}>
              <T type="small" tone="muted">
                {used ? `Forgets ${kept.name}, and goes back to Superbot first.` : `Forgets ${kept.name} on this phone.`} Anyone you shared it with keeps theirs.
              </T>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Keep it" style={{ flex: 1 }} onPress={() => setSure(false)} />
                <Button label="Forget" kind="danger" style={{ flex: 1 }} onPress={() => {
                  bot.forgetKept(kept.name);
                  onDone(`Forgot ${kept.name}.`);
                }} />
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Button label="Share" icon="send" style={{ flex: 1 }} disabled={!dna} onPress={() => send(kept.name, kept.dna)} />
              <Button label="Rename" icon="compose" style={{ flex: 1 }} disabled={!dna} onPress={() => setRenaming(kept.name)} />
              <Round label={`Forget ${kept.name}`} icon="close" size={52} onPress={() => setSure(true)} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** Which bot it speaks as, the bots kept on this phone, this one as a file to pass on, and one passed on to them. */
export default function ShareBot() {
  const palette = usePalette();
  const { bot, models, settings } = useApp();
  const watches = useWorld((w) => w.watches);
  const tools = useWorld((w) => w.tools);
  const kept = useWorld((w) => w.keptBots);
  const wearing = useWorld((w) => w.wearing);
  // Read again when what it is made of changes.
  const mine = useMemo(() => bot.dna(), [bot, watches, tools, kept, wearing, models.brain, settings.language]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = useMemo(() => dnaText(mine), [mine]);
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [creating, setCreating] = useState(false);
  const [botName, setBotName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [createProblem, setCreateProblem] = useState('');
  const [pasted, setPasted] = useState('');
  const [name, setName] = useState('');
  const [done, setDone] = useState('');
  const read = useMemo(() => (pasted.trim() ? parseDna(pasted.trim()) : null), [pasted]);
  const changes = read?.ok ? diffDna(mine, read.dna) : [];

  function closeCreate() {
    setCreating(false);
    setBotName('');
    setInstructions('');
    setCreateProblem('');
  }

  function create(useNow: boolean) {
    const saved = bot.createBot(botName, instructions);
    if (!saved.ok) {
      setCreateProblem(saved.why);
      return;
    }
    feel('tap');
    setOpen(saved.name);
    closeCreate();
    if (useNow) {
      const used = bot.wearBot(saved.name);
      setSaid(used.ok ? `Now speaking as ${used.name}.` : `Saved ${saved.name}. ${used.why}`);
    } else {
      setSaid(`Saved ${saved.name} under Kept bots.`);
    }
  }

  function take(watch: boolean) {
    if (!read?.ok) return;
    feel('tap');
    const got = bot.takeDna(read.dna, name, { keep: true, watch });
    setDone(`Kept as ${got.name}. It is open under Kept bots, to use.${watch ? ` ${got.watching} ${got.watching === 1 ? 'watch' : 'watches'} added.` : ''}${got.left.length ? ` Left out, since they could change things or reach the web: ${got.left.join('; ')}.` : ''}`);
    setOpen(got.name);
    setPasted('');
    setName('');
  }

  return (
    <Screen>
      <Back title="Bots" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32, gap: 28 }}>
        <Section title="Speaking as">
          <Row
            icon={wearing ? 'user' : 'check'}
            title={wearing ? wearing.name : 'Superbot'}
            detail={`${modelName(models.brain)} · ${languageName(settings.language)}${wearing ? ` · since ${ago(wearing.at)}` : ''}`}
            tone={wearing ? 'success' : 'muted'}
          />
          {wearing && (
            <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
              <Button label="Back to Superbot" icon="back" kind="primary" onPress={() => {
                feel('tap');
                bot.unwearBot();
                setSaid('Back to Superbot, with the model and language from before.');
              }} />
            </View>
          )}
          {!!said && (
            <T type="small" tone="success" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
              {said}
            </T>
          )}
        </Section>

        <Section title="Create a bot">
          <View style={{ padding: 20, gap: 12 }}>
            {creating ? (
              <>
                <T type="label">Name</T>
                <Field accessibilityLabel="Bot name" placeholder="e.g. Study coach" value={botName} maxLength={64} onChangeText={(value) => {
                  setBotName(value);
                  setCreateProblem('');
                }} />
                <T type="label">Instructions</T>
                <Field accessibilityLabel="Bot instructions" placeholder="What should it help with? How should it respond?" value={instructions} maxLength={2000} onChangeText={(value) => {
                  setInstructions(value);
                  setCreateProblem('');
                }} multiline style={{ minHeight: 100, textAlignVertical: 'top' }} />
                <T type="small" tone="muted">
                  Starts with your current model and reply language. Your apps, permissions and watches stay the same.
                </T>
                {!!createProblem && <T type="small" tone="danger" accessibilityLiveRegion="polite">{createProblem}</T>}
                <Button label="Create and use" kind="primary" disabled={!botName.trim() || !instructions.trim()} onPress={() => create(true)} />
                <Button label="Save for later" disabled={!botName.trim() || !instructions.trim()} onPress={() => create(false)} />
                <Button label="Cancel" onPress={closeCreate} />
              </>
            ) : (
              <Button label="Create bot" icon="compose" kind="primary" onPress={() => setCreating(true)} />
            )}
          </View>
        </Section>

        <Section title="Kept bots">
          {kept.length ? (
            kept.map((b) => <Kept key={b.name} kept={b} open={open === b.name} onOpen={() => setOpen(open === b.name ? null : b.name)} onDone={setSaid} />)
          ) : (
            <T type="small" tone="muted" style={{ padding: 20 }}>
              Nothing kept yet. Create your own bot above, or keep a copy of one someone shared under Import a bot.
            </T>
          )}
        </Section>

        <Section title="Share this bot">
          <View style={{ padding: 20, gap: 12 }}>
            <T type="small" tone="muted">
              One file with how it speaks, its tools, its limits and what it watches, with the words of each watch. Nothing from your memory, conversations or keys. On Android the share sheet also reaches Nearby Share.
            </T>
            <View style={{ maxHeight: 220, borderRadius: 16, backgroundColor: palette.recess, padding: 12 }}>
              <ScrollView nestedScrollEnabled>
                <T type="code" selectable>
                  {text}
                </T>
              </ScrollView>
            </View>
            <Button label={`Share ${mine.name}`} icon="send" kind="primary" onPress={() => send(mine.name, text)} />
          </View>
        </Section>

        <Section title="Import a bot">
          <View style={{ padding: 20, gap: 12 }}>
            <Field accessibilityLabel="Bot file" placeholder="Paste a bot file here" value={pasted} onChangeText={(t) => {
              setPasted(t);
              setDone('');
            }} multiline autoCorrect={false} autoCapitalize="none" style={{ minHeight: 96, textAlignVertical: 'top' }} />
            {read && !read.ok && (
              <T type="small" tone="danger" accessibilityLiveRegion="polite">
                Not taken in: {read.why.join('; ')}. Ask for the file again, copied whole.
              </T>
            )}
            {read?.ok && (
              <>
                <T type="strong">{read.dna.name}, against this bot</T>
                {changes.length ? changes.map((c) => <T key={c} type="small">{`· ${c}`}</T>) : <T type="small" tone="muted">The same as this bot.</T>}
                <T type="label" tone="subtle">
                  How it describes itself
                </T>
                <Words>{read.dna.persona}</Words>
                <Field accessibilityLabel="Name for the copy" placeholder={`${read.dna.name} (copy)`} value={name} onChangeText={setName} autoCorrect={false} />
                <Button label="Keep a copy" icon="save" onPress={() => take(false)} />
                {!!read.dna.checks.length && <Button label="Keep it, and add its watches" icon="eye" kind="primary" onPress={() => take(true)} />}
              </>
            )}
            {!!done && (
              <T type="small" tone="success" accessibilityLiveRegion="polite">
                {done}
              </T>
            )}
          </View>
        </Section>
      </ScrollView>
    </Screen>
  );
}
