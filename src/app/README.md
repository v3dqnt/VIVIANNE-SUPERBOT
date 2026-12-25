# src/app

`_layout.tsx` is the root, `(tabs)/` the four tabs, `call.tsx` the call screen (a preview: no audio). `model.tsx` is the model
picker, `computer.tsx` connects the phone to a computer. `sign-in.tsx` is optional and gates nothing;
`callback.tsx` is where Android opens the app when the browser comes back; `conversations/` is the read-only list and one
conversation. Only routes
and this file go here; tests live beside the logic.
