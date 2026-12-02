import { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Eye, EyeOff, FileSpreadsheet, KeyRound, LogIn, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  AuthStatusResponse,
  bootstrapAdminAccount,
  fetchAuthStatus,
  loginWithGoogleToken,
  loginWithPassword,
} from '../services/apiClient';
import { AuthUser } from '../types/sas';

interface LoginScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function LoginScreen({ onAuthenticated }: LoginScreenProps) {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [mode, setMode] = useState<'login' | 'setup'>('login');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('Wali Kelas / Admin');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAuthStatus()
      .then((res) => {
        setStatus(res);
        if (!res.adminClaimed && !res.envPasscodeActive) {
          setMode('setup');
          setUsername('admin');
        }
      })
      .catch(() => {
        setStatus({ adminClaimed: true, envPasscodeActive: false, googleLoginAvailable: false });
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      if (mode === 'setup') {
        const res = await bootstrapAdminAccount({
          username: username.trim().toLowerCase(),
          password,
          displayName: displayName.trim() || 'Admin / Wali Kelas',
        });
        onAuthenticated(res.user);
      } else {
        const res = await loginWithPassword(username.trim().toLowerCase(), password);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleAdminLogin() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const res = await loginWithGoogleToken(idToken);
      onAuthenticated(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Jendela login Google ditutup sebelum selesai.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  const canSetupAdmin = status && !status.adminClaimed && !status.envPasscodeActive;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-blue-800 text-white flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 tracking-tight">
              RaporSAS
            </h1>
            <p className="text-xs text-slate-500">
              Sistem Penilaian Sumatif &amp; Cetak Laporan Siswa
            </p>
          </div>
        </div>

        {canSetupAdmin && (
          <div className="inline-flex w-full p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => {
                setMode('setup');
                setErrorMsg(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'setup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Buat Akun Admin Awal
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Masuk Guru / Admin
            </button>
          </div>
        )}

        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900">
            {mode === 'setup'
              ? 'Pengaturan Akun Admin Pertama Kali'
              : 'Masuk dengan Username & Password'}
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            {mode === 'setup'
              ? 'Buat username dan password Admin terlebih dahulu untuk mengelola kelas, akun guru mapel, akun wali kelas, dan mencetak rapor.'
              : 'Admin, Wali Kelas, maupun Guru Mata Pelajaran dapat masuk menggunakan username dan password masing-masing.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'setup' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Tampilan Admin / Wali Kelas
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Contoh: Ika Hardiana, S.Pd"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={mode === 'setup' ? 'admin' : 'Contoh: wali_x7, guru_mtk, atau admin'}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'setup' ? 6 : 1}
                autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'setup' ? 'Minimal 6 karakter' : 'Masukkan password'}
                className="w-full px-3 py-2 pr-10 text-sm border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-800 rounded-md hover:bg-blue-900 disabled:opacity-60 transition-colors"
          >
            {mode === 'setup' ? (
              <>
                <ShieldCheck className="w-4 h-4" />
                {loading ? 'Menyimpan...' : 'Simpan & Masuk sebagai Admin'}
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                {loading ? 'Memeriksa...' : 'Masuk'}
              </>
            )}
          </button>
        </form>

        {status?.googleLoginAvailable && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleAdminLogin}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              Masuk Cepat Admin via Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
