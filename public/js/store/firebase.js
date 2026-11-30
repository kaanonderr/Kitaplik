// Bulut modu: Firebase Authentication + Cloud Firestore.
// Veriler tüm cihazlarda anlık eşitlenir; internet yokken de çalışır (çevrimdışı önbellek),
// bağlantı gelince yazılanlar otomatik gönderilir.

import { defaultConfig } from '../model.js';

export async function createFirebaseStore(firebaseConfig, { emulator = false, onError = () => {} } = {}) {
  const fb = await import('../../vendor/firebase.js');
  const app = fb.initializeApp(firebaseConfig);
  const auth = fb.getAuth(app);
  const db = fb.initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: emulator
      ? fb.memoryLocalCache()
      : fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  if (emulator) {
    fb.connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    fb.connectFirestoreEmulator(db, location.hostname, 8080);
  }

  const booksCol = fb.collection(db, 'books');
  const configRef = fb.doc(db, 'meta', 'config');
  const unsubs = [];

  // Yazmalar beklenmez: Firestore yerel önbelleğe anında yazar ve dinleyicileri tetikler,
  // sunucu onayı (veya çevrimdışıyken kuyruk) arka planda gerçekleşir.
  const fire = (p) => { p.catch(onError); };

  async function commitInChunks(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = fb.writeBatch(db);
      for (const op of ops.slice(i, i + 400)) op(batch);
      fire(batch.commit());
    }
  }

  const store = {
    mode: 'cloud',
    get user() { return auth.currentUser; },
    newId: () => fb.doc(booksCol).id,

    onAuth(cb) { return fb.onAuthStateChanged(auth, cb); },
    signInEmail: (email, pw) => fb.signInWithEmailAndPassword(auth, email, pw),
    async signUpEmail(email, pw) {
      const cred = await fb.createUserWithEmailAndPassword(auth, email, pw);
      await fb.sendEmailVerification(cred.user).catch(() => {});
      return cred;
    },
    sendVerification: () => fb.sendEmailVerification(auth.currentUser),
    resetPassword: (email) => fb.sendPasswordResetEmail(auth, email),
    signInGoogle: () => fb.signInWithPopup(auth, new fb.GoogleAuthProvider()),
    async refreshUser() {
      if (!auth.currentUser) return;
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
    },
    async signOut() {
      unsubs.splice(0).forEach((u) => u());
      await fb.signOut(auth);
    },

    // ---- üyelik
    /** İlk kurulum: sahibi olmayan kitaplığı sahiplen. Zaten sahibi varsa permission-denied fırlatır. */
    async claimOwnership() {
      const email = auth.currentUser.email.toLowerCase();
      const batch = fb.writeBatch(db);
      batch.set(fb.doc(db, 'members', email), { role: 'owner', addedAt: Date.now(), addedBy: email });
      batch.set(fb.doc(db, 'meta', 'owner'), { email, at: Date.now() });
      await batch.commit();
    },
    watchMembers(cb) {
      const un = fb.onSnapshot(
        fb.collection(db, 'members'),
        (snap) => cb(snap.docs.map((d) => ({ email: d.id, ...d.data() }))),
        () => cb(null),
      );
      unsubs.push(un);
      return un;
    },
    async getOwner() {
      const s = await fb.getDoc(fb.doc(db, 'meta', 'owner'));
      return s.exists() ? s.data().email : null;
    },
    async addMember(email) {
      await fb.setDoc(fb.doc(db, 'members', email.trim().toLowerCase()), {
        role: 'member', addedAt: Date.now(), addedBy: auth.currentUser.email.toLowerCase(),
      });
    },
    async removeMember(email) {
      await fb.deleteDoc(fb.doc(db, 'members', email));
    },

    async start({ onBooks, onConfig, onDenied, onSync = () => {} }) {
      let first = true;
      const denied = (err) => {
        if (err && err.code === 'permission-denied') onDenied(err);
        else onError(err);
      };
      unsubs.push(
        fb.onSnapshot(
          booksCol,
          { includeMetadataChanges: true },
          (snap) => {
            if (first || snap.docChanges().length) onBooks(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
            first = false;
            onSync({ pending: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache });
          },
          denied,
        ),
        fb.onSnapshot(
          configRef,
          (snap) => {
            if (snap.exists()) onConfig(snap.data());
            else if (!snap.metadata.fromCache) {
              const c = defaultConfig();
              fire(fb.setDoc(configRef, c));
              onConfig(c);
            }
          },
          denied,
        ),
      );
    },

    async saveBook(book) { fire(fb.setDoc(fb.doc(booksCol, book.id), book)); },
    async patchBooks(patches) {
      await commitInChunks(
        patches.map(({ id, ...rest }) => (batch) => batch.set(fb.doc(booksCol, id), rest, { merge: true })),
      );
    },
    async deleteBook(id) { fire(fb.deleteDoc(fb.doc(booksCol, id))); },
    async saveConfig(config) { fire(fb.setDoc(configRef, config)); },
    async importAll({ books, config }, { replace, existingIds = [] }) {
      const ops = [];
      if (replace) {
        const keep = new Set(books.map((b) => b.id));
        for (const id of existingIds) if (!keep.has(id)) ops.push((batch) => batch.delete(fb.doc(booksCol, id)));
      }
      for (const b of books) ops.push((batch) => batch.set(fb.doc(booksCol, b.id), b));
      if (config) ops.push((batch) => batch.set(configRef, config));
      await commitInChunks(ops);
    },
  };
  return store;
}
