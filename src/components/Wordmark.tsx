import './Wordmark.css';

export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className={`wordmark wordmark--${size}`}>
      <span className="wordmark__mark" aria-hidden="true">
        E
      </span>
      Entrada
    </span>
  );
}
