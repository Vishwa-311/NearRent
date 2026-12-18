import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { createItem, fetchItem, updateItem } from '../api/items';
import { useForm } from '../hooks/useForm';
import { useLoader } from '../hooks/useLoader';
import { useAuth } from '../hooks/useAuth';
import { useCategories } from '../hooks/useCategories';
import { CONDITION_LABELS } from '../utils/format';
import FormField from '../components/ui/FormField';
import Alert from '../components/ui/Alert';
import Spinner from '../components/ui/Spinner';
import ImageUploader from '../components/items/ImageUploader';
import LocationSelector from '../components/location/LocationSelector';

function validateCoord(value, min, max, label) {
  const num = Number(String(value).trim());
  if (!Number.isFinite(num) || num < min || num > max) {
    return `${label} must be between ${min} and ${max}`;
  }
  return '';
}

function validateOptionalRate(value, label, { allowZero = false } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const num = Number(raw);
  const min = allowZero ? 0 : 1;
  if (!Number.isInteger(num) || num < min) {
    return allowZero ? `${label} must be a whole number of 0 or more` : `${label} must be a whole number of at least 1`;
  }
  return '';
}

function validateItem(form) {
  const errors = {};
  if (form.title.trim().length < 3) errors.title = 'Title must be at least 3 characters';
  if (form.description.trim().length < 10) errors.description = 'Description must be at least 10 characters';
  if (!form.category) errors.category = 'Choose a category';
  const price = Number(form.pricePerDay);
  if (!Number.isInteger(price) || price < 1) errors.pricePerDay = 'Enter a whole number of at least 1';
  const weeklyErr = validateOptionalRate(form.weeklyPrice, 'Weekly price');
  if (weeklyErr) errors.weeklyPrice = weeklyErr;
  const monthlyErr = validateOptionalRate(form.monthlyPrice, 'Monthly price');
  if (monthlyErr) errors.monthlyPrice = monthlyErr;
  const depositErr = validateOptionalRate(form.securityDeposit, 'Security deposit', { allowZero: true });
  if (depositErr) errors.securityDeposit = depositErr;
  if (form.city.trim().length < 2) errors.city = 'City is required';

  const hasLat = String(form.latitude ?? '').trim() !== '';
  const hasLng = String(form.longitude ?? '').trim() !== '';
  if (hasLat !== hasLng) {
    if (!hasLat) errors.latitude = 'Enter both latitude and longitude';
    if (!hasLng) errors.longitude = 'Enter both latitude and longitude';
  } else if (hasLat && hasLng) {
    const latErr = validateCoord(form.latitude, -90, 90, 'Latitude');
    const lngErr = validateCoord(form.longitude, -180, 180, 'Longitude');
    if (latErr) errors.latitude = latErr;
    if (lngErr) errors.longitude = lngErr;
  }
  return errors;
}

// One page for both "List an item" (/items/new) and "Edit" (/items/:id/edit).
// Each listing gets its own fresh form (key), and "new" is a different component, so
// going from an edit page to "List an item" never carries the old listing's values over.
export default function ItemFormPage() {
  const { id } = useParams();
  return id ? <EditItem key={id} id={id} /> : <ItemForm />;
}

// Edit mode: load the listing first; only its owner may edit it.
function EditItem({ id }) {
  const { user } = useAuth();
  const { data: item, error, loading } = useLoader(id, () => fetchItem(id));

  if (loading) return <Spinner label="Loading listing..." />;
  if (item && item.owner?._id !== user._id) return <Navigate to={`/items/${id}`} replace />;
  return <ItemForm id={id} item={item} loadError={error} />;
}

function ItemForm({ id, item, loadError }) {
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { categories, conditions } = useCategories();
  const [pickedLabel, setPickedLabel] = useState('');

  const existingCoords = item?.location?.coordinates;
  const hadLocation = Array.isArray(existingCoords) && existingCoords.length === 2;
  const hadWeekly = typeof item?.weeklyPrice === 'number' && item.weeklyPrice > 0;
  const hadMonthly = typeof item?.monthlyPrice === 'number' && item.monthlyPrice > 0;

  const {
    values: form,
    setValues: setForm,
    errors,
    status,
    submitting: saving,
    handleChange,
    handleSubmit,
  } = useForm({
    initialValues: item
      ? {
          title: item.title,
          description: item.description,
          category: item.category,
          condition: item.condition,
          pricePerDay: String(item.pricePerDay),
          weeklyPrice: hadWeekly ? String(item.weeklyPrice) : '',
          monthlyPrice: hadMonthly ? String(item.monthlyPrice) : '',
          securityDeposit: item.securityDeposit > 0 ? String(item.securityDeposit) : '',
          city: item.city,
          longitude: hadLocation ? String(existingCoords[0]) : '',
          latitude: hadLocation ? String(existingCoords[1]) : '',
          images: item.images,
        }
      : {
          title: '',
          description: '',
          category: '',
          condition: 'good',
          pricePerDay: '',
          weeklyPrice: '',
          monthlyPrice: '',
          securityDeposit: '',
          city: user.city || '',
          longitude: '',
          latitude: '',
          images: [],
        },
    validate: validateItem,
    onSubmit: async (values) => {
      const { latitude, longitude, weeklyPrice, monthlyPrice, securityDeposit, ...rest } = values;
      const payload = {
        ...rest,
        pricePerDay: Number(rest.pricePerDay),
        securityDeposit: String(securityDeposit ?? '').trim() ? Number(securityDeposit) : 0,
      };
      const weeklyText = String(weeklyPrice ?? '').trim();
      if (weeklyText) payload.weeklyPrice = Number(weeklyText);
      else if (isEdit && hadWeekly) payload.weeklyPrice = null;

      const monthlyText = String(monthlyPrice ?? '').trim();
      if (monthlyText) payload.monthlyPrice = Number(monthlyText);
      else if (isEdit && hadMonthly) payload.monthlyPrice = null;

      const latText = String(latitude ?? '').trim();
      const lngText = String(longitude ?? '').trim();
      if (latText && lngText) {
        // GeoJSON Point strictly expects [longitude, latitude].
        payload.location = { type: 'Point', coordinates: [Number(lngText), Number(latText)] };
      } else if (isEdit && hadLocation) {
        payload.location = null;
      }
      const saved = isEdit ? await updateItem(id, payload) : await createItem(payload);
      navigate(`/items/${saved._id}`);
    },
  });

  const latNum = Number(String(form.latitude ?? '').trim());
  const lngNum = Number(String(form.longitude ?? '').trim());
  const hasValidCoords =
    String(form.latitude ?? '').trim() !== '' &&
    String(form.longitude ?? '').trim() !== '' &&
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180;

  const pickerValue = hasValidCoords
    ? {
        label: pickedLabel || form.city || `${latNum.toFixed(4)}, ${lngNum.toFixed(4)}`,
        city: form.city,
        lat: latNum,
        lng: lngNum,
        source: 'manual',
      }
    : null;

  const handleLocationPick = (place) => {
    setPickedLabel(place.label || '');
    setForm((prev) => ({
      ...prev,
      city: place.city || place.label?.split(',')[0]?.trim() || prev.city,
      latitude: place.lat.toFixed(6),
      longitude: place.lng.toFixed(6),
    }));
  };

  const clearLocation = () => {
    setPickedLabel('');
    setForm((prev) => ({ ...prev, latitude: '', longitude: '' }));
  };

  return (
    <section className="narrow">
      <h1>{isEdit ? 'Edit listing' : 'List an item for rent'}</h1>
      <p className="text-muted">Clear photos and an honest description get more bookings.</p>

      <form className="card form" onSubmit={handleSubmit} noValidate>
        <Alert>{loadError}</Alert>
        <Alert type={status.type}>{status.message}</Alert>

        <ImageUploader
          value={form.images}
          onChange={(images) => setForm((prev) => ({ ...prev, images }))}
          error={errors.images}
        />

        <FormField
          label="Title"
          name="title"
          placeholder="e.g. Canon EOS 200D DSLR with kit lens"
          maxLength={100}
          value={form.title}
          onChange={handleChange}
          error={errors.title}
        />
        <FormField
          label="Description"
          name="description"
          as="textarea"
          rows={5}
          maxLength={2000}
          placeholder="What's included, condition details, pickup notes..."
          value={form.description}
          onChange={handleChange}
          error={errors.description}
        />

        <div className="form-row">
          <FormField label="Category" name="category" as="select" value={form.category} onChange={handleChange} error={errors.category}>
            <option value="">Choose a category</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </FormField>
          <FormField label="Condition" name="condition" as="select" value={form.condition} onChange={handleChange} error={errors.condition}>
            {conditions.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABELS[c] || c}
              </option>
            ))}
          </FormField>
        </div>

        <div className="form-row">
          <FormField
            label="Daily rental price (₹)"
            name="pricePerDay"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            placeholder="e.g. 200"
            value={form.pricePerDay}
            onChange={handleChange}
            error={errors.pricePerDay}
          />
          <FormField
            label="Weekly rental price (₹, optional)"
            name="weeklyPrice"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            placeholder="e.g. 1000"
            hint="Optional discounted rate for 7-day rentals."
            value={form.weeklyPrice}
            onChange={handleChange}
            error={errors.weeklyPrice}
          />
        </div>

        <div className="form-row">
          <FormField
            label="Monthly rental price (₹, optional)"
            name="monthlyPrice"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            placeholder="e.g. 3000"
            hint="Optional rate for 30-day rentals."
            value={form.monthlyPrice}
            onChange={handleChange}
            error={errors.monthlyPrice}
          />
          <FormField
            label="Refundable security deposit (₹, optional)"
            name="securityDeposit"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            placeholder="0"
            hint="Collected at pickup and refunded when returned."
            value={form.securityDeposit}
            onChange={handleChange}
            error={errors.securityDeposit}
          />
        </div>

        <FormField label="City" name="city" value={form.city} onChange={handleChange} error={errors.city} />

        <div className="location-fieldset">
          <div className="location-fieldset__head">
            <div>
              <span className="form-field__label">Pickup location &amp; coordinates (optional)</span>
              <small className="text-muted">Search an area or use your current location so nearby renters can find this item.</small>
            </div>
            {(form.latitude || form.longitude) && (
              <button type="button" className="link-button" onClick={clearLocation} disabled={saving}>
                Clear coordinates
              </button>
            )}
          </div>
          <LocationSelector
            value={pickerValue}
            onChange={handleLocationPick}
            emptyLabel="No pickup coordinates selected"
          />
          <div className="form-row">
            <FormField
              label="Latitude"
              name="latitude"
              type="number"
              step="any"
              min="-90"
              max="90"
              placeholder="e.g. 19.1825"
              value={form.latitude}
              onChange={handleChange}
              error={errors.latitude}
            />
            <FormField
              label="Longitude"
              name="longitude"
              type="number"
              step="any"
              min="-180"
              max="180"
              placeholder="e.g. 73.1926"
              value={form.longitude}
              onChange={handleChange}
              error={errors.longitude}
            />
          </div>
        </div>

        <div className="form-actions">
          <Link to={isEdit ? `/items/${id}` : '/'} className="btn btn--outline">
            Cancel
          </Link>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Publish listing'}
          </button>
        </div>
      </form>
    </section>
  );
}
