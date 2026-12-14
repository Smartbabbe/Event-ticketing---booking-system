import { checkInTicket } from '../api.js';
import { el } from '../ui.js';
import { getSession, renderSessionNav } from '../session.js';

const form = document.querySelector('#checkin-form');
const message = document.querySelector('#checkin-message');
const cameraButton = document.querySelector('#camera-button');
const preview = document.querySelector('#camera-preview');
const codeInput = document.querySelector('#ticket-code');
let mediaStream;
let scanFrame = 0;

function stopCamera() {
  if (scanFrame) cancelAnimationFrame(scanFrame);
  scanFrame = 0;
  mediaStream?.getTracks().forEach((track) => track.stop());
  mediaStream = null;
  preview.srcObject = null;
  preview.hidden = true;
  cameraButton.disabled = false;
}

async function submitCode() {
  const submitButton = form.querySelector('[type="submit"]');
  submitButton.disabled = true;
  message.textContent = 'Checking ticket…';
  try {
    const result = await checkInTicket(
      codeInput.value.trim(),
      document.querySelector('#event-id').value.trim(),
    );
    message.textContent = `Admit ${result.reference}. Checked in at ${new Date(result.checkedInAt).toLocaleString()}.`;
    codeInput.value = '';
  } catch (error) {
    message.textContent = error.message || 'The ticket could not be checked in.';
  } finally {
    submitButton.disabled = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  stopCamera();
  submitCode();
});

async function readCamera(detector) {
  if (!mediaStream) return;
  try {
    const [result] = await detector.detect(preview);
    if (result?.rawValue) {
      codeInput.value = result.rawValue;
      stopCamera();
      await submitCode();
      return;
    }
    scanFrame = requestAnimationFrame(() => readCamera(detector));
  } catch (error) {
    stopCamera();
    message.textContent = error.message || 'The camera could not read a QR code.';
  }
}

cameraButton.addEventListener('click', async () => {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
    message.textContent = 'Camera scanning is not supported here. Paste the ticket code instead.';
    return;
  }

  cameraButton.disabled = true;
  message.textContent = 'Starting camera…';
  try {
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    });
    preview.srcObject = mediaStream;
    preview.hidden = false;
    await preview.play();
    message.textContent = 'Point the camera at the ticket QR code.';
    scanFrame = requestAnimationFrame(() => readCamera(detector));
  } catch (error) {
    stopCamera();
    message.textContent = error.message || 'Camera access was unavailable.';
  }
});

renderSessionNav();
const session = getSession();
if (!session) {
  message.textContent = 'Sign in with a staff account to check in tickets.';
  form.hidden = true;
  cameraButton.hidden = true;
  message.after(el('a', { className: 'text-link', href: '/login.html' }, 'Sign in'));
} else if (session.user.role !== 'staff') {
  message.textContent = 'Only staff accounts can check in tickets.';
  form.hidden = true;
  cameraButton.hidden = true;
}

window.addEventListener('pagehide', stopCamera);
