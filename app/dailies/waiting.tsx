export default function Waiting({ failed }: { failed: boolean }) {
  return (
    <p role="status" style={{ margin: '2rem 0', textAlign: 'center', fontSize: '14px', color: '#676d55' }}>
      {failed ? 'Can’t reach Dailys right now. Trying again…' : 'Loading…'}
    </p>
  );
}
