import {
  MSG,
  passwordsMatch,
  validateEmail,
  validateName,
  validatePasswordPolicy,
} from '../auth/auth-validation';

/** The word the person types to confirm the deletion */
export const DELETE_CONFIRMATION = 'ELIMINAR';

export interface ProfileForm {
  firstName: string;
  lastName: string;
  phoneCountryCode: string;
  phoneNumber: string;
  country: string;
  city: string;
}

export type ProfileErrors = Partial<Record<keyof ProfileForm, string>>;

export function validateProfile(f: ProfileForm): ProfileErrors {
  const errors: ProfileErrors = {};
  const first = validateName(f.firstName, 'firstName');
  const last = validateName(f.lastName, 'lastName');
  if (first) errors.firstName = first;
  if (last) errors.lastName = last;
  if (f.phoneCountryCode.trim().length > 6) errors.phoneCountryCode = 'Máximo 6 caracteres.';
  const phone = f.phoneNumber.trim();
  if (phone && (phone.length < 6 || phone.length > 20)) errors.phoneNumber = 'El teléfono debe tener entre 6 y 20 caracteres.';
  if (f.country.trim().length > 100) errors.country = 'Máximo 100 caracteres.';
  if (f.city.trim().length > 100) errors.city = 'Máximo 100 caracteres.';
  return errors;
}

export type PasswordErrors = { current?: string; next?: string; confirm?: string };

export function validatePasswordChange(current: string, next: string, confirm: string): PasswordErrors {
  const errors: PasswordErrors = {};
  if (!current) errors.current = MSG.passwordRequired;
  const policy = validatePasswordPolicy(next);
  if (policy) errors.next = policy;
  else if (next === current) errors.next = 'La nueva contraseña debe ser distinta de la actual.';
  const match = passwordsMatch(next, confirm);
  if (match) errors.confirm = match;
  return errors;
}

export type EmailErrors = { email?: string; password?: string };

export function validateEmailChange(newEmail: string, currentEmail: string, password: string): EmailErrors {
  const errors: EmailErrors = {};
  const email = validateEmail(newEmail);
  if (email) errors.email = email;
  else if (newEmail.trim().toLowerCase() === currentEmail.toLowerCase()) errors.email = 'Ese ya es tu correo.';
  if (!password) errors.password = MSG.passwordRequired;
  return errors;
}

export const isDeleteConfirmed = (typed: string) => typed.trim() === DELETE_CONFIRMATION;

export const hasErrors = (errors: object) => Object.values(errors).some((m) => !!m);
