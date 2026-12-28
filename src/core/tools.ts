import type { Tool } from './sarvam';

const tool = (name: string, description: string, properties: Record<string, unknown>, required = Object.keys(properties)): Tool => ({
  name, description, parameters: { type: 'object', properties, required },
});
const text = (description: string) => ({ type: 'string', description });

/** Vivianne's own words for these (`crates/memory/src/agent.rs`), without what is about a repository. */
export const MEMORY: Tool[] = [
  tool('remember', 'Save one lasting fact, so it is known in later conversations: about the user, or someone or something in their life. One fact per call: two people, or two things about one, are two calls. Not for what only matters now. The reply says how it was filed, or what to ask the user first.', {
    text: text('The fact as one sentence, with names and not she or it.'),
    about: text('me (the user), or the name of who or what it is about.'),
    slot: text('What it tells: relationship, works_at, job_title, lives_in, birthday, phone, email, diet, likes, dislikes, interested_in, prefers, plays, food, visited, studied_at, located_in, speaks, has, goal, routine, event, deadline, decided, health. Leave out if none fits.'),
    value: text("The slot's value alone: Acme, May 3, sister."),
    of: text("For a relationship between two others, whose: in Rahul is Priya's husband, about is Rahul, value husband, of Priya."),
    which: text('What tells them from others of that name, if the user said: my sister.'),
    kind: { type: 'string', enum: ['person', 'company', 'place', 'pet', 'project', 'thing'] },
    since: text('When it began, if said: YYYY-MM-DD, YYYY-MM or YYYY.'),
    until: text('When it stopped being true, if it has.'),
  }, ['text', 'about']),
  tool('recall', "Search memory: the user, the people, places and things in their life, their preferences, and earlier conversations. It follows relations (my sister's husband's birthday). Look here before asking the user something they may have told you, and before doing something for them that depends on it.", {
    query: text("One question in the user's words: when is my sister's birthday."),
    as_of: text('Answer as things stood on this date: YYYY-MM-DD.'),
  }, ['query']),
  tool('answer', 'Settle a question memory had, with what the user replied when you asked it.', {
    id: text("The question's id."),
    reply: text('yes, no, the number of the one they meant, new (someone else), or never (do not ask again).'),
  }),
  tool('forget', 'Delete one memory that is wrong or that the user asks you to forget, by the id recall shows with it.', { id: text('The id shown by recall.') }),
];

export const START_WORK = tool('start_work', "Give a job to Vivianne on the user's computer, or on a cloud machine when that is off. Only for writing code, working in their projects, and making or changing files. Not for their apps, mail or questions. It goes on by itself and the result comes back into this conversation. Files the user attached go with it.", {
  title: text('What it is, in a few words.'),
  task: text('The whole job, for someone who has not seen this conversation: what to make, where, and how to know it is right.'),
  thread: text('Only to go on in a conversation that exists: its id, as find_work gave it. It keeps its project, its model and what was said in it. Leave it out for something new.'),
  call: { type: 'boolean', description: 'true when they ask to be called once it is done.' },
}, ['title', 'task']);
export const FIND_WORK = tool('find_work', "Search the conversations with Vivianne and the coding agents on the user's computers, across all their projects. Gives each one's id, project and last state.", {
  words: text('Words of its title, its project or what was said. Empty: the latest ones.'),
});

export const WORK: Tool[] = [START_WORK, FIND_WORK, tool('work_status', 'What was given to the computer lately, how far it is, and which computers are on.', {})];

export const FIND_APPS = tool('find_app_tools', "Find tools in the user's apps (mail, calendar, chat, documents, code hosting and many more) for one need. Gives each tool's name and inputs, and whether its app is connected.", {
  need: text('What must be done, in a few words: read unread mail.'),
});
export const USE_APP = tool('use_app', 'Use one app tool that find_app_tools gave.', {
  tool: text('Its name, exactly.'),
  args: { type: 'object', description: 'Its inputs.' },
});
export const APPS: Tool[] = [
  FIND_APPS,
  USE_APP,
  tool('connect_app', 'Give the user the page where they connect an app that is not connected yet.', { app: text('Its short name, as find_app_tools gave it: gmail.') }),
  tool('watch', 'Keep an eye on something in an app: this reading tool is run again and again, and you are woken when what it returns has changed. Try it with use_app first. Leave out inputs that differ every time, such as the time now.', {
    tool: text('A tool that only reads, exactly as find_app_tools gave it.'),
    args: { type: 'object', description: 'Its inputs, always the same.' },
    every_minutes: { type: 'integer', description: 'How often: 5 or more. 15 suits most things.' },
    why: text('What the user cares about in it: a mail from Priya about the lease.'),
  }),
];

export const SEARCH = tool('web_search', 'Search the web. Use it for whatever may have changed or you are not sure of: weather, news, prices, scores, opening hours, facts. Quick; search again with other words if it did not answer.', {
  query: text('What to look for, with the place and day it is about: weather in Nagpur today.'),
  news: { type: 'boolean', description: 'true for what happened lately, from the press.' },
}, ['query']);

export const TRANSLATE = tool('translate', "Put a text into another language with Sarvam's own translator, when they ask for a translation: English or any of the 22 scheduled languages of India. Not for your own replies, which reach them in their chosen language already.", {
  text: text('The text to translate, exactly as they gave it.'),
  to: text('The language to put it into, by its name or code: Tamil, ta-IN.'),
  from: text('The language it is in, only if they said. Leave it out and it is found.'),
}, ['text', 'to']);

export const PLACES: Tool[] = [
  tool('find_places', 'Find places on the map: a kind of place near somewhere (cafe, pharmacy, ATM), or one by its name. They see a map with them.', {
    what: text('The kind of place, or its name.'),
    near: text('The area or town, or me for where they are. Leave it out for a place known by its name alone.'),
  }, ['what']),
  tool('directions', 'The way to a place, with how far and how long. They see it on a map. Not for buses and trains.', {
    to: text('The place, with its town.'),
    from: text('Where from. Leave it out for where they are.'),
    by: { type: 'string', enum: ['walk', 'cycle', 'drive'] },
  }, ['to', 'by']),
];

export const PLANS: Tool[] = [
  tool('remind', 'Remind the user of something at a time, once or every day.', {
    text: text('What it is about, in full: at that time you only have this. For something to find out then, write what: the weather in Pune.'),
    in_minutes: { type: 'number', description: 'How long from now, when they said it that way: 0.5 is thirty seconds.' },
    at: text('Or when, on their clock: YYYY-MM-DDTHH:MM.'),
    call: { type: 'boolean', description: 'true when they ask to be called: you call them then, at any hour, and say it. To call them right now, use in_minutes 0.1.' },
    find_out: { type: 'boolean', description: 'true when it is not only a reminder, but something to look up or do at that time, such as the weather or new mail.' },
    every: { type: 'string', enum: ['day', 'weekday'], description: 'Only when they want it again at the same time each day, or each day from Monday to Friday. A morning or evening call with their day is call, find_out and every together.' },
  }, ['text']),
  tool('learn_words', 'Keep names and words of theirs that hearing may get wrong: people, places, projects, slang. Keep one when they spell it for you, or correct how you heard it. They are kept with what you keep for them, so you read what they say with them in mind.', {
    words: { type: 'array', items: { type: 'string' }, description: 'Each as they write it: Priya, Ninesi, VIVIANNE.' },
    forget: { type: 'boolean', description: 'true to take these out again.' },
  }, ['words']),
  tool('stop_keeping', 'Stop a reminder or something you keep an eye on, by its id.', { id: text('The id shown under what you keep.') }),
  tool('ask_person', 'Leave a question for the user that work depends on, to be answered when they have time. For something you can ask in your reply, just ask.', { question: text('One question, clear without this conversation.') }),
];

export const OWES: Tool[] = [
  tool('note_owed', "Keep a debt: who owes whom, how much, and for what. Use me for the user. One debt per call; for a bill split between people, one for each who owes their share. From the user's own words it counts at once. From a group chat or mail you read with an app tool (Slack, Telegram, WhatsApp, Gmail), it is kept to check, and counts once the user confirms it on the Who owes what screen.", {
    who: text('Who owes: a name, or me.'),
    to: text('Whom it is owed to: a name, or me.'),
    amount: { type: 'number', description: 'How much, in the money itself, not in paise or cents: 250.5.' },
    currency: text('Its three-letter code: INR, USD. Leave out for rupees.'),
    what: text('What it is for: dinner at Toit.'),
  }, ['who', 'to', 'amount', 'what']),
  tool('settle', 'Mark one debt as paid back, by the id who_owes shows, when the user says it was.', { id: text('The id shown with it.') }),
  tool('who_owes', 'Who owes whom now: the open debts with their ids, what is left between each two people once what they owe each other is taken off, and what waits to be checked.', {}),
];
export const REMIND_OWED = tool('remind_owed', "Write somebody a friendly reminder of what they owe the user, through one of the user's apps. The amounts and what they were for are filled in from what is kept, so do not write them yourself. The user sees the message and sends it themselves. Find the app's send tool with find_app_tools first.", {
  who: text('Who owes, as who_owes names them: Rahul.'),
  send_tool: text('A tool that sends a message, exactly as find_app_tools gave it: SLACK_SEND_MESSAGE, TELEGRAM_SEND_MESSAGE, GMAIL_SEND_EMAIL.'),
  send_args: { type: 'object', description: 'Its inputs saying where it goes: channel, chat_id, recipient_email, subject. Leave out the message itself.' },
  note: text("A line of the user's own to add under it, if they gave one."),
}, ['who', 'send_tool', 'send_args']);
