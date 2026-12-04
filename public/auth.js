const authForm = document.getElementById('auth-form');
const authError = document.getElementById('auth-error');
const authSubmit = document.getElementById('auth-submit');

const nameInput = document.getElementById('name-input');
const nameShell = document.getElementById('name-shell');
const nameHint = document.getElementById('name-hint');

const emailInput = document.getElementById('email-input');
const emailShell = document.getElementById('email-shell');
const emailHint = document.getElementById('email-hint');

const passwordInput = document.getElementById('password-input');
const passwordShell = document.getElementById('password-shell');
const passwordHint = document.getElementById('password-hint');
const togglePasswordBtn = document.getElementById('toggle-password-btn');

const strengthLabel = document.getElementById('strength-label');
const strengthBars = document.querySelectorAll('.strength-bar');
const pwRuleItems = document.querySelectorAll('#pw-rules [data-rule]');

const mode = authForm?.getAttribute('data-mode') || 'login';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showError(msg) {
  authError.textContent = msg;
  authError.hidden = false;
}

function clearError() {
  authError.textContent = '';
  authError.hidden = true;
}

function evaluatePassword(pw) {
  const rules = {
    length: pw.length >= 8 && pw.length <= 128,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    numOrSym: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(pw),
  };
  const score = Object.values(rules).filter(Boolean).length;
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  return { rules, score, label: labels[score] || '' };
}

function validateName({ showEmpty = false } = {}) {
  if (!nameInput) return { valid: true };
  const val = nameInput.value.trim();
  if (!val) {
    nameShell?.classList.toggle('is-invalid', showEmpty);
    nameShell?.classList.remove('is-valid');
    if (nameHint) {
      nameHint.textContent = showEmpty ? 'Name is required' : '';
      nameHint.classList.toggle('is-error', showEmpty);
    }
    return showEmpty ? { valid: false, error: 'Please enter your full name.' } : { valid: true };
  }
  if (val.length < 2 || val.length > 60) {
    nameShell?.classList.add('is-invalid');
    nameShell?.classList.remove('is-valid');
    if (nameHint) {
      nameHint.textContent = '2–60 characters';
      nameHint.classList.add('is-error');
    }
    return { valid: false, error: 'Name must be 2–60 characters.' };
  }
  nameShell?.classList.remove('is-invalid');
  nameShell?.classList.add('is-valid');
  if (nameHint) {
    nameHint.textContent = 'Looks good';
    nameHint.classList.remove('is-error');
  }
  return { valid: true };
}

function validateEmail({ showEmpty = false } = {}) {
  const val = emailInput.value.trim();
  if (!val) {
    emailShell?.classList.toggle('is-invalid', showEmpty);
    emailShell?.classList.remove('is-valid');
    if (emailHint) {
      emailHint.textContent = showEmpty ? 'Email is required' : '';
      emailHint.classList.toggle('is-error', showEmpty);
    }
    return showEmpty ? { valid: false, error: 'Please enter your email address.' } : { valid: true };
  }
  if (!EMAIL_REGEX.test(val)) {
    emailShell?.classList.add('is-invalid');
    emailShell?.classList.remove('is-valid');
    if (emailHint) {
      emailHint.textContent = 'Invalid email format';
      emailHint.classList.add('is-error');
    }
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  emailShell?.classList.remove('is-invalid');
  emailShell?.classList.add('is-valid');
  if (emailHint) {
    emailHint.textContent = 'Valid email';
    emailHint.classList.remove('is-error');
  }
  return { valid: true };
}

function validatePassword({ showEmpty = false } = {}) {
  const val = passwordInput.value;

  if (mode === 'signup') {
    const { rules, score, label } = evaluatePassword(val);

    strengthBars.forEach((bar, i) => {
      bar.classList.toggle('is-active', val.length > 0 && i < score);
      bar.classList.toggle('is-strong', score === 4);
    });

    pwRuleItems.forEach((item) => {
      const key = item.getAttribute('data-rule');
      item.classList.toggle('is-met', Boolean(key && rules[key]));
    });

    if (strengthLabel) {
      strengthLabel.textContent = val ? label : '';
      strengthLabel.classList.toggle('is-error', val.length > 0 && score < 4);
      strengthLabel.classList.toggle('is-strong', score === 4);
    }

    if (!val) {
      passwordShell?.classList.toggle('is-invalid', showEmpty);
      passwordShell?.classList.remove('is-valid');
      return showEmpty ? { valid: false, error: 'Please create a password.' } : { valid: true };
    }

    if (score < 4) {
      passwordShell?.classList.add('is-invalid');
      passwordShell?.classList.remove('is-valid');
      return {
        valid: false,
        error: 'Password must include 8+ chars, uppercase, lowercase, and a number or symbol.',
      };
    }

    passwordShell?.classList.remove('is-invalid');
    passwordShell?.classList.add('is-valid');
    return { valid: true };
  }

  // Login mode
  if (!val) {
    passwordShell?.classList.toggle('is-invalid', showEmpty);
    if (passwordHint) {
      passwordHint.textContent = showEmpty ? 'Password is required' : '';
      passwordHint.classList.toggle('is-error', showEmpty);
    }
    return showEmpty ? { valid: false, error: 'Please enter your password.' } : { valid: true };
  }

  passwordShell?.classList.remove('is-invalid');
  if (passwordHint) {
    passwordHint.textContent = '';
    passwordHint.classList.remove('is-error');
  }
  return { valid: true };
}

// Redirect away if already logged in
fetch('/api/auth/me')
  .then((res) => {
    if (res.ok) window.location.replace('/');
  })
  .catch(() => {});

togglePasswordBtn?.addEventListener('click', () => {
  const isHidden = passwordInput.type === 'password';
  passwordInput.type = isHidden ? 'text' : 'password';
  togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
  togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
});

nameInput?.addEventListener('input', () => {
  clearError();
  validateName();
});

emailInput?.addEventListener('input', () => {
  clearError();
  validateEmail();
});

passwordInput?.addEventListener('input', () => {
  clearError();
  validatePassword();
});

authForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  if (mode === 'signup') {
    const nameCheck = validateName({ showEmpty: true });
    if (!nameCheck.valid) {
      showError(nameCheck.error);
      nameInput.focus();
      return;
    }
  }

  const emailCheck = validateEmail({ showEmpty: true });
  if (!emailCheck.valid) {
    showError(emailCheck.error);
    emailInput.focus();
    return;
  }

  const pwCheck = validatePassword({ showEmpty: true });
  if (!pwCheck.valid) {
    showError(pwCheck.error);
    passwordInput.focus();
    return;
  }

  const payload = {
    email: emailInput.value.trim(),
    password: passwordInput.value,
  };
  if (mode === 'signup') {
    payload.name = nameInput.value.trim();
  }

  authSubmit.disabled = true;
  try {
    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Authentication failed.');
      return;
    }
    window.location.assign('/');
  } catch {
    showError('Network error. Please try again.');
  } finally {
    authSubmit.disabled = false;
  }
});
