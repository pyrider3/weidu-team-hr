import { useId, useState, type ChangeEvent } from 'react';
import { Camera } from 'lucide-react';

interface PhotoUploadProps {
  currentUrl?: string | null;
  fallbackName?: string;
  onSelectFile: (file: File) => void;
  label?: string;
  required?: boolean;
}

export function PhotoUpload({
  currentUrl,
  fallbackName = '照',
  onSelectFile,
  label = '上传个人证件照 / 头像',
  required = false
}: PhotoUploadProps) {
  const inputId = useId();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string>('');

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('仅支持 JPG、PNG 或 WebP 格式图片');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('照片大小不能超过 5MB');
      return;
    }
    setError('');
    setPreviewUrl(URL.createObjectURL(file));
    onSelectFile(file);
  };

  const shownUrl = previewUrl || currentUrl;

  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        {shownUrl ? (
          <img src={shownUrl} alt="头像预览" className="avatar-lg" />
        ) : (
          <div className="avatar-lg" style={{ display: 'grid', placeItems: 'center', fontSize: 24, fontWeight: 700, color: 'var(--wd-ink-muted)', background: 'var(--wd-surface-subtle)' }}>
            {fallbackName.slice(0, 1)}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor={inputId} className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
            <Camera size={15} />
            {shownUrl ? '更换照片' : '选择照片'}
          </label>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required={required && !shownUrl}
            onChange={handleChange}
            style={{ position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' }}
          />
          <span className="field-hint">支持 JPG / PNG / WebP，大小不超过 5MB</span>
          {error ? <span style={{ color: 'var(--wd-danger)', fontSize: 12 }}>{error}</span> : null}
        </div>
      </div>
    </div>
  );
}
