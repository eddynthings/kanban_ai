import { useEffect, useState } from 'react';

export default function DebugPanel() {
  const [apiAvailable, setApiAvailable] = useState(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    console.log('Checking Electron API...');
    console.log('window.electronAPI:', window.electronAPI);

    if (window.electronAPI) {
      setApiAvailable(true);

      // Test API call
      window.electronAPI.getBoards()
        .then(boards => {
          console.log('Boards loaded:', boards);
        })
        .catch(err => {
          setError(err.message);
          console.error('Error loading boards:', err);
        });
    } else {
      setError('Electron API not found. Preload script may not be loading.');
    }
  }, []);

  return (
    <div style={{ padding: '20px', background: '#f0f0f0', margin: '10px' }}>
      <h3>Debug Info</h3>
      <p><strong>Electron API Available:</strong> {apiAvailable ? '✅ Yes' : '❌ No'}</p>
      {error && <p style={{ color: 'red' }}><strong>Error:</strong> {error}</p>}
      <p><strong>Check Console:</strong> Open DevTools Console for more details</p>
    </div>
  );
}
