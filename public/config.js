// ─────────────────────────────────────────────────────────────────────────────
// Kitaplık ayarları
//
// Firebase bilgilerini buraya yapıştırın (README.md → "Kurulum" adımları).
// Boş bırakılırsa uygulama "yerel mod"da çalışır: veriler sadece o tarayıcıda kalır.
// Not: Bu bilgiler gizli değildir; güvenliği firestore.rules dosyası sağlar.
// ─────────────────────────────────────────────────────────────────────────────
export default {
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: '',
  },

  // İsteğe bağlı: Google Books API anahtarı (çok sık "bulunamadı" alırsanız ekleyin)
  googleBooksApiKey: '',
};
