import type { Meeting } from '@/lib/dailies';

// The whole meeting travels inside the link (read back by share/[shareData]/page.tsx); nothing is stored.
export function copyShareLink({ person, notes, granola_link }: Meeting) {
  const encoded = btoa(JSON.stringify({ person, notes, granola_link }));
  const shareUrl = `${window.location.origin}/dailies/share/${encoded}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    alert('Share link copied to clipboard!');
  }).catch(() => {
    prompt('Copy this link:', shareUrl);
  });
}
