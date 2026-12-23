// Never silently borrow the old test project's values for another deployment.
export function firebaseWebConfig(env = {}) {
  const read = key => typeof env[key] === 'string' ? env[key].trim() : '';
  const config = {
    apiKey: read('VITE_FIREBASE_API_KEY'),
    authDomain: read('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: read('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: read('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: read('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: read('VITE_FIREBASE_APP_ID'),
  };
  const filled = value => !!value && !/^your[_-]|^replace[_-]|^<.*>$/i.test(value);
  const ready = ['apiKey', 'authDomain', 'projectId', 'messagingSenderId', 'appId'].every(key => filled(config[key]));
  if (!filled(config.storageBucket)) delete config.storageBucket;
  return {config, ready};
}
