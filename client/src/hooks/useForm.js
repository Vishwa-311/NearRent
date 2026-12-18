import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../api/axios';

// The submit flow every form in the app shares:
//   check in the browser first (`validate`) -> stop if anything is wrong -> send (`onSubmit`)
//   -> on failure, show the server's per-field errors next to the fields and its message on top.
// `successMessage` (optional) is shown after a successful submit, e.g. "Profile saved.".
//
// const { values, errors, status, submitting, handleChange, handleSubmit } =
//   useForm({ initialValues, validate, onSubmit, successMessage });
export function useForm({ initialValues, validate, onSubmit, successMessage }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: '', message: '' }); // shown in an <Alert>
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });

    const clientErrors = validate ? validate(values) : {};
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onSubmit(values);
      if (successMessage) setStatus({ type: 'success', message: successMessage });
    } catch (err) {
      setErrors(getFieldErrors(err));
      setStatus({ type: 'error', message: getErrorMessage(err) });
    } finally {
      setSubmitting(false); // harmless if a successful submit already navigated away
    }
  };

  return { values, setValues, errors, status, submitting, handleChange, handleSubmit };
}
