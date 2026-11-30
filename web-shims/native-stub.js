// Web preview only (expo start --web, used for layout checks): a stand-in for native-only modules.
// Every function rejects with a clear message; nothing runs on the web.
const fail = async () => {
  throw new Error('This feature needs the Android or iPhone app.');
};
const stub = new Proxy({}, { get: (_t, key) => (key === '__esModule' ? true : key === 'default' ? stub : fail) });
module.exports = stub;
