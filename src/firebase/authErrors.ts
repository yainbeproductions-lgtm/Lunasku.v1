export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: string}).code || '')
      : '';
  const message = error instanceof Error ? error.message : String(error || '');

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Email atau password salah. Periksa kembali lalu coba lagi.';
    case 'auth/user-not-found':
      return 'Akun dengan email tersebut belum terdaftar.';
    case 'auth/email-already-in-use':
      return 'Email sudah terdaftar. Silakan masuk atau gunakan Lupa Password.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/weak-password':
      return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/network-request-failed':
      return 'Tidak ada koneksi internet. Periksa jaringan Anda lalu coba lagi.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa menit lalu coba lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    case 'auth/popup-blocked':
      return 'Popup login diblokir oleh browser. Izinkan popup untuk situs ini.';
    case 'auth/cancelled-popup-request':
      return 'Permintaan login dibatalkan. Silakan coba lagi.';
    case 'auth/operation-not-allowed':
      return 'Metode login ini belum diaktifkan di Firebase Console. Aktifkan Email/Password atau Google Sign-In di Firebase Console -> Authentication -> Sign-in method.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi belum terdaftar di Firebase Console (Authentication -> Settings -> Authorized domains).';
    case 'auth/requires-recent-login':
      return 'Demi keamanan, silakan keluar lalu masuk kembali terlebih dahulu sebelum menghapus akun.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan.';
    default:
      if (message.toLowerCase().includes('network')) {
        return 'Tidak ada koneksi internet. Periksa jaringan Anda.';
      }
      return 'Terjadi kendala saat memproses akun. Silakan coba beberapa saat lagi.';
  }
}
