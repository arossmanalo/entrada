import './Wordmark.css';

export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className={`wordmark wordmark--${size}`}>
      <img className="wordmark__mark" src="/logo-192.png" alt="" />
      Entrada
    </span>
  );
}
