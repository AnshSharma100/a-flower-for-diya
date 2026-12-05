const $ = selector => document.querySelector(selector);
const form = $('#wish-form');
const videoInput = $('#video-upload');
const player = $('#preview-player');
const record = $('#record-toggle');
const submit = form.querySelector('button[type="submit"]');
const message = $('#wish-message');
const prompts = [
  'What’s a memory with her that still makes you laugh?',
  'What’s one little thing you love about her?',
  'What’s something you hope she gets more of this year?',
  'If you could take her anywhere for her birthday, where would you go?'
];
const cameraAvailable = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const maxSize = 24 * 1024 * 1024;
let promptIndex = -1;
let mode = 'note';
let stream;
let recorder;
let clip;
let clipUrl;
let timer;
let cameraRequest = 0;
let pending = false;

function status(id, text = '') {
  const item = $(id);
  item.textContent = text;
  item.hidden = !text;
}

function setMode(next) {
  mode = next;
  for (const button of form.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  }
  $('#video-fields').hidden = mode !== 'video';
  $('#wish-message-label').textContent = mode === 'video' ? 'Add a note (optional)' : 'Your message';
  if (mode === 'note') stopCamera();
  status('#wish-error');
}

form.querySelectorAll('[data-mode]').forEach(button => {
  button.addEventListener('click', () => setMode(button.dataset.mode));
});
$('#suggest-prompt').addEventListener('click', () => {
  promptIndex = (promptIndex + 1) % prompts.length;
  status('#writing-prompt', prompts[promptIndex]);
});

if (!cameraAvailable) {
  $('#camera-start').hidden = true;
  $('#video-hint').textContent = 'You can upload an MP4, WebM, or MOV video up to 24 MB.';
}

function clearPlayer() {
  player.pause();
  player.srcObject = null;
  player.removeAttribute('src');
  player.controls = false;
  player.load();
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clipUrl = null;
}

function showClip(file) {
  clip = file;
  clearPlayer();
  clipUrl = URL.createObjectURL(file);
  player.src = clipUrl;
  player.muted = false;
  player.controls = true;
  $('#video-preview').hidden = false;
  $('#clip-actions').hidden = false;
  $('#redo-video').hidden = !cameraAvailable;
}

function removeClip() {
  clip = null;
  videoInput.value = '';
  $('#clip-actions').hidden = true;
  if (!stream) {
    clearPlayer();
    $('#video-preview').hidden = true;
  }
}

function stopCamera() {
  cameraRequest++;
  clearInterval(timer);
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recorder = undefined;
  if (stream) {
    for (const track of stream.getTracks()) track.stop();
    stream = undefined;
    if (clip) showClip(clip);
    else {
      clearPlayer();
      $('#video-preview').hidden = true;
    }
  }
  $('#camera-start').disabled = false;
  $('#recorder-actions').hidden = true;
  status('#record-status');
}

async function openCamera() {
  if (!cameraAvailable || pending) return;
  stopCamera();
  status('#video-error');
  const request = cameraRequest;
  $('#camera-start').disabled = true;
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 } }, audio: true
    });
    if (request !== cameraRequest) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    clearPlayer();
    stream = media;
    player.srcObject = media;
    player.muted = true;
    player.play().catch(() => {});
    $('#video-preview').hidden = false;
    $('#recorder-actions').hidden = false;
    $('#clip-actions').hidden = true;
    record.textContent = 'Record';
  } catch {
    if (request !== cameraRequest) return;
    $('#camera-start').disabled = false;
    status('#video-error', 'Couldn’t open the camera and microphone. You can upload a video instead.');
  }
}

$('#camera-start').addEventListener('click', openCamera);
$('#redo-video').addEventListener('click', openCamera);
$('#cancel-camera').addEventListener('click', stopCamera);
$('#remove-video').addEventListener('click', removeClip);

videoInput.addEventListener('change', () => {
  const file = videoInput.files[0];
  if (!file) return;
  status('#video-error');
  if (file.size > maxSize || !/\.(mp4|webm|mov)$/i.test(file.name)) {
    videoInput.value = '';
    status('#video-error', 'Choose an MP4, WebM, or MOV video under 24 MB.');
    return;
  }
  stopCamera();
  showClip(file);
});

function startRecording() {
  if (!stream) return;
  const preferred = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type));
  let active;
  try {
    active = new MediaRecorder(stream, {
      ...(preferred ? { mimeType: preferred } : {}),
      videoBitsPerSecond: 1_800_000
    });
  } catch {
    status('#video-error', 'This camera couldn’t start recording. You can upload a video instead.');
    stopCamera();
    return;
  }
  recorder = active;
  const chunks = [];
  active.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
  active.addEventListener('error', () => {
    if (recorder !== active) return;
    status('#video-error', 'Recording was interrupted. Try again or upload a clip.');
    stopCamera();
  });
  active.addEventListener('stop', () => {
    if (recorder !== active) return;
    const type = active.mimeType || chunks[0]?.type || 'video/webm';
    const extension = type.includes('mp4') ? 'mp4' : 'webm';
    const file = new File(chunks, 'birthday-wish.' + extension, { type });
    recorder = undefined;
    stopCamera();
    if (file.size > 0 && file.size <= maxSize) showClip(file);
    else status('#video-error', 'The recording couldn’t be saved. Try a shorter clip.');
  });
  try {
    active.start(200);
  } catch {
    status('#video-error', 'This camera couldn’t start recording. You can upload a video instead.');
    stopCamera();
    return;
  }
  record.textContent = 'Stop recording';
  status('#record-status', 'Recording · 0:00');
  const begin = performance.now();
  timer = setInterval(() => {
    const elapsed = Math.floor((performance.now() - begin) / 1000);
    if (elapsed >= 30) {
      clearInterval(timer);
      if (active.state === 'recording') active.stop();
    } else {
      status('#record-status', 'Recording · 0:' + String(elapsed).padStart(2, '0'));
    }
  }, 200);
}

record.addEventListener('click', () => {
  if (recorder?.state === 'recording') {
    clearInterval(timer);
    recorder.stop();
  } else if (!recorder) startRecording();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (pending) return;
  status('#wish-error');
  if (mode === 'video' && stream) {
    status('#wish-error', 'Finish recording or close the camera before sending.');
    return;
  }
  if (!message.value.trim() && !(mode === 'video' && clip)) {
    status('#wish-error', mode === 'video' ? 'Add a video or write a little note first.' : 'Write a little note first.');
    if (mode === 'note') message.focus();
    return;
  }
  pending = true;
  submit.disabled = true;
  const submitLabel = submit.lastChild;
  const readyLabel = submitLabel.textContent;
  submitLabel.textContent = ' Sending…';
  try {
    const data = new FormData(form);
    if (mode === 'video' && clip) data.append('video', clip, clip.name);
    if (document.documentElement.hasAttribute('data-pages')) {
      const { sendWish } = await import('./pages-guest.js?v=reconnect2');
      await sendWish(data);
    } else {
      const response = await fetch('/api/wishes', { method: 'POST', body: data });
      if (!response.ok) throw new Error((await response.json()).error);
    }
    stopCamera();
    removeClip();
    form.reset();
    setMode('note');
    status('#writing-prompt');
    status('#video-error');
    $('#wish-compose').hidden = true;
    $('#wish-sent').hidden = false;
    $('#wish-sent').focus();
  } catch (error) {
    status('#wish-error', error instanceof TypeError ? 'Couldn’t connect. Please try again.' : error.message);
  } finally {
    pending = false;
    submit.disabled = false;
    submitLabel.textContent = readyLabel;
  }
});
$('#send-another').addEventListener('click', () => {
  $('#wish-sent').hidden = true;
  $('#wish-compose').hidden = false;
  $('#wish-name').focus();
});
window.addEventListener('pagehide', stopCamera);
