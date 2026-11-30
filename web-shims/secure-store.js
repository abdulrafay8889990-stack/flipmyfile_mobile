// Web preview only (expo start --web, used for layout checks): SecureStore backed by localStorage.
// The Android and iPhone apps use the real, encrypted SecureStore.
exports.getItemAsync = async (key) => localStorage.getItem(key);
exports.setItemAsync = async (key, value) => localStorage.setItem(key, value);
exports.deleteItemAsync = async (key) => localStorage.removeItem(key);
exports.isAvailableAsync = async () => true;
