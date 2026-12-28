# live-connections

Closes connections that no longer answer, so that a request after a change of network does not wait on a dead one.
There is nothing to call: it sets the HTTP client that React Native and Expo's `fetch` are made from when the app starts.
