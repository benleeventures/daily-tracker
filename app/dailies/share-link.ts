import type { Meeting } from '@/lib/dailies';

export type SharedMeeting = Pick<Meeting, 'person' | 'notes' | 'granola_link'>;

// The whole meeting travels inside the link (read back by share/[...shareData]/page.tsx); nothing is
// stored. The text is turned into bytes first, because btoa alone fails on emoji and curly quotes, and
// "/" and "+" are swapped out, because they mean something else in a web address.
export function encodeMeeting({ person, notes, granola_link }: SharedMeeting): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ person, notes, granola_link }));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Also reads links made before the change above. Throws if it isn't a meeting.
export function decodeMeeting(data: string): SharedMeeting {
  const binary = atob(decodeURIComponent(data).replace(/-/g, '+').replace(/_/g, '/'));
  let json: string;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0)));
  } catch {
    json = binary; // an old link with an accented letter
  }
  const { person, notes, granola_link } = JSON.parse(json);
  return { person: String(person ?? ''), notes: String(notes ?? ''), granola_link: String(granola_link ?? '') };
}

export function copyShareLink(meeting: Meeting) {
  const shareUrl = `${window.location.origin}/dailies/share/${encodeMeeting(meeting)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    alert('Share link copied to clipboard!');
  }).catch(() => {
    prompt('Copy this link:', shareUrl);
  });
}
