// ─────────────────────────────────────────────────────────────────────────────
// Kitaplık ayarları
//
// Firebase bilgilerini buraya yapıştırın (README.md → "Kurulum" adımları).
// Boş bırakılırsa uygulama "yerel mod"da çalışır: veriler sadece o tarayıcıda kalır.
// Not: Bu bilgiler gizli değildir; güvenliği firestore.rules dosyası sağlar.
// ─────────────────────────────────────────────────────────────────────────────
export default {
  firebase: {
    apiKey: 'AIzaSyBDHbxI4Gxt9K6QzX1vBmc2uBWOlVVYR5M',
    authDomain: 'kitaplik-8aa59.firebaseapp.com',
    projectId: 'kitaplik-8aa59',
    storageBucket: 'kitaplik-8aa59.firebasestorage.app',
    messagingSenderId: '107702671865',
    appId: '1:107702671865:web:1084eebdc2362684f64528',
  },

  // İsteğe bağlı: Google Books API anahtarı (çok sık "bulunamadı" alırsanız ekleyin)
  googleBooksApiKey: '',
};
