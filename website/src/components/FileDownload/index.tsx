import {useState, type ReactNode} from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import styles from './styles.module.css';

type Props = {
  href: string;
  name: string;
  imageUrl?: string;
};

export default function FileDownload({href, name, imageUrl}: Props): ReactNode {
  const file = useBaseUrl(href);
  const preview = useBaseUrl(imageUrl ?? '');
  const [failedPreview, setFailedPreview] = useState<string>();
  const external = /^(?:https?:)?\/\//i.test(file);

  return (
    <a
      className={styles.card}
      href={file}
      download
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}>
      {preview && preview !== failedPreview && (
        <img
          className={styles.preview}
          src={preview}
          alt=""
          loading="lazy"
          ref={(image) => {
            // A cached error can arrive before React attaches onError during hydration.
            if (image?.complete && image.naturalWidth === 0) {
              setFailedPreview(preview);
            }
          }}
          onError={() => setFailedPreview(preview)}
        />
      )}
      <span className={styles.name}>{name}</span>
      <span className={styles.action}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
        </svg>
        下载
      </span>
    </a>
  );
}
