import Spinner from './Spinner';

// Shown by Next during route navigation (loading.tsx) so page transitions
// render an intentional loading state instead of a blank flash.
export default function PageLoading() {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: '#f0f2f7', gap: 10, color: '#64748b', fontSize: 13, fontWeight: 500,
    }}>
      <Spinner />
      Loading…
    </div>
  );
}
