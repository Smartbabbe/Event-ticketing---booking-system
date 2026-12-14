import { login, signup } from '../api.js';
import { renderSessionNav } from '../session.js';

const loginForm = document.querySelector('#login-form');
const signupForm = document.querySelector('#signup-form');
const loginMessage = document.querySelector('#login-message');
const signupMessage = document.querySelector('#signup-message');

function destination(user) {
  const returnTo = new URLSearchParams(window.location.search).get('returnTo');
  if (returnTo?.startsWith('/') && !returnTo.startsWith('//') && !returnTo.includes('\\')) {
    return returnTo;
  }
  return user.role === 'organizer' ? '/organizer.html' : '/tickets.html';
}

async function submitAuth(form, message, action, values) {
  const button = form.querySelector('button[type="submit"]');
  message.textContent = 'Please wait…';
  button.disabled = true;
  try {
    const result = await action(values);
    message.textContent = 'Signed in successfully.';
    window.location.assign(destination(result.user));
  } catch (error) {
    message.textContent = error.message || 'Your request could not be completed.';
  } finally {
    button.disabled = false;
  }
}

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!loginForm.reportValidity()) return;
  const form = new FormData(loginForm);
  submitAuth(loginForm, loginMessage, login, {
    email: form.get('email'),
    password: form.get('password'),
  });
});

signupForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!signupForm.reportValidity()) return;
  const form = new FormData(signupForm);
  submitAuth(signupForm, signupMessage, signup, {
    email: form.get('email'),
    password: form.get('password'),
    role: form.get('role'),
  });
});

renderSessionNav();
