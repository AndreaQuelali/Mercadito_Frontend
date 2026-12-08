import {
  hasErrors,
  isDeleteConfirmed,
  validateEmailChange,
  validatePasswordChange,
  validateProfile,
} from './account-validation';

const ok = { firstName: 'Ana', lastName: 'Perez', phoneCountryCode: '+591', phoneNumber: '71234567', country: 'Bolivia', city: 'Sucre' };

describe('account validation (SPEC 18, same rules as the registration)', () => {
  it('accepts a complete profile and an empty phone', () => {
    expect(hasErrors(validateProfile(ok))).toBeFalse();
    expect(hasErrors(validateProfile({ ...ok, phoneNumber: '', phoneCountryCode: '' }))).toBeFalse();
  });

  it('requires first and last name and bounds the phone', () => {
    const e = validateProfile({ ...ok, firstName: ' ', lastName: '', phoneNumber: '123', phoneCountryCode: '+1234567' });
    expect(e.firstName).toBeTruthy();
    expect(e.lastName).toBeTruthy();
    expect(e.phoneNumber).toContain('6 y 20');
    expect(e.phoneCountryCode).toBeTruthy();
  });

  it('applies the registration password policy to the new password', () => {
    expect(validatePasswordChange('Old#1234', 'weak', 'weak').next).toBeTruthy();
    expect(validatePasswordChange('Old#1234', 'New#12345', 'Other#12345').confirm).toBeTruthy();
    expect(validatePasswordChange('', 'New#12345', 'New#12345').current).toBeTruthy();
    expect(validatePasswordChange('Same#1234', 'Same#1234', 'Same#1234').next).toContain('distinta');
    expect(hasErrors(validatePasswordChange('Old#1234', 'New#12345', 'New#12345'))).toBeFalse();
  });

  it('checks the new email and asks for the password', () => {
    expect(validateEmailChange('nope', 'a@b.com', 'x').email).toBeTruthy();
    expect(validateEmailChange('A@B.com', 'a@b.com', 'x').email).toContain('ya es tu correo');
    expect(validateEmailChange('n@b.com', 'a@b.com', '').password).toBeTruthy();
    expect(hasErrors(validateEmailChange('n@b.com', 'a@b.com', 'x'))).toBeFalse();
  });

  it('needs the exact word to confirm the deletion', () => {
    expect(isDeleteConfirmed('ELIMINAR')).toBeTrue();
    expect(isDeleteConfirmed(' ELIMINAR ')).toBeTrue();
    expect(isDeleteConfirmed('eliminar')).toBeFalse();
    expect(isDeleteConfirmed('')).toBeFalse();
  });
});
