import { useRef, useState } from 'react';
import { uploadImages, imageUrl } from '../../api/images';
import { getErrorMessage } from '../../api/axios';
import { Plus, X } from 'lucide-react';

const MAX_IMAGES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Controlled list of uploaded image ids. Files upload as soon as they're picked,
// so the user sees previews right away; the item form just saves the ids.
// The first image is the cover photo.
export default function ImageUploader({ value, onChange, error }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ''; // allow re-selecting the same file later
    if (files.length === 0) return;

    // Quick checks in the browser; the server checks again.
    if (value.length + files.length > MAX_IMAGES) {
      setUploadError(`You can add up to ${MAX_IMAGES} photos.`);
      return;
    }
    const badType = files.find((f) => !ALLOWED_TYPES.includes(f.type));
    if (badType) {
      setUploadError(`${badType.name}: only JPEG, PNG or WebP images are allowed.`);
      return;
    }
    const tooBig = files.find((f) => f.size > MAX_BYTES);
    if (tooBig) {
      setUploadError(`${tooBig.name} is larger than 5 MB.`);
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      const uploaded = await uploadImages(files);
      onChange([...value, ...uploaded.map((img) => img._id)]);
    } catch (err) {
      setUploadError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const remove = (id) => onChange(value.filter((v) => v !== id));
  const makeCover = (id) => onChange([id, ...value.filter((v) => v !== id)]);

  return (
    <div className="form-field">
      <span className="form-field__label">Photos ({value.length}/{MAX_IMAGES})</span>

      <div className="uploader">
        {value.map((id, index) => (
          <figure key={id} className="uploader__thumb">
            <img src={imageUrl(id)} alt={`Photo ${index + 1}`} />
            {index === 0 ? (
              <span className="badge uploader__cover">Cover</span>
            ) : (
              <button type="button" className="uploader__action uploader__action--left" onClick={() => makeCover(id)}>
                Make cover
              </button>
            )}
            <button
              type="button"
              className="uploader__action uploader__remove"
              onClick={() => remove(id)}
              aria-label={`Remove photo ${index + 1}`}
            >
              <X size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </figure>
        ))}

        {value.length < MAX_IMAGES && (
          <button
            type="button"
            className="uploader__add"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? (
              'Uploading...'
            ) : (
              <>
                <Plus size={20} strokeWidth={2} aria-hidden="true" />
                Add photos
              </>
            )}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_TYPES.join(',')}
        multiple
        hidden
        onChange={handleFiles}
      />
      <small className="text-muted">JPEG, PNG or WebP, up to 5 MB each. The first photo is the cover.</small>
      {(uploadError || error) && <span className="field-error">{uploadError || error}</span>}
    </div>
  );
}
