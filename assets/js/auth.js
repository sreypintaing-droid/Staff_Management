(function () {
  const form = document.getElementById('loginForm');
  const email = document.getElementById('loginEmail');
  const password = document.getElementById('loginPassword');
  const error = document.getElementById('loginError');
  const recoveryForm = document.getElementById('recoveryForm');
  const resetForm = document.getElementById('passwordResetForm');
  const recoveryMessage = document.getElementById('recoveryMessage');
  const demoAccess = document.getElementById('demoAccess');
  const subtitle = document.getElementById('loginSubtitle');
  document.getElementById('loginYear').textContent = new Date().getFullYear();

  function setButtonLoading(button, loading, message = 'Please wait…') {
    if (loading) {
      button.dataset.originalContent = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>${message}`;
      return;
    }
    button.disabled = false;
    button.innerHTML = button.dataset.originalContent || button.innerHTML;
    delete button.dataset.originalContent;
  }

  function setAuthMode(mode) {
    const isLogin = mode === 'login';
    form.classList.toggle('d-none', !isLogin);
    recoveryForm.classList.toggle('d-none', mode !== 'recovery');
    resetForm.classList.toggle('d-none', mode !== 'reset');
    demoAccess.classList.toggle('d-none', !isLogin);
    document.getElementById('forgotPassword').classList.toggle('d-none', !isLogin);
    document.querySelector('.login-card-wrap h2').textContent = isLogin
      ? 'Welcome back'
      : mode === 'recovery' ? 'Recover your account' : 'Set a new password';
    subtitle.textContent = isLogin
      ? 'Sign in to continue to your operations dashboard.'
      : mode === 'recovery'
        ? 'Enter your account email and we will send a reset link if it is active.'
        : 'Choose a new password for your account.';
    recoveryMessage.textContent = '';
    recoveryMessage.classList.remove('text-success');
    error.textContent = '';
  }

  document.getElementById('togglePassword').addEventListener('click', () => {
    const reveal = password.type === 'password';
    password.type = reveal ? 'text' : 'password';
    document.querySelector('#togglePassword i').className = reveal ? 'bi bi-eye-slash' : 'bi bi-eye';
    document.getElementById('togglePassword').setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
  });

  document.getElementById('forgotPassword').addEventListener('click', (event) => {
    event.preventDefault();
    setAuthMode('recovery');
  });

  document.querySelectorAll('[data-auth-mode="login"]').forEach((button) => {
    button.addEventListener('click', () => setAuthMode('login'));
  });

  const resetToken = new URLSearchParams(window.location.hash.slice(1)).get('resetToken');
  if (resetToken) {
    setAuthMode('reset');
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  recoveryForm.addEventListener('submit', (event) => {
    event.preventDefault();
    recoveryForm.classList.add('was-validated');
    recoveryMessage.textContent = '';
    recoveryMessage.classList.remove('text-success');
    if (!recoveryForm.checkValidity()) return;
    const submit = recoveryForm.querySelector('[type="submit"]');
    setButtonLoading(submit, true, 'Sending…');
    window.MFAPI.request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: document.getElementById('recoveryEmail').value.trim() })
    }).then((result) => {
      recoveryMessage.classList.add('text-success');
      recoveryMessage.textContent = result.message;
    }).catch((requestError) => {
      recoveryMessage.textContent = requestError.message;
    }).finally(() => {
      setButtonLoading(submit, false);
    });
  });

  resetForm.addEventListener('submit', (event) => {
    event.preventDefault();
    resetForm.classList.add('was-validated');
    recoveryMessage.textContent = '';
    recoveryMessage.classList.remove('text-success');
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    if (!resetForm.checkValidity()) return;
    if (newPassword !== confirmPassword) {
      recoveryMessage.textContent = 'The passwords do not match.';
      return;
    }
    const submit = resetForm.querySelector('[type="submit"]');
    setButtonLoading(submit, true, 'Updating…');
    window.MFAPI.request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: resetToken, newPassword })
    }).then((result) => {
      setAuthMode('login');
      recoveryMessage.classList.add('text-success');
      recoveryMessage.textContent = result.message;
      email.focus();
    }).catch((requestError) => {
      recoveryMessage.textContent = requestError.message;
    }).finally(() => {
      setButtonLoading(submit, false);
    });
  });

  document.querySelectorAll('[data-demo-user]').forEach((button) => {
    button.addEventListener('click', () => {
      email.value = button.dataset.demoUser;
      password.value = 'DemoPassword@123';
      error.textContent = '';
      form.classList.remove('was-validated');
      email.focus();
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    form.classList.add('was-validated');
    error.textContent = '';
    if (!form.checkValidity()) return;
    const submit = form.querySelector('[type="submit"]');
    setButtonLoading(submit, true, 'Signing in…');
    window.MFAPI.login(email.value.trim(), password.value).then((user) => {
      window.MF.setSession(user, document.getElementById('rememberMe').checked);
      window.location.href = 'index.html#dashboard';
    }).catch((loginError) => {
      error.textContent = loginError.status === 401
        ? 'We could not verify those credentials. Use a seeded development account.'
        : loginError instanceof TypeError
          ? `Cannot reach ${window.MFAPI.API_BASE}. Start MongoDB and the backend API, then retry.`
          : loginError.message;
      setButtonLoading(submit, false);
    });
  });
})();
