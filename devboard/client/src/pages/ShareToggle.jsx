import { useState } from 'react';
import { useBoard } from '../context/BoardContext';

const ShareToggle = () => {
  const { user } = useBoard();
  const [shareToken, setShareToken] = useState(null);

  if (!user) return null;

  

  return (
    <div className="fixed top-4 right-4 z-50">
      {shareToken ? (
        <div className="alert alert-success">
          <span>Share URL: <code className="font-mono">{shareToken}</code></span>
          <button onClick={disableSharing} className="btn-tactile text-[var(--text-primary)] ml-2">
            Disable
          </button>
        </div>
      ) : (
        <button onClick={enableSharing} className="btn-tactile text-[var(--text-primary)] ml-2">
          Enable sharing
        </button>
      )}
    </div>
  );
};

export default ShareToggle;