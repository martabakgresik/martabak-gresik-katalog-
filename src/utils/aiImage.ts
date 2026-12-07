export function isAiImageUrl(value: string | undefined): boolean {
  if (!value) return false;

  try {
    const url = new URL(value, window.location.origin);
    return (url.origin === window.location.origin && url.pathname === '/api/image') ||
      (url.hostname === 'gen.pollinations.ai' && url.pathname.startsWith('/image/')) ||
      url.hostname === 'image.pollinations.ai';
  } catch {
    return false;
  }
}
