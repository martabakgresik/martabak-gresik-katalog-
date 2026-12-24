import { useEffect, useState } from 'react';

interface TokenState {
  token: string | null;
  error: string | null;
}

/** Menukar password admin (yang sudah tersimpan di sesi dashboard) menjadi token bertanda tangan. */
export function useAdminToken(password: string): TokenState {
  const [state, setState] = useState<TokenState>({ token: null, error: null });

  useEffect(() => {
    let cancelled = false;
    if (!password) {
      setState({ token: null, error: 'Password admin diperlukan untuk mengelola voucher.' });
      return;
    }
    setState({ token: null, error: null });
    (async () => {
      try {
        const response = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminPassword: password }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.success) throw new Error('Password admin tidak diterima. Coba login ulang.');
        if (!data?.token) throw new Error('Token admin belum bisa dibuat. Pastikan ADMIN_PASSWORD atau JWT_SECRET sudah diatur di server.');
        if (!cancelled) setState({ token: data.token, error: null });
      } catch (error) {
        if (!cancelled) {
          setState({ token: null, error: error instanceof Error ? error.message : 'Gagal menyiapkan sesi admin.' });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [password]);

  return state;
}
